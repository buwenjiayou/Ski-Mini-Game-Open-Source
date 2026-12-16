// HarmonyOS WeChat can reject AudioParam automation. Play samples rendered from the
// game's own synthesizer through the file audio API on that platform.
window.prefersSampleAudio = () => {
  const info = wx.getDeviceInfo?.() || wx.getSystemInfoSync?.() || {};
  return /harmony|ohos/i.test([info.platform, info.system, info.osName].join(' '));
};

window.createSampleAudio = onError => {
  if (typeof wx.createInnerAudioContext !== 'function') return null;

  const tracks = new Map();
  const loops = ['wind', 'wind-fast', 'snow', 'snow-edge', 'music'];
  const failedLoops = new Set();
  const effects = { land: 'land', pole: 'pole', brush: 'brush', crash: 'crash',
    bearRoar: 'bear', goldRing: 'ring', ring: 'ring', death: 'defeat' };
  let active = false;
  let level = 0;
  let lastUpdate = -Infinity;

  function getTrack(name, loop) {
    if (tracks.has(name)) return tracks.get(name);
    const audio = wx.createInnerAudioContext({ useWebAudioImplement: false });
    const track = { audio, gain: 0, volume: -1, playing: false, failed: false };
    tracks.set(name, track);
    audio.onError(error => {
      track.failed = true;
      track.playing = false;
      console.warn('[ski] audio file unavailable: ' + name, error);
      if (loop) failedLoops.add(name);
      if (failedLoops.size === loops.length) onError(error);
    });
    audio.loop = loop;
    audio.src = 'assets/audio/' + name + '.mp3';
    return track;
  }

  function loopTrack(name, target, elapsed = 0) {
    const track = target > 0.008 ? getTrack(name, true) : tracks.get(name);
    if (!track || track.failed) return;
    track.gain = elapsed ? damp(track.gain, target, 7, elapsed) : target;
    const volume = track.gain < 0.006 ? 0 : track.gain;
    if (Math.abs(volume - track.volume) >= 0.006 || (volume === 0 && track.volume !== 0)) {
      track.audio.volume = volume;
      track.volume = volume;
    }
    if (volume > 0 && !track.playing) {
      track.playing = true;
      track.audio.play();
    } else if (volume === 0 && track.playing) {
      track.playing = false;
      track.audio.pause();
    }
  }

  return {
    refresh(enabled, volume) {
      active = enabled;
      level = volume;
      lastUpdate = -Infinity;
      if (active) {
        loopTrack('wind', 0.72 * level);
        return;
      }
      for (const name of loops) loopTrack(name, 0);
      for (const [name, track] of tracks) {
        if (!loops.includes(name) && !track.failed) track.audio.stop();
      }
    },
    update(state) {
      const now = performance.now();
      const elapsed = (now - lastUpdate) / 1000;
      if (!active || elapsed < 0.05) return;
      lastUpdate = now;
      const dt = Math.min(elapsed, 0.15);
      const pace = state.run ? sat(state.speed / 34) : 0;
      const wind = state.run ? sat((state.wind ?? state.speed) / 34) : 0;
      const onSnow = state.run && state.contact && !state.air;
      const carving = smooth(0.07, 0.44, state.lean + 0.8 * state.skid);
      loopTrack('wind', level * (0.72 - 0.32 * wind), dt);
      loopTrack('wind-fast', level * 0.58 * wind ** 2, dt);
      loopTrack('snow', onSnow ? level * Math.min(1, 1.45 * pace ** 1.15) : 0, dt);
      loopTrack('snow-edge', onSnow ? level * 0.78 * smooth(0.05, 0.6, pace) * carving : 0, dt);
      const airborne = state.air ? smooth(0.22, 0.9, Math.max(state.airT, state.pred)) : 0;
      const music = state.run || state.park ? 1 - 0.53 * airborne : state.title && Music.titleOn() ? 0.5 : 0;
      loopTrack('music', music * level, dt);
    },
    event(event) {
      if (!active) return;
      const name = effects[event.type];
      if (!name || (event.type === 'land' && event.airT <= 0.14 && event.v <= 1.6)) return;
      const track = getTrack(name, false);
      if (track.failed) return;
      const volume = name === 'land' ? clamp(event.v / 4.5, 0.36, 1) : 1;
      track.audio.volume = level * volume;
      track.audio.stop();
      track.audio.play();
    },
    destroy() {
      active = false;
      for (const { audio } of tracks.values()) {
        try { audio.destroy(); } catch (error) { console.warn('[ski] audio cleanup unavailable', error); }
      }
      tracks.clear();
    }
  };
};
