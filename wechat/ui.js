const UI = (() => {
  const U = { state: 'load', open: false, paused: false };
  const hud = platform.overlay;
  const touches = new Map();
  const snow = '#f4f7fb', sun = '#ffd08a', dim = 'rgba(244,247,251,.66)';
  const border = 'rgba(244,247,251,.22)', glass = 'rgba(7,11,18,.56)';
  const numbers = { font: 'numbers', shadow: true };
  const serif = { font: 'serif', shadow: true };
  const weatherNames = { clear: '晴', light: '小雪', heavy: '大雪', aurora: '极光' };
  const stageNames = { bowl: 'OPEN BOWL', steeps: 'THE STEEPS', glade: 'GLADE', rollers: 'ROLLERS',
    gully: 'GULLY', kickers: 'KICKERS', powder: 'DEEP POWDER', ridge: 'RIDGE', moguls: 'MOGULS', corridor: 'FOREST LANE' };
  const outfitFields = [
    ['coat', '外套颜色'], ['helmet', '头盔颜色'], ['skis', '雪板颜色'],
    ['pack', '背包颜色'], ['coatPattern', '外套图案'], ['skiPattern', '雪板图案']
  ];
  const notices = {
    hardLanding: '未开伞重摔', treeHit: '撞到树干', wallHit: '撞上冰墙',
    blockHit: '撞上冰块', iceHit: '被落冰击中', bearCatch: '被棕熊追上',
    safeLanding: '安全着陆', goldRing: '技能冷却已刷新', ground: '着地后才能腾跃',
    shortSpin: '即将落地，来不及转体', brakeGround: '滑行中着地才可急刹'
  };
  let selected = 'beginner';
  let loading = '醒来';
  let progress = 0;
  let failure = '', failureDetail = '';
  let raceHud;
  let panel = '';
  let outfitYaw = 2.35;
  let outfitSkis = false;
  let outfitDrag;
  let lastSegment = -1;
  let segmentShownAt = 0;
  const courseNames = { beginner: '入门赛道', expert: '专业赛道', chase: '追逐模式', challenge: '挑战模式' };
  const revealDuration = 300;
  let transition = null;
  let resultAt = 0;
  let returnView = 'chase';

  function layout() {
    const { width, height, safeArea, menu } = platform;
    const safe = safeArea && safeArea.right > width / 2 && safeArea.bottom <= height + 2 ? safeArea : null;
    return {
      left: Math.max(20, safe?.left || 0),
      right: Math.max(20, width - (safe?.right || width)),
      top: Math.max(0, safe?.top || 0) + 16,
      bottom: Math.max(0, height - (safe?.bottom || height)) + 18,
      capsuleBottom: menu?.bottom >= 0 && menu.bottom < height * 0.30 ? menu.bottom : 0
    };
  }

  function shade(width, height, title) {
    hud.rect(0, 0, width, height, hud.gradient(0, 0, 0, height, [
      [0, title ? 'rgba(5,8,13,.42)' : 'rgba(5,8,13,.24)'], [.2, 'rgba(5,8,13,0)'],
      [.74, 'rgba(5,8,13,0)'], [1, title ? 'rgba(5,8,13,.50)' : 'rgba(5,8,13,.34)']
    ]));
  }

  function corner(width, edges, run) {
    const right = width - edges.right + 2;
    const y = Math.max(edges.top - 8, edges.capsuleBottom + 5);
    const slot = 44;
    hud.box(right - slot * (run ? 2 : 1) - 5, y, slot * (run ? 2 : 1) + 5, 44, 22,
      'rgba(5,8,13,.28)', 'rgba(244,247,251,.10)');
    const toggleSound = () => {
      Sound.setOn(!Sound.on);
      hud.refresh();
    };
    if (run) {
      hud.icon('menu', right - slot * 1.5, y + 22, 19);
      hud.target(right - slot * 2, y, slot, 44, () => pause(true));
    }
    hud.icon(Sound.on ? 'sound' : 'mute', right - slot / 2, y + 22, 19, Sound.on ? snow : dim);
    hud.target(right - slot, y, slot, 44, toggleSound);
    const minute = Math.floor((Sky.clock % 1440 + 1440) % 1440);
    const time = String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
    const weather = Weather.shown?.() || 'light';
    const clockY = y + 49;
    hud.icon(weatherNames[weather] ? weather : 'light', right - 66, clockY + 9, 16);
    hud.text(time, right - 8, clockY + 9, 20, 'right', snow, { ...numbers, weight: 500 });
    hud.text(WorldClock.cities[WorldClock.city].name + ' · ' + (weatherNames[weather] || '小雪'),
      right - 8, clockY + 28, 11, 'right', snow, { shadow: true });
    hud.target(right - 98, clockY - 3, 98, 43, () => showPanel('clock'));
  }

  function lobby(width, height, edges) {
    shade(width, height, true);
    hud.rect(0, 0, width, height, hud.gradient(0, 0, width, 0, [
      [0, 'rgba(5,8,13,.41)'], [.39, 'rgba(5,8,13,.14)'], [.67, 'rgba(5,8,13,0)']
    ]));
    const x = edges.left + clamp(width * .04, 4, 76);
    const column = Math.min(clamp(width * .48, 245, 380), width - x - edges.right);
    const roomy = height - edges.top - edges.bottom >= 275;
    const titleSize = clamp(height * .14, 32, 82);
    const row = 44, gap = 5;
    const titleY = Math.max(edges.top + titleSize / 2 - 6, (height - 292) / 2 + 24);
    hud.text('天空之境', x, titleY, titleSize, 'left', snow, { ...serif, weight: 700 });
    const ruleY = titleY + titleSize / 2 + 9;
    hud.rect(x, ruleY, 26, 1, sun);
    hud.text('我想，毕业很多年以后，我还是会怀念在小岛滑雪的日子',
      x, ruleY + 15, height < 330 ? 12 : 13, 'left', snow, serif);
    hud.text('布文佳油  带你解锁滑雪天赋', x, ruleY + 42, 13, 'left', dim, { shadow: true });
    const y = ruleY + 60, half = (column - gap) / 2, third = (column - 2 * gap) / 3;
    hud.button('入门赛道', x, y, half, row, () => choose('beginner'));
    hud.button('专业赛道', x + half + gap, y, half, row, () => choose('expert'), { primary: true });
    hud.button('追逐模式', x, y + row + gap, half, row, () => choose('chase'), { quiet: true });
    hud.button('挑战模式', x + half + gap, y + row + gap, half, row, () => choose('challenge'), { quiet: true });
    const moreY = y + 2 * (row + gap);
    hud.button('换装', x, moreY, third, row, () => showPanel('outfit'), { pill: true, quiet: true });
    hud.button('视角与画质', x + third + gap, moreY, third, row, () => showPanel('view'), { pill: true, quiet: true });
    hud.button('操作', x + 2 * (third + gap), moreY, third, row, () => showPanel('keys'), { pill: true, quiet: true });
    if (roomy && moreY + row + 17 < height - edges.bottom + 2) {
      hud.text('在画面左侧拖动转弯', x, moreY + row + 16, 13, 'left', snow, { shadow: true });
    }
    corner(width, edges, false);
  }

  function paintPanel(width, height, edges) {
    const outfit = panel === 'outfit';
    const panelHeight = outfit ? 290 : panel === 'view' ? 291 : 250;
    const w = Math.min(outfit ? 390 : 416, width - edges.left - edges.right - 12);
    const x = outfit ? edges.left + 10 : (width - w) / 2;
    const y = Math.max(12, (height - panelHeight) / 2);
    if (!outfit) hud.rect(0, 0, width, height, 'rgba(5,8,13,.53)');
    hud.box(x, y, w, panelHeight, 14, 'rgba(7,11,18,.82)', border);
    hud.button('返回', x + 14, y + 12, 80, 44, () => showPanel(''), { quiet: true, pill: true, icon: 'back' });
    hud.text(({ outfit: '换装', view: '视角与画质', keys: '操作', clock: '雪山时间' })[panel],
      x + w - 19, y + 33, 20, 'right', snow, { ...serif, weight: 600 });
    if (panel === 'keys') {
      const instructions = [
        ['左手左右推', '在画面左侧按住拖动转向'],
        ['往上／下推', '前压搓雪减速，后压压刃'],
        ['跳／加速', '按住蓄力或压低，松开起跳'],
        ['机位', '点相机切换视角，右侧拖动环顾']
      ];
      instructions.forEach(([label, detail], index) => {
        hud.text(label, x + 24, y + 82 + index * 38, 13, 'left', sun);
        hud.text(detail, x + 115, y + 82 + index * 38, 13, 'left', dim);
      });
    } else if (panel === 'view' || panel === 'clock') {
      const camera = panel === 'view';
      const items = camera ? Game.views.map(({ id, name }) => [id, name])
        : Object.entries(WorldClock.cities).map(([id, city]) => [id, city.name]);
      const itemWidth = (w - 50) / 3;
      items.forEach(([id, label], index) => {
        const active = camera ? Game.view === id : WorldClock.city === id;
        hud.button(label, x + 18 + (index % 3) * (itemWidth + 7), y + 68 + Math.floor(index / 3) * 53,
          itemWidth, 45, () => {
            if (camera) Game.setView(id);
            else WorldClock.select(id);
            hud.refresh();
          }, { primary: active, viewpoint: camera ? id : undefined });
      });
      if (camera) {
        hud.text('画质', x + 20, y + 232, 12, 'left', dim);
        const qualityWidth = (w - 57) / 4;
        ['auto', 0, 1, 2].forEach((id, index) => {
          const label = id === 'auto' ? '自动' : Quality.LEVELS[id].name;
          hud.button(label, x + 18 + index * (qualityWidth + 7), y + 242, qualityWidth, 40, () => {
            Quality.select(id);
            hud.refresh();
          }, { primary: Quality.pick === id, quiet: true });
        });
      }
    } else {
      hud.button('恢复默认', x + 102, y + 12, 96, 44, () => {
        Outfit.reset();
        outfitYaw = 2.35;
        outfitSkis = false;
        hud.refresh();
      }, { quiet: true, pill: true });
      outfitFields.forEach(([field, label], index) => {
        const colors = Outfit.colors[field];
        const choices = colors || Outfit.patterns;
        const rowY = y + 62 + index * 35;
        hud.text(label, x + 16, rowY + 16, 12, 'left', dim);
        const step = (w - 105) / choices.length;
        choices.forEach((choice, i) => {
          const sx = x + 86 + i * step;
          const active = Outfit.choices[field] === i;
          const select = () => {
            Outfit.set(field, i);
            outfitSkis = field === 'skiPattern' || field === 'skis';
            if (field === 'pack' && Math.cos(outfitYaw) < .45) outfitYaw = .57;
            hud.refresh();
          };
          if (colors) {
            hud.box(sx + 5, rowY + 4, 23, 23, 12, choice.hex, active ? sun : border);
            if (active) hud.arc(sx + 16.5, rowY + 15.5, 14, 1, sun, 1);
            hud.target(sx, rowY, step, 34, select);
          } else {
            hud.button(choice.zh, sx, rowY + 2, step - 4, 29, select, { primary: active, size: 11 });
          }
        });
      });
      hud.button('转身', width - edges.right - 68, height - edges.bottom - 43, 68, 43, () => {
        outfitYaw = Math.cos(outfitYaw) > 0 ? 2.35 : .57;
        outfitSkis = false;
        hud.refresh();
      }, { quiet: true, pill: true });
    }
  }

  function showPanel(next) {
    clearInput();
    outfitDrag = null;
    panel = next;
    hud.refresh();
  }

  function steering(x, y) {
    const drag = Input.drag;
    const fa = Variants.val.fa === 'b';
    const dx = drag ? clamp((drag.x - drag.x0) * .42, -38, 38) : 0;
    const dy = drag && fa ? clamp((drag.y - drag.y0) * .42, -32, 32) : 0;
    hud.strokeLine(x - 38, y, x + 38, y, border);
    if (fa) {
      hud.strokeLine(x, y - 32, x, y + 32, border);
      hud.text('前压', x, y - 44, 11, 'center', dy < -12 ? sun : dim, { shadow: true });
      hud.text('后压', x, y + 44, 11, 'center', dy > 12 ? sun : dim, { shadow: true });
    }
    if (drag) hud.strokeLine(x, y, x + dx, y + dy, sun);
    hud.box(x + dx - 3.5, y + dy - 3.5, 7, 7, 3.5, drag ? sun : dim);
  }

  function drawPad(label, key, x, y, size, fontSize, charge = 0) {
    const held = Input.btn[key];
    const radius = size / 2 - 9;
    hud.box(x - radius, y - radius, radius * 2, radius * 2, radius,
      held ? 'rgba(255,208,138,.92)' : 'rgba(5,8,13,.16)', held ? null : 'rgba(244,247,251,.50)');
    hud.text(label, x, y, fontSize, 'center', held ? '#1b1408' : snow, { shadow: !held });
    if (held && charge > 0) hud.arc(x, y, size / 2 - 3, sat(charge), sun);
    hud.target(x - size / 2, y - size / 2, size, size,
      () => { Input.btn[key] = true; hud.refresh(); },
      () => { Input.btn[key] = false; hud.refresh(); });
  }

  function clearInput() {
    for (const [id, release] of touches) {
      if (release) release();
      else platform.dispatchPointer('pointercancel', { identifier: id, clientX: 0, clientY: 0 });
    }
    touches.clear();
    Input.drag = null;
    AdventureRun.clearInput();
  }

  function farewell(death, width, height, edges) {
    const start = death.capture ? BearCapture.farewellAt : 0;
    if (death.time < start) return;
    hud.fade(smooth(0, .55, death.time - start), () => {
      hud.rect(0, 0, width, height, hud.gradient(0, 0, 0, height * .45, [
        [0, 'rgba(7,17,28,.67)'], [1, 'rgba(7,17,28,0)']
      ]));
      hud.text('你的滑雪到此结束。', width / 2, edges.top + Math.max(34, height * .12),
        height < 520 ? 25 : 34, 'center', '#f0f8fc', { ...serif, weight: 500 });
    });
  }

  function deathResult(death, width, height) {
    const w = Math.min(438, width - 40), x = (width - w) / 2, y = (height - 216) / 2;
    const seconds = Math.floor(Game.runT);
    const duration = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    const stats = [
      ['滑行距离', Math.floor(Game.runDistance) + ' m'],
      ['最高速度', Math.round(Game.topSpeed * 3.6) + ' km/h'],
      ['本局用时', duration]
    ];
    hud.fade(smooth(0, 260, performance.now() - resultAt), () => {
      hud.rect(0, 0, width, height, 'rgba(5,8,13,.48)');
      hud.box(x, y, w, 216, 14, 'rgba(7,11,18,.82)', border);
      hud.rect(width / 2 - 40, y, 80, 1, sun);
      hud.text('本次滑行已结束', width / 2, y + 35, 24, 'center', snow, serif);
      hud.text(notices[death.reason] || '', width / 2, y + 68, 14, 'center', dim);
      const statWidth = (w - 54) / 3;
      stats.forEach(([label, value], index) => {
        const sx = x + 20 + index * (statWidth + 7);
        hud.box(sx, y + 93, statWidth, 55, 8, glass, border);
        hud.text(value, sx + statWidth / 2, y + 111, 17, 'center', snow, numbers);
        hud.text(label, sx + statWidth / 2, y + 133, 11, 'center', dim);
      });
      const button = Math.min(126, (w - 50) / 2);
      hud.button('再滑一次', width / 2 - button - 5, y + 163, button, 44,
        () => choose(selected), { primary: true, accent: true });
      hud.button('返回首页', width / 2 + 5, y + 163, button, 44, home);
    });
  }

  function paint() {
    const width = platform.width, height = platform.height;
    const center = width / 2;
    const edges = layout();
    if (U.state === 'load' || failure) {
      hud.loading(progress, failure || loading, edges.left + width * .04);
      if (failureDetail) {
        const left = Math.max(edges.left + width * .04, width * .085);
        hud.text(failureDetail, left, height * .69 + 39, 13, 'left', dim, { shadow: true });
      }
      return;
    }
    if (transition) {
      hud.mountainLoading(transition, edges);
      return;
    }
    const death = AdventureRun.state.death;
    if (U.state === 'dying') {
      farewell(death, width, height, edges);
      return;
    }
    if (U.state === 'dead') {
      deathResult(death, width, height);
      return;
    }
    if (panel) {
      paintPanel(width, height, edges);
      return;
    }
    if (U.state === 'title') {
      lobby(width, height, edges);
      return;
    }
    if (U.paused || U.state === 'finish') {
      const over = U.state === 'finish';
      const title = over ? '挑战完成' : '已暂停';
      const detail = over ? (Rings.line.finHud?.score || 0).toFixed(2) + ' 秒' : '';
      hud.rect(0, 0, width, height, 'rgba(5,8,13,.48)');
      hud.box(center - 157, height / 2 - 106, 314, 210, 14, 'rgba(7,11,18,.78)', border);
      hud.rect(center - 40, height / 2 - 106, 80, 1, sun);
      hud.text(title, center, height / 2 - 67, 28, 'center', snow, serif);
      if (detail) hud.text(detail, center, height / 2 - 31, 14, 'center', dim);
      hud.button(over ? '再滑一次' : '继续滑行', center - 126, height / 2 + 3, 120, 42,
        over ? () => choose(selected) : () => pause(false), { primary: true, accent: true });
      hud.button('返回首页', center + 6, height / 2 + 3, 120, 42, home);
      return;
    }
    shade(width, height, false);
    const speed = Math.round(Math.hypot(...Game.s.v) * 3.6);
    const distance = Math.floor(Game.runDistance);
    const { left, right, top, bottom } = edges;
    const speedSize = clamp(height * .115, 35, 64);
    hud.text(String(speed), left, top + speedSize * .46, speedSize, 'left', snow, { ...numbers, weight: 300 });
    hud.text('K M / H   ·   落差 ' + Math.max(0, Math.round(Game.drop || 0)) + ' M',
      left, top + speedSize + 5, 10, 'left', dim, { ...numbers, weight: 500 });
    hud.rect(left, top + speedSize + 17, 68, 1, border);
    hud.rect(left, top + speedSize + 17, 68 * sat(speed / 130), 1, sun);
    hud.box(center - 54, top, 108, 28, 14, 'rgba(7,11,18,.36)', border);
    hud.text('距离', center - 19, top + 14, 10, 'center', dim);
    hud.text(distance < 1000 ? distance + ' m' : (distance / 1000).toFixed(2) + ' km',
      center + 15, top + 14, 14, 'center', snow, { ...numbers, weight: 600 });
    const courseDistance = -Game.s.p[2];
    const segment = Course.segAt(courseDistance + 2.5 * Math.max(0, -Game.s.v[2]));
    if (segment.idx !== lastSegment) {
      lastSegment = segment.idx;
      segmentShownAt = Game.runT;
    }
    if (Game.runT - segmentShownAt < 6) {
      const sx = left + (height < 410 ? 108 : 0);
      const sy = height < 410 ? top + 6 : top + speedSize + 39;
      const count = String(segment.idx + 1).padStart(2, '0');
      hud.rect(sx, sy, 1, 41, sun);
      hud.text(count + '  ·  ' + (segment.expedition?.en?.toUpperCase() || stageNames[segment.type] || ''),
        sx + 13, sy + 6, 10, 'left', dim, { ...numbers, weight: 600 });
      hud.text(segment.expedition?.zh || SEG_NAMES[segment.type] || '',
        sx + 13, sy + 29, clamp(height * .065, 20, 33), 'left', snow, serif);
    }
    corner(width, edges, true);
    if (ChaseRun.active() && ChaseRun.state.gap != null) {
      const danger = ChaseRun.state.danger;
      hud.box(center - 88, top + 36, 176, 30, 15, danger ? 'rgba(42,14,16,.82)' : glass,
        danger ? '#ff8566' : 'rgba(255,208,138,.72)');
      hud.text('棕熊距离 ' + Math.max(1, Math.round(ChaseRun.state.gap)) + ' 米', center, top + 51, 14, 'center',
        danger ? '#ffe4dc' : '#ffe8c4');
    }
    if (Rings.line.id && raceHud?.style.display !== 'none') {
      const cd = Rings.line.q?.('cd');
      const timer = Rings.line.q?.('tm')?.textContent;
      const subtitle = Rings.line.q?.('sub')?.textContent;
      if (timer) hud.text(timer, center, top + 48, 24, 'center', snow, numbers);
      if (subtitle) hud.text(subtitle, center, top + 67, 12, 'center', dim, { shadow: true });
      if (cd?.classList.contains('on')) hud.text(String(cd.textContent), center, height / 2, 38, 'center', sun, numbers);
    }

    const state = AdventureRun.state;
    const touchDown = key => () => { Input.btn[key] = true; hud.refresh(); };
    const touchUp = key => () => { Input.btn[key] = false; hud.refresh(); };
    const hold = (label, key, x, y, w) => hud.button(label, x, y, w, 44,
      touchDown(key), { release: touchUp(key), primary: true, accent: true, pill: true });
    if (state.rescue === 'open') {
      hold('←', 'chuteLeft', left, height - bottom - 44, 52);
      hold('→', 'chuteRight', width - right - 52, height - bottom - 44, 52);
      return;
    }
    if (state.rescue === 'pending') {
      hold('长按开伞', 'rescue', center - 56, height / 2 + 26, 112);
      hud.rect(center - 46, height / 2 + 71, 92 * sat(state.hold / AdventureRun.holdTime), 2, '#ff8566');
    }
    const ice = state.ice.find(hazard => hazard.s >= courseDistance && hazard.s < courseDistance + 50);
    const alert = ice ? '前方落冰，请避开红圈'
      : Course.expedition && Expedition.rescueAhead(courseDistance) ? '前方大落差，准备开伞'
      : state.noticeTime > 0 ? notices[state.notice] : '';
    if (alert && !state.rescue) {
      hud.box(center - 95, height * 0.26, 190, 30, 15, 'rgba(7,11,18,.80)', 'rgba(255,208,138,.72)');
      hud.text(alert, center, height * 0.26 + 15, 14, 'center', '#ffcca4');
    }
    if (Game.runT < 9 && Game.mode === 'run' && !state.rescue) {
      const hintY = Math.min(height / 2 + 12, height - bottom - 131);
      hud.box(left, hintY - 17, 210, 34, 17, 'rgba(5,8,13,.36)');
      hud.strokeLine(left + 14, hintY, left + 53, hintY, dim);
      const point = left + 34 + Math.sin(Game.runT * 3.7) * 13;
      hud.box(point - 5, hintY - 5, 10, 10, 5, snow);
      hud.text('在画面左侧左右拖动', left + 64, hintY, 12);
    }
    steering(left + 56, height - bottom - 52);
    const padX = width - right - 28, padY = height - bottom - 31;
    drawPad('跳', 'jump', padX, padY, 56, 15, Game.s.charge);
    drawPad('加速', 'tuck', padX, padY - 56, 52, 12);
    hud.icon('camera', padX, padY - 108, 20, 'rgba(244,247,251,.83)');
    hud.target(padX - 22, padY - 130, 44, 44, () => Game.nextView(1));
    const size = 60, gap = 10;
    const available = AdventureRun.skills.filter(skill => AdventureRun.skillAvailable(skill));
    const skillX = width - right - 65 - (size + gap) * available.length + gap;
    for (const [slot, skill] of available.entries()) {
      const { action, seconds, blocked } = AdventureRun.skillStatus(skill, Game.s);
      const active = skill.id === 'thrust' && state.thrust > 0;
      hud.skill(action === 'spin' ? '转体' : skill.zh, AdventureRun.skills.indexOf(skill),
        skillX + slot * (size + gap), height - bottom - 62, size, () => AdventureRun.request(skill.id), {
          blocked, active, progress: active ? sat(state.thrust / skill.duration) : sat(seconds / AdventureRun.cooldownFor(skill)),
          readout: active ? state.thrust.toFixed(1) + 's' : seconds > 0 ? Math.ceil(seconds) + 's' : '就绪'
        });
    }
  }

  function draw() {
    const solid = U.state === 'load' || !!failure || (transition && transition.revealAt === null);
    hud.draw(paint, !!solid, App.gfx?.resetState, transition);
  }

  function redraw() {
    hud.refresh();
    draw();
  }

  function pause(on) {
    if (U.state !== 'run' || Game.mode === 'dying' || U.paused === on) return;
    clearInput();
    App.paused = U.paused = on;
    Sound.refresh();
    if (on && !App.swapping) {
      Render.render();
      redraw();
    } else hud.refresh();
  }

  function choose(mode) {
    if (!App.ready || !['title', 'dead', 'finish'].includes(U.state)) return;
    if (U.state === 'title') returnView = Game.view;
    selected = mode;
    panel = '';
    lastSegment = -1;
    clearInput();
    U.paused = App.paused = false;
    Sound.unlock();
    Rings.chal = mode === 'challenge';
    Variants.set('rline', Rings.chal ? 'a' : 'off');
    return U.go(mode).catch(U.fail);
  }

  function beginTransition(state, destination) {
    U.state = state;
    transition = {
      returning: state === 'returning', destination, startedAt: performance.now(),
      frame: null, revealAt: null, fraction: 0, opacity: 1, stage: '准备场景'
    };
    U.paused = App.paused = false;
    App.resumeK = 1;
    if (App.swapping) App.swapping.run = false;
    redraw();
    return new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  }

  async function home() {
    clearInput();
    panel = '';
    await beginTransition('returning', '长白山 · 大厅');
    Game.mode = 'title';
    Variants.set('rline', 'off');
    Rings.chal = false;
    ChaseRun.select(false);
    Game.setView(returnView, true);
    App.newMountain(Course.mountains[0].seed);
    Render.cutMotion();
    transition.frame = Render.frame;
    Sound.refresh();
  }

  U.init = () => {
    const handle = (event, type) => {
      if (!App.ready || ['load', 'starting', 'returning', 'dying'].includes(U.state) || Game.mode === 'dying') return;
      for (const touch of event.changedTouches || []) {
        const id = touch.identifier;
        if (type === 'pointerdown') {
          const hit = hud.hit(touch.clientX, touch.clientY);
          if (hit) {
            try {
              const action = hit.action();
              if (action?.catch) action.catch(U.fail);
            } catch (error) { U.fail(error); return; }
            if (hit.release) touches.set(id, hit.release);
          } else if (panel === 'outfit' && touch.clientX > platform.width * .55) {
            outfitDrag = { id, x: touch.clientX };
          } else if (!panel && U.state === 'run' && !U.paused) {
            touches.set(id, null);
            platform.dispatchPointer(type, touch);
          }
        } else if (outfitDrag?.id === id) {
          if (type === 'pointermove') {
            outfitYaw = (outfitYaw + (touch.clientX - outfitDrag.x) * .014) % TAU;
            outfitDrag.x = touch.clientX;
          } else outfitDrag = null;
        } else if (touches.has(id)) {
          const release = touches.get(id);
          if (!release) platform.dispatchPointer(type, touch);
          if (type === 'pointerup' || type === 'pointercancel') {
            if (release) release();
            touches.delete(id);
          }
        }
      }
    };
    wx.onTouchStart(event => handle(event, 'pointerdown'));
    wx.onTouchMove(event => handle(event, 'pointermove'));
    wx.onTouchEnd(event => handle(event, 'pointerup'));
    wx.onTouchCancel(event => handle(event, 'pointercancel'));
    platform.visibilityChanged = hidden => { if (hidden) pause(true); };
    addEventListener('resize', () => {
      hud.refresh();
      requestAnimationFrame(() => {
        if (App.paused && App.ready && !App.swapping) {
          Render.render();
          draw();
        } else if (failure) draw();
      });
    });
  };

  U.stage = (fraction, name) => {
    const changed = (name && name !== loading) || Math.floor(fraction * 100) !== Math.floor(progress * 100);
    progress = fraction;
    if (name) loading = name;
    if (changed) hud.showBoot(progress, loading, layout().left + platform.width * .04, App.gfx?.resetState);
  };
  U.ready = () => {
    hud.stopBoot();
    U.state = 'title';
    Variants.set('rline', 'off');
    console.info('[ski] 大厅已就绪');
    hud.refresh();
  };
  U.go = async (mode = 'beginner') => {
    if (!['title', 'dead', 'finish'].includes(U.state) || !App.ready) return;
    await beginTransition('starting', courseNames[mode]);
    if (App.later) await App.later;
    const expedition = mode === 'expert' || mode === 'chase';
    const seed = expedition ? Expedition.seed : Course.mountains[0].seed;
    ChaseRun.select(mode === 'chase');
    Game.mode = 'title';
    Game.setView(mode === 'chase' ? 'chase' : returnView, true);
    App.newMountain(seed, false, expedition ? Expedition.nextSeed() : undefined);
    Render.cutMotion();
    transition.frame = Render.frame;
  };
  U.frame = () => {
    if (transition && transition.frame !== null) {
      const now = performance.now();
      const terrain = Terrain.rebuildProgress();
      if (terrain < 1) {
        transition.fraction = .08 + .86 * terrain;
        transition.stage = transition.returning ? '重建大厅雪景' : '生成雪道地形';
      } else if (Render.frame <= transition.frame) {
        transition.fraction = .94;
        transition.stage = '渲染场景';
      } else {
        if (transition.revealAt === null) {
          transition.revealAt = now;
          transition.fraction = 1;
          transition.stage = '场景就绪';
          hud.refresh();
        }
        transition.opacity = 1 - smooth(0, revealDuration, now - transition.revealAt);
        if (!App.swapping && transition.opacity === 0) {
          const returning = transition.returning;
          transition = null;
          U.state = returning ? 'title' : 'run';
          if (!returning) Game.start();
          hud.refresh();
        }
      }
    }
    const death = AdventureRun.state.death;
    if (U.state === 'run' && death) {
      U.state = 'dying';
      panel = '';
      clearInput();
      if (!death.capture && Game.fpIn) Game.setView('chase', true);
      hud.refresh();
    }
    if (U.state === 'dying' && death.time >= death.duration) {
      Game.mode = 'dead';
      U.state = 'dead';
      resultAt = performance.now();
      hud.refresh();
    }
    if (U.state === 'run' && Rings.line.st === 'done' && Rings.line.q?.('card').classList.contains('on')) {
      U.state = 'finish';
      clearInput();
      hud.refresh();
    }
    const settled = U.state === 'dead' && performance.now() - resultAt >= 260;
    if (settled) hud.refresh();
    draw();
    if (settled) {
      App.paused = true;
      Sound.refresh();
    }
  };
  U.fail = error => {
    if (failure) return;
    hud.stopBoot();
    const stage = U.state === 'load' ? loading : U.state === 'starting' ? '进入赛道'
      : U.state === 'returning' ? '返回大厅' : '绘制游戏画面';
    transition = null;
    App.ready = false;
    failure = '运行出错 · ' + stage;
    failureDetail = String(error?.message || error).split('\n', 1)[0].slice(0, 64);
    U.state = 'load';
    console.error('[ski]', error);
    platform.showError(stage, error);
    redraw();
  };
  U.lost = () => U.fail(new Error('WebGL2 上下文已丢失，请重新编译或进入游戏'));
  U.outfitPreview = () => panel === 'outfit' ? {
    x: .76, y: .52, w: platform.width * .42, h: platform.height,
    yaw: outfitYaw, skiAngle: outfitSkis
  } : null;
  U.challengeHud = () => {
    function label() {
      const classes = new Set(), children = new Map();
      return {
        textContent: '', innerHTML: '', style: {},
        classList: {
          add: (...names) => names.forEach(name => classes.add(name)),
          remove: (...names) => names.forEach(name => classes.delete(name)),
          contains: name => classes.has(name),
          toggle(name, on) {
            if (on) classes.add(name);
            else classes.delete(name);
          }
        },
        querySelector(name) {
          if (!children.has(name)) children.set(name, label());
          return children.get(name);
        }
      };
    }
    raceHud = label();
    return raceHud;
  };
  return U;
})();
const AdventureUI = { preview: UI.outfitPreview };
