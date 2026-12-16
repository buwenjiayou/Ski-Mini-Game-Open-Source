const AdventureUI = (() => {
  let el, buttons, sets, water, deathStats, deathStatsSignature = '', yaw = 2.35, skiAngle = false, drag = null;
  const word = (zh, en) => I18N.lang === 'en' ? en : zh;
  const label = k => word(k.zh, k.en);
  const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const categories = [
    ['coat', '外套颜色', 'Jacket color'], ['helmet', '头盔颜色', 'Helmet color'], ['skis', '雪板颜色', 'Ski color'], ['pack', '背包颜色', 'Pack color'],
    ['coatPattern', '外套图案', 'Jacket print'], ['skiPattern', '雪板图案', 'Ski print'],
  ];
  const notices = {
    boost: ['腾跃', 'Boost Jump'], spin: ['滞空旋转', 'Air Spin'], brake: ['急刹', 'Power Brake'], thrust: ['喷气加速', 'Jet Boost'],
    ground: ['着地后才能腾跃', 'Touch down before using Boost Jump'],
    shortSpin: ['即将落地，来不及转体', 'Too close to landing to spin'],
    brakeGround: ['滑行中着地才可急刹', 'Power Brake needs speed and snow contact'],
    hardLanding: ['未开伞重摔', 'Hard landing without a chute'],
    treeHit: ['撞到树干', 'Tree impact'],
    safeLanding: ['安全着陆', 'Safe landing'],
    iceHit: ['被落冰击中', 'Hit by falling ice'],
    wallHit: ['撞上冰墙', 'Hit the ice wall'],
    blockHit: ['撞上冰块', 'Hit an ice block'],
    bearCatch: ['被棕熊追上了', 'Caught by the bear'],
    goldRing: ['技能冷却已刷新', 'Skill cooldowns reset'],
  };
  const make = (tag, root, className) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    root.appendChild(node);
    return node;
  };
  const pending = () => UI.state === 'run' && !UI.open && !UI.layerTop() && !App.paused && Game.mode === 'run' && AdventureRun.active();
  // Native scroll gestures follow the browser axes even when the game is rotated.
  function bindRotatedScroll(panel) {
    let finger = null, suppressClick = false;
    panel.addEventListener('pointerdown', e => {
      if (!e.isPrimary) return;
      suppressClick = false;
      if (!View.forced || !el.app.classList.contains('outfitting') || e.pointerType !== 'touch') return;
      finger = { id: e.pointerId, y: View.y(e), top: panel.scrollTop, button: e.target.closest('button'), moved: false };
    });
    panel.addEventListener('pointermove', e => {
      if (e.pointerId !== finger?.id) return;
      const delta = finger.y - View.y(e);
      if (!finger.moved) {
        if (Math.abs(delta) < 6) return;
        finger.moved = true;
        try { panel.setPointerCapture(e.pointerId); } catch (_) { }
      }
      panel.scrollTop = finger.top + delta;
    });
    const release = e => { if (e.pointerId === finger?.id) finger = null; };
    panel.addEventListener('pointerup', e => {
      if (e.pointerId !== finger?.id) return;
      const { moved, button } = finger;
      finger = null;
      // A tap just after a synthetic scroll may not produce a browser click.
      const tap = !moved && button?.contains(document.elementFromPoint(e.clientX, e.clientY));
      suppressClick = moved || tap;
      if (tap) button.click();
    });
    panel.addEventListener('pointercancel', release);
    panel.addEventListener('lostpointercapture', e => { if (e.target === panel) release(e); });
    panel.addEventListener('click', e => {
      if (suppressClick && e.detail > 0) { suppressClick = false; e.preventDefault(); e.stopPropagation(); }
    }, true);
  }
  function init(start, chase, wardrobe, holdButton) {
    const get = id => document.getElementById(id);
    el = { app: get('app'), start: get('go-expedition'), chase: get('go-chase'), outfit: get('go-outfit'), tab: get('m-outfit'), area: get('outfit-options'), title: get('outfit-title'),
      preview: get('outfit-preview'), editor: get('outfit-editor'), turn: get('outfit-turn'), water: get('water-fx'), reset: get('outfit-reset'),
      hud: get('exp-hud'), skills: get('exp-skills'), warn: get('exp-notice'),
      message: get('exp-message'), rescue: get('exp-rescue'), readout: get('exp-rescue-text'), help: get('exp-help'),
      glide: get('exp-glide'), glideLeft: get('exp-glide-left'), glideRight: get('exp-glide-right'),
      farewell: get('exp-farewell'), farewellText: get('exp-farewell-text'), death: get('exp-death'), deathTitle: get('exp-death-title'),
      deathText: get('exp-death-text'), deathStats: get('exp-death-stats'), home: get('exp-home'), retry: get('exp-retry'),
      chaseHud: get('chase-hud'), gap: get('chase-gap'), danger: get('chase-danger'), ringHint: get('chase-ring-hint') };
    if (!el.start || !Expedition.available()) { el = null; return; }
    el.app.classList.add('adventure-web');
    for (const n of [el.start, el.chase, el.outfit, el.tab, el.help, el.water]) n.hidden = false;
    el.app.classList.toggle('has-expedition', !el.start.hidden);
    el.start.addEventListener('click', e => { e.stopPropagation(); start(); });
    el.chase.addEventListener('click', e => { e.stopPropagation(); chase(); });
    el.outfit.addEventListener('click', e => { e.stopPropagation(); wardrobe(); });
    buttons = AdventureRun.skills.map(skill => {
      const { id, key } = skill;
      const button = make('button', el.skills); button.type = 'button';
      button.setAttribute('aria-keyshortcuts', key);
      const kbd = make('kbd', button); kbd.textContent = key; kbd.setAttribute('aria-hidden', 'true');
      const icon = make('span', button, 'skill-badge'); icon.dataset.skill = id; icon.setAttribute('aria-hidden', 'true');
      const content = make('span', button, 'skill-label');
      const name = make('b', content), cd = make('small', content);
      const activate = () => { if (pending() && !button.disabled) AdventureRun.request(id); };
      button.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        activate();
      });
      button.addEventListener('click', e => { if (e.detail === 0) activate(); });
      for (const event of ['keydown', 'keyup']) button.addEventListener(event, e => {
        if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation();
      });
      return { skill, button, name, cd };
    });
    deathStats = ['distance', 'speed', 'time'].map(() => {
      const item = make('div', el.deathStats, 'death-stat');
      const value = make('b', item), label = make('small', item);
      return { item, value, label };
    });
    holdButton(el.rescue, 'rescue');
    holdButton(el.glideLeft, 'chuteLeft'); holdButton(el.glideRight, 'chuteRight');
    el.home.addEventListener('click', () => UI.toTop());
    el.retry.addEventListener('click', () => UI.toTop(!Course.multiplayer, Course.multiplayer));
    addEventListener('keydown', e => {
      if (e.defaultPrevented || e.repeat || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || !pending() ||
          e.target?.matches?.('input, textarea, select, [contenteditable]')) return;
      const digit = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
      const skill = digit && AdventureRun.skills.find(skill => skill.key === digit[1]);
      if (skill) { e.preventDefault(); AdventureRun.request(skill.id); }
    }, { capture: true });

    sets = categories.map(([field, zh, en]) => {
      const group = make('div', el.area, 'outfit-group'), heading = make('h5', group);
      heading.id = 'outfit-' + field;
      const picks = make('div', group, Outfit.colors[field] ? 'outfit-chips swatches' : 'outfit-chips');
      picks.setAttribute('role', 'group'); picks.setAttribute('aria-labelledby', heading.id);
      const items = (Outfit.colors[field] || Outfit.patterns).map((choice, index) => {
        const button = make('button', picks); button.type = 'button';
        if (choice.hex) button.style.setProperty('--sample', choice.hex);
        button.addEventListener('click', () => {
          Outfit.set(field, index);
          const showSkis = field === 'skiPattern' || field === 'skis';
          if (showSkis && !skiAngle) yaw = 2.35;
          skiAngle = showSkis;
          if (field === 'pack' && Math.cos(yaw) < 0.45) yaw = 0.57;
          updateOutfit();
        });
        return { button, choice };
      });
      return { field, zh, en, heading, items };
    });
    bindRotatedScroll(el.editor);
    bindRotatedScroll(el.tab.parentElement);
    el.reset.addEventListener('click', () => { Outfit.reset(); yaw = 2.35; skiAngle = false; updateOutfit(); });
    el.turn.addEventListener('click', () => { yaw = Math.cos(yaw) > 0 ? 2.35 : 0.57; skiAngle = false; App.redraw?.(); });
    el.preview.addEventListener('pointerdown', e => {
      if (e.target === el.turn || e.target.closest('button') || e.button !== 0 || drag) return;
      drag = { id: e.pointerId, x: View.x(e) };
      try { el.preview.setPointerCapture(e.pointerId); } catch (_) { }
    });
    el.preview.addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId) return;
      const x = View.x(e); yaw = (yaw + (x - drag.x) * 0.014) % TAU; drag.x = x;
      App.redraw?.();
    });
    const release = e => { if (drag?.id === e.pointerId) drag = null; };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) el.preview.addEventListener(event, release);
    water = [...el.water.querySelectorAll('button')];
    const paintWater = () => water.forEach(button => {
      const value = String(Variants.val.waterfx === button.dataset.water);
      if (button.getAttribute('aria-pressed') !== value) button.setAttribute('aria-pressed', value);
    });
    for (const button of water) button.addEventListener('click', () => {
      Variants.set('waterfx', button.dataset.water);
      paintWater(); App.redraw?.();
    });
    Variants.on(name => { if (name === 'waterfx') paintWater(); });
    paintWater();
    I18N.on(localize); localize();
  }
  function updateOutfit() {
    for (const set of sets) {
      const choice = Outfit.choices[set.field];
      text(set.heading, word(set.zh, set.en) + ' · ' + label(set.items[choice].choice));
      set.items.forEach(({ button }, i) => button.setAttribute('aria-pressed', i === choice ? 'true' : 'false'));
    }
    if (App.paused && App.redraw) App.redraw();
  }
  function localize() {
    text(el.start, label(Expedition.mountain));
    text(el.chase, word('追逐模式', 'Bear Chase'));
    text(el.ringHint, word('穿过金环可以刷新技能CD', 'Pass through gold rings to reset skill cooldowns'));
    text(el.danger, word('棕熊逼近 · 保持速度', 'Bear closing in · keep your speed'));
    el.skills.setAttribute('aria-label', word('滑雪技能', 'Ski skills'));
    text(el.outfit, word('换装', 'Outfit')); text(el.tab, el.outfit.textContent);
    el.glideLeft.setAttribute('aria-label', word('向左控伞', 'Steer chute left'));
    el.glideRight.setAttribute('aria-label', word('向右控伞', 'Steer chute right'));
    text(el.farewellText, word('你的滑雪到此结束。', 'Your ski run ends here.'));
    text(el.deathTitle, word('本次滑行已结束', 'Run over'));
    ['滑行距离', '最高速度', '本局用时'].forEach((zh, i) => text(deathStats[i].label, word(zh, ['Distance', 'Top speed', 'Run time'][i])));
    text(el.home, word('返回首页', 'Back to title'));
    text(el.title, word('雪具与外观', 'Ski outfit'));
    el.preview.setAttribute('aria-label', word('人物全身与雪板预览', 'Full skier and ski preview'));
    el.turn.title = word('旋转人物', 'Turn the skier');
    el.turn.setAttribute('aria-label', el.turn.title);
    text(el.water.querySelector('h4'), word('水幕特效', 'Water effects'));
    ['关闭', '标准', '增强'].forEach((zh, i) => text(water[i], word(zh, ['Off', 'Standard', 'Enhanced'][i])));
    text(el.reset, word('恢复原版', 'Restore defaults'));
    text(el.help, word('1 腾跃 · 2 急刹（空中转体 90°–720°） · 3 喷气加速（4 秒）。专业赛道和追逐模式失衡时长按开伞。追逐模式技能冷却 ×5，穿过金环可刷新。',
      '1 Boost Jump · 2 Power Brake (90°–720° spin in the air) · 3 Jet Boost (4 s). Hold to open the chute during a fall on the Pro Course or in Bear Chase. Chase cooldowns are 5×. Pass through a gold ring to reset them.'));
    for (const set of sets) for (const { button, choice } of set.items) {
      const name = label(choice);
      if (!choice.hex) text(button, name);
      button.setAttribute('aria-label', name); button.title = name;
    }
    buttons.forEach(({ skill, button, name }) => {
      text(name, label(skill));
      button.setAttribute('aria-label', skill.id === 'brake' ? word('急刹（空中转体）', 'Power Brake (Air Spin when airborne)') : label(skill));
    });
    updateOutfit(); frame();
  }
  function frame() {
    if (!el) return;
    const death = AdventureRun.state.death;
    const pouncing = !!death?.capture && death.time < BearCapture.farewellAt;
    el.app.classList.toggle('fallen', !!death);
    el.app.classList.toggle('bear-pounce', pouncing);
    const settled = death && death.time >= death.duration && UI.dead();
    el.farewell.hidden = Game.mode !== 'dying' || UI.state !== 'run' || pouncing;
    el.death.hidden = UI.state !== 'dead';
    if (!el.death.hidden && death) {
      text(el.deathText, word(...notices[death.reason]));
      text(el.retry, Course.multiplayer ? word('回到房间', 'Back to room') : word('再滑一次', 'Try again'));
      const distance = Math.floor(Game.runDistance || 0), speed = Math.round((Game.topSpeed || 0) * 3.6), seconds = Math.max(0, Game.runT || 0);
      const duration = Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
      const values = [distance.toLocaleString('en-US') + ' m', speed + ' km/h', duration];
      const signature = values.join('|') + '|' + (I18N.en() ? 'en' : 'zh');
      if (signature !== deathStatsSignature) { deathStatsSignature = signature; deathStats.forEach((stat, i) => text(stat.value, values[i])); }
    }
    if (settled) el.retry.focus({ preventScroll: true });
    const on = pending();
    const racing = AdventureRun.challenge();
    const chasing = on && ChaseRun.visible();
    el.app.classList.toggle('challenge-run', on && racing);
    el.chaseHud.hidden = !chasing;
    el.hud.hidden = !on;
    const open = on && AdventureRun.state.rescue === 'open';
    el.app.classList.toggle('chuting', open);
    el.glide.hidden = !open || !UI.hh;
    if (!on) return;
    const state = AdventureRun.state;
    buttons.forEach(({ skill, button, cd }) => {
      const remaining = skill.id === 'thrust' ? state.thrust : 0;
      const { action, seconds, blocked } = AdventureRun.skillStatus(skill, Game.s);
      const maxCooldown = AdventureRun.cooldownFor(skill);
      const ratio = Math.max(0, Math.min(1, seconds / maxCooldown));
      if (button.style.getPropertyValue('--cd') !== String(ratio)) button.style.setProperty('--cd', String(ratio));
      button.hidden = !AdventureRun.skillAvailable(skill);
      button.classList.toggle('thrusting', remaining > 0);
      if (button.disabled !== blocked) button.disabled = blocked;
      text(cd, remaining > 0 ? word('推进 ', 'Jet ') + Math.ceil(remaining) + 's'
        : seconds > 0 ? Math.ceil(seconds) + 's' : action === 'spin' ? word('转体就绪', 'Spin ready') : word('就绪', 'Ready'));
    });
    const distance = -Game.s.p[2], ice = state.ice.find(i => (i.phase === 'warning' || i.phase === 'falling') && i.s >= distance - 2);
    if (chasing) chaseFrame(distance);
    const rescue = state.rescue === 'pending';
    let alert = rescue ? word('陡降失衡', 'Unstable descent') : '';
    if (open) alert = UI.hh ? word('拖动画面环视 · 按住两侧控伞', 'Drag to look · Hold a side arrow to steer') :
      word('右键拖动或 I J K L 环视 · 左右键控伞', 'Right-drag or use I J K L to look · Arrow keys steer');
    if (!alert && ice) {
      const d = Math.max(0, Math.round((ice.s - distance) / 5) * 5);
      alert = word('前方落冰 · ' + d + ' 米 · 避开红圈', 'Falling ice · ' + d + ' m · avoid the red ring');
    }
    if (!alert && Course.expedition && Expedition.rescueAhead(distance)) alert = word('前方大落差 · 准备开伞', 'Big drop ahead · prepare to open your chute');
    if (!alert && (Course.expedition || racing && Rings.line.st === 'go')) {
      const ahead = Expedition.nearby(distance, 0, 30).some(segment => {
        const blocks = Course.expedition ? segment.expedition.blocks : Rings.iceBlocks(segment);
        return blocks?.some(block => block.s >= distance && block.s <= distance + 30 && Math.abs(Game.s.p[0] - block.x) <= block.halfWidth + 3);
      });
      if (ahead) alert = racing ? word('前方冰块 · 注意绕行', 'Ice block ahead · steer around')
        : word('前方冰块 · 绕行或腾跃', 'Ice block ahead · steer around or use Boost Jump');
    }
    if (!alert && state.noticeTime > 0 && notices[state.notice]) alert = word(...notices[state.notice]);
    el.warn.hidden = !alert; el.rescue.hidden = !rescue;
    el.warn.classList.toggle('with-rescue', rescue);
    el.warn.classList.toggle('danger', rescue || !!ice);
    if (alert) text(el.message, alert);
    if (rescue) {
      text(el.readout, UI.hh ? word('长按开伞', 'Hold to open') : word('长按 E 或点按并保持', 'Hold E or hold this button'));
      el.rescue.style.setProperty('--hold', String(sat(state.hold / AdventureRun.holdTime)));
    }
  }
  function chaseFrame(distance) {
    const state = ChaseRun.state, metres = Math.max(1, Math.round(state.gap));
    text(el.gap, word('棕熊距离 ' + metres + ' 米', 'Bear gap ' + metres + ' m'));
    el.danger.hidden = !state.danger;
    el.chaseHud.classList.toggle('danger', state.danger);
    const ring = ChaseRun.nextRing(distance), camera = Render.cam;
    el.ringHint.hidden = true;
    if (!ring?.hint || ring.s - distance > 80 || ring.s - distance < 4) return;
    const rel = v3.sub([ring.x, ring.y + ring.r + 0.38, -ring.s], camera.pos);
    const depth = v3.dot(rel, camera.fwd);
    if (depth < 2) return;
    const h = Math.tan(camera.fovY / 2) * depth;
    const x = 50 * (1 + v3.dot(rel, camera.right) / (h * Render.W / Render.H));
    const y = 50 * (1 - v3.dot(rel, camera.up) / h);
    if (x < 16 || x > 84 || y < 18 || y > 76) return;
    el.ringHint.style.left = x + '%'; el.ringHint.style.top = y + '%';
    el.ringHint.hidden = false;
  }
  function preview() {
    if (!el?.app.classList.contains('outfitting') || !el.preview.offsetWidth) return null;
    const box = el.preview.getBoundingClientRect(), center = { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
    return { x: View.x(center) / View.w, y: View.y(center) / View.h, w: el.preview.offsetWidth, h: el.preview.offsetHeight, yaw, skiAngle };
  }
  return { init, frame, preview };
})();
