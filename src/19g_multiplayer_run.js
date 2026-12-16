const MultiplayerRun = (() => {
  const peers = new Map();
  const lanes = [-0.9, 0.9, -2.7, 2.7];
  const fields = ['edge', 'crouch', 'tuck', 'air', 'fore'];
  const sendInterval = 50, maxPrediction = 130;
  let nextSend = 0, previousMountain;

  function prepare(mode, seed, slot) {
    if (previousMountain) return;
    previousMountain = { seed: Course.seed, layout: Course.expeditionLayout };
    Game.setView('chase', true);
    App.newMountain(mode === 'pro' ? Expedition.seed : seed, false, seed, { lateral: lanes[slot] });
  }

  function start(mode, seed, slot) {
    UI.go(mode === 'pro', { seed, lateral: lanes[slot], prepared: !!previousMountain });
  }

  function roster(members, self) {
    for (const [id, peer] of peers) {
      if (members.some(member => member.id === id && member.playing)) continue;
      peer.marker.remove();
      peers.delete(id);
    }
    for (const { id, slot, outfit, playing } of members) {
      if (id === self || !playing) continue;
      let peer = peers.get(id);
      if (!peer) {
        const marker = document.createElement('span');
        marker.className = 'ski-marker';
        marker.hidden = true;
        document.getElementById('multiplayer-peers').append(marker);
        peer = { marker, slot, samples: [] };
        peers.set(id, peer);
      }
      peer.outfit = Outfit.uniformsFor(outfit);
      peer.marker.style.setProperty('--skier-color', (Outfit.colors.coat[outfit?.coat] || Outfit.colors.coat[0]).hex);
    }
  }

  function pose(message) {
    const peer = peers.get(message.id);
    if (!peer) return;
    const samples = peer.samples, last = samples[samples.length - 1];
    const now = performance.now(), transit = now - message.time;
    const gap = last ? message.time - last.time : 0;
    if (last && gap <= 0) return;
    let predicted;
    if (!last || gap > 900 || now - peer.received > 900 || v3.len(v3.sub(message.position, last.position)) > 2 + gap * 0.12) {
      samples.length = 0;
      peer.transit = transit;
      peer.jitter = 0;
      peer.playhead = undefined;
      peer.correction = [0, 0, 0];
    } else {
      // Track the low end of arrival delay separately from short bursts of jitter.
      peer.transit = Math.min(transit, peer.transit + gap * 0.015);
      peer.jitter = lerp(peer.jitter, transit - peer.transit, 0.12);
      if (peer.playhead > last.time) {
        predicted = samplePosition(samples[samples.length - 2] || last, last, peer.playhead);
      }
    }
    samples.push(message);
    peer.received = now;
    if (samples.length > 24) samples.shift();
    if (predicted) {
      const [a, b] = playbackPair(samples, peer.playhead);
      // Blend out the error where extrapolation meets the next real sample.
      peer.correction = v3.add(peer.correction, v3.sub(predicted, samplePosition(a, b, peer.playhead)));
    }
  }

  function publish(root, pose) {
    if (!Multiplayer.running()) return;
    const now = performance.now();
    if (now + 0.5 < nextSend) return;
    if (now - nextSend > sendInterval) nextSend = now;
    nextSend += sendInterval;
    Multiplayer.sendPose({
      time: Math.round(now),
      position: root.pos,
      yaw: Math.atan2(root.fwd[0], -root.fwd[2]),
      lean: pose.lean,
      normal: root.nrm,
      animation: fields.map(field => pose[field]),
      jet: AdventureRun.thrust(),
    });
  }

  function showMarker(peer, position, render, distance) {
    const head = [position[0], position[1] + 1.92, position[2]];
    const relative = v3.sub(head, render.cam.pos);
    const depth = v3.dot(relative, render.cam.fwd), front = depth > 0.15;
    const [x, y] = front ? m4.tp(render.vp, v3.sub(head, render.origin)) :
      [v3.dot(relative, render.cam.right) < 0 ? -1 : 1, -0.52];
    const beside = !front || Math.abs(x) > 0.86;
    const arrow = beside ? (x < 0 ? '← ' : '→ ') : y > 0.77 ? '↑ ' : y < -0.75 ? '↓ ' : '';
    const left = (0.5 + clamp(x, -0.86, 0.86) * 0.5) * View.w;
    const top = (0.5 - clamp(y, -0.75, 0.77) * 0.5) * View.h;
    peer.marker.style.transform = `translate3d(${left}px, ${top}px, 0) translate(-50%, -105%)`;
    const meters = distance < 1000 ? Math.round(distance) + ' m' : (distance / 1000).toFixed(1) + ' km';
    const label = arrow + (I18N.en() ? 'Skier ' : '雪友 ') + (peer.slot + 1) + ' · ' + meters;
    if (peer.marker.textContent !== label) peer.marker.textContent = label;
    peer.marker.hidden = false;
    const margin = 0.12 + 1.4 / Math.max(depth, 0.15);
    return depth > -1.6 && Math.abs(x) < 1 + margin && Math.abs(y) < 1 + margin;
  }

  function playbackPair(samples, at) {
    let next = 1;
    while (next < samples.length - 1 && samples[next].time <= at) next++;
    return [samples[next - 1], samples[next] || samples[next - 1]];
  }

  function samplePosition(a, b, at) {
    if (a === b) return a.position;
    const gap = b.time - a.time;
    // A short prediction covers a late packet. Longer outages stop the skier in place.
    const latest = b.time + (gap <= 220 ? maxPrediction : 0);
    return v3.lerp(a.position, b.position, (clamp(at, a.time, latest) - a.time) / gap);
  }

  function draw(render) {
    if (!Multiplayer.running() || !Course.multiplayer) return;
    const now = performance.now();
    const origin = render.origin, camera = render.cam.pos;
    for (const peer of peers.values()) {
      const { samples, slot, marker } = peer;
      peer.jetMount = null;
      if (!samples.length || now - peer.received > 5000) {
        marker.hidden = true;
        continue;
      }
      const delay = clamp(90 + 2.5 * peer.jitter, 90, 210);
      const desired = now - peer.transit - delay, elapsed = now - (peer.frameAt ?? now);
      if (peer.playhead === undefined || elapsed > 300) peer.playhead = desired;
      else {
        const adjustment = (desired - peer.playhead - elapsed) * elapsed / 180;
        peer.playhead += elapsed + clamp(adjustment, -0.3 * elapsed, 0.35 * elapsed);
      }
      peer.frameAt = now;
      peer.correction = v3.mul(peer.correction, Math.exp(-elapsed / 85));
      while (samples.length > 2 && samples[1].time <= peer.playhead) samples.shift();
      const [a, b] = playbackPair(samples, peer.playhead);
      const amount = a === b ? 0 : sat((peer.playhead - a.time) / (b.time - a.time));
      const position = v3.add(samplePosition(a, b, peer.playhead), peer.correction);
      const distance = v3.len(v3.sub(position, Game.root.pos));
      if (!showMarker(peer, position, render, distance) || v3.len(v3.sub(position, camera)) > 300) continue;
      const yawDelta = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
      const normal = v3.norm(v3.lerp(a.normal, b.normal, amount));
      const movement = { lean: lerp(a.lean, b.lean, amount) };
      fields.forEach((field, index) => { movement[field] = lerp(a.animation[index], b.animation[index], amount); });
      const jetFade = 1 - smooth(b.time + maxPrediction, b.time + 3 * maxPrediction, peer.playhead);
      peer.jet = lerp(a.jet, b.jet, amount) * jetFade;
      peer.jetMount = Skier.drawPeer(slot, v3.sub(position, origin), a.yaw + yawDelta * amount, movement, normal,
        peer.outfit, render.shadowTex, Sky.lut, peer.jet > 0);
    }
  }

  function drawJets() {
    if (!Multiplayer.running() || !Course.multiplayer) return;
    for (const peer of peers.values()) {
      if (peer.jetMount) ExpeditionScene.drawPackJet(peer.jetMount, peer.jet);
    }
  }

  function reset(restoreTitle) {
    nextSend = 0;
    for (const peer of peers.values()) peer.marker.remove();
    peers.clear();
    const previous = previousMountain;
    previousMountain = null;
    if (restoreTitle && previous) App.newMountain(previous.seed, false, previous.layout, null, true);
  }

  return { prepare, start, roster, pose, publish, draw, drawJets, reset };
})();
