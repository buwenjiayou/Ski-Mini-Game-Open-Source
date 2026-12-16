// Private ski rooms use the same-origin WebSocket for the lobby and skier poses.
const Multiplayer = (() => {
  /*web{*/
  const roomCode = /^[A-HJ-NP-Z2-9]{4}$/;
  const sessionKey = 'coldsmoke.multiplayer.room';
  const words = {
    lobby: ['好友联机', 'Ski with friends'],
    room: ['联机房间', 'Multiplayer room'],
    back: ['返回', 'Back'],
    mode: ['赛道', 'Course'],
    beginner: ['入门赛道', 'Beginner'],
    pro: ['专业赛道', 'Pro Course'],
    create: ['创建房间', 'Create room'],
    join: ['加入房间', 'Join room'],
    code: ['房间码', 'Room code'],
    invite: ['邀请链接', 'Invite link'],
    copy: ['复制邀请链接', 'Copy invite link'],
    start: ['确认开滑', 'Start skiing'],
    leave: ['离开房间', 'Leave room'],
    resume: ['返回房间', 'Return to room'],
    players: ['雪友', 'Skiers'],
    player: ['雪友', 'Skier'],
    you: ['你', 'You'],
    host: ['房主', 'Host'],
    readyAction: ['准备', 'Ready'],
    unready: ['取消准备', 'Cancel ready'],
    ready: ['已准备', 'Ready'],
    waiting: ['待准备', 'Getting ready'],
    playing: ['游戏中', 'Skiing'],
    finished: ['已结束', 'Finished'],
    chat: ['房间聊天', 'Room chat'],
    compose: ['输入消息', 'Write a message'],
    send: ['发送', 'Send'],
    noMessages: ['还没有消息', 'No messages yet'],
    go: ['出发', 'GO'],
    connecting: ['正在连接房间…', 'Connecting to the room…'],
    inviteFriend: ['邀请至少一位雪友加入。', 'Invite at least one skier.'],
    waitingHost: ['全员已准备，等待房主确认。', 'Everyone is ready. Waiting for the host.'],
    copied: ['已复制邀请链接。空房保留 5 分钟。', 'Invite copied. Empty rooms stay open for 5 minutes.'],
    selectLink: ['已选中链接，请手动复制。', 'Link selected. Copy it manually.'],
    cancelled: ['有雪友离开，倒计时已取消。', 'A skier left. Countdown cancelled.'],
    badCode: ['请输入有效的四位房间码。', 'Enter a valid four-character room code.'],
    roomMissing: ['房间已过期或房间码有误。', 'The room has expired or the code is incorrect.'],
    roomFull: ['房间已满。', 'This room is full.'],
    roomStarted: ['这趟滑行已经出发。', 'This run has already started.'],
    notHost: ['由房主确认开滑。', 'The host starts the run.'],
    needPlayers: ['至少需要两位雪友。', 'At least two skiers are required.'],
    needReady: ['所有雪友准备后才能开滑。', 'Everyone must be ready to start.'],
    alreadyJoined: ['你已加入一个房间。', 'You are already in a room.'],
    alreadyOpen: ['这个房间已在另一个标签页打开。', 'This room is already open in another tab.'],
    unavailable: ['联机服务暂时无法连接。', 'The multiplayer service is unavailable.'],
    disconnected: ['连接中断。可用原房间码返回。', 'Disconnected. Use the same code to return.'],
    disconnectedRun: ['联机已断开，可以继续单人滑行。', 'Disconnected. You can keep skiing solo.'],
  };
  let el, socket, room, session, request, deadline, timer, noticeTimer, previouslyFocused;
  let active = false, finished = false, startAt = 0, clockOffset = Date.now() - performance.now();
  let bestRoundTrip = Infinity, lastChat = -Infinity;
  let status = '', countdownValue = '', messages = [], rosterSignature = '';
  const word = key => words[key][I18N.en() ? 1 : 0];
  const serverNow = () => performance.now() + clockOffset;
  const canPlay = () => /*native{*/!self.COLD_SMOKE?.nativeWindow && /*}native*/!self.COLD_SMOKE?.noDev &&
    (typeof XHS === 'undefined' || !XHS.on) && !XR.active;

  function savedRoom(store) {
    try {
      const saved = JSON.parse(window[store].getItem(sessionKey));
      if (roomCode.test(saved?.code || '') && typeof saved?.resumeToken === 'string') return saved;
    } catch {}
    return null;
  }

  function remember(message) {
    session = { code: message.code, resumeToken: message.resumeToken };
    for (const store of ['sessionStorage', 'localStorage']) {
      try { window[store].setItem(sessionKey, JSON.stringify(session)); } catch {}
    }
  }

  function forget(saved) {
    if (!saved) return;
    for (const store of ['sessionStorage', 'localStorage']) {
      if (savedRoom(store)?.resumeToken !== saved.resumeToken) continue;
      try { window[store].removeItem(sessionKey); } catch {}
    }
    if (session?.resumeToken === saved.resumeToken) session = null;
  }

  function invite(code) {
    const url = new URL(location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('room', code);
    return url.href;
  }

  function skierName(slot, id) {
    return id === room.self ? word('you') : word('player') + ' ' + (slot + 1);
  }

  function paintRoster() {
    const signature = JSON.stringify([room.self, room.host, room.members, room.startsAt, startAt, I18N.en()]);
    if (signature === rosterSignature) return;
    rosterSignature = signature;
    el.players.replaceChildren(...room.members.map(member => {
      const item = document.createElement('li');
      item.className = 'room-player';
      const avatar = document.createElement('span');
      avatar.className = 'ski-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      for (const part of ['coat', 'helmet']) {
        const colors = Outfit.colors[part];
        avatar.style.setProperty('--ski-' + part, (colors[member.outfit?.[part]] || colors[0]).hex);
      }
      avatar.innerHTML = '<span class="ski-avatar-coat"></span><span class="ski-avatar-helmet"></span><span class="ski-avatar-goggles"></span>';
      const details = document.createElement('span');
      details.className = 'room-player-details';
      const name = document.createElement('strong');
      name.textContent = skierName(member.slot, member.id);
      const state = document.createElement('small');
      state.className = member.playing || member.ready ? 'is-ready' : '';
      const host = member.id === room.host ? word('host') + ' · ' : '';
      const activity = room.startsAt && !startAt ? (member.playing ? 'playing' : 'finished') : (member.ready ? 'ready' : 'waiting');
      state.textContent = host + word(activity);
      details.append(name, state);
      item.append(avatar, details);
      return item;
    }));
  }

  function appendChat(message) {
    el.chatLog.querySelector('.room-chat-empty')?.remove();
    const item = document.createElement('div');
    item.className = 'room-chat-message';
    const author = document.createElement('strong');
    author.textContent = skierName(message.slot, message.id);
    const body = document.createElement('span');
    body.textContent = message.text;
    item.append(author, body);
    el.chatLog.append(item);
    if (el.chatLog.childElementCount > 30) el.chatLog.firstElementChild.remove();
    el.chatLog.scrollTop = el.chatLog.scrollHeight;
  }

  function paintChat() {
    el.chatLog.replaceChildren();
    if (!messages.length) {
      const empty = document.createElement('span');
      empty.className = 'room-chat-empty';
      empty.textContent = word('noMessages');
      el.chatLog.append(empty);
    } else for (const message of messages) appendChat(message);
  }

  function paint() {
    el.setup.hidden = !!room;
    el.room.hidden = !room;
    el.menu.hidden = !active;
    el.title.textContent = word(room ? 'room' : 'lobby');
    const busy = !!request;
    for (const button of el.setup.querySelectorAll('button')) button.disabled = busy;
    el.code.disabled = busy;
    el.mode.disabled = busy;
    const saved = !room && (session || savedRoom('sessionStorage') || savedRoom('localStorage'));
    el.resume.hidden = !saved;
    if (saved) el.resume.textContent = word('resume') + ' · ' + saved.code;
    let detail = status && word(words[status] ? status : 'unavailable');
    if (room) {
      const isHost = room.host === room.self;
      const member = room.members.find(player => player.id === room.self);
      const allReady = room.members.length >= 2 && room.members.every(player => player.ready);
      const busyRun = active || !!room.startsAt;
      el.roomMode.textContent = word(room.mode);
      el.roomCode.textContent = room.code;
      el.count.textContent = room.members.length + ' / ' + room.capacity;
      el.share.hidden = busyRun;
      if (!el.share.hidden) el.invite.value = invite(room.code);
      el.ready.hidden = busyRun;
      el.ready.textContent = word(member?.ready ? 'unready' : 'readyAction');
      el.ready.setAttribute('aria-pressed', String(!!member?.ready));
      el.start.hidden = !isHost || busyRun;
      el.start.disabled = busy || !allReady;
      if (!detail && !busyRun) {
        if (room.members.length < 2) detail = word('inviteFriend');
        else if (!allReady) detail = word('needReady');
        else if (!isHost) detail = word('waitingHost');
      }
      paintRoster();
    }
    el.status.hidden = !detail;
    if (el.status.textContent !== (detail || '')) el.status.textContent = detail || '';
  }

  function relang() {
    el.entry.textContent = word('lobby');
    el.menu.textContent = word('room');
    el.panel.querySelectorAll('[data-room-text]').forEach(node => { node.textContent = word(node.dataset.roomText); });
    el.panel.querySelectorAll('[data-room-label]').forEach(node => {
      node.setAttribute('aria-label', word(node.dataset.roomLabel));
    });
    el.chatInput.placeholder = word('compose');
    if (room) paintChat();
    if (countdownValue === 'go') el.countdownText.textContent = word('go');
    paint();
  }

  function setOpen(open, restoreFocus = true) {
    if (open === !el.panel.hidden) return;
    el.panel.hidden = !open;
    UI.layer('multiplayer', open, closePanel);
    if (open) {
      previouslyFocused = document.activeElement;
      (room ? el.back : el.resume.hidden ? el.mode : el.resume).focus({ preventScroll: true });
    } else if (restoreFocus && previouslyFocused?.isConnected) {
      previouslyFocused.focus({ preventScroll: true });
    }
  }

  function closePanel() {
    setOpen(false);
    if (!active && (room || request)) {
      clearConnection();
      status = '';
      paint();
    }
  }

  function reopen() {
    if (!el || UI.state !== 'title') return;
    active = finished = false;
    stopCountdown();
    MultiplayerRun.reset(false);
    paint();
    setOpen(true);
  }

  function endRequest() {
    clearTimeout(deadline);
    request = null;
  }

  function stopCountdown() {
    clearTimeout(timer);
    startAt = 0;
    countdownValue = '';
    el.countdown.hidden = true;
    el.panel.classList.remove('is-counting');
  }

  function clearConnection() {
    const connection = socket;
    socket = null;
    if (connection) connection.close();
    endRequest();
    stopCountdown();
    if (room) MultiplayerRun.reset(!active);
    room = null;
    active = finished = false;
    clockOffset = Date.now() - performance.now();
    bestRoundTrip = Infinity;
    messages = [];
    rosterSignature = '';
    el.invite.hidden = true;
    el.chatInput.value = '';
  }

  function leave() {
    if (!el) return;
    if (room) forget(session);
    clearConnection();
    status = '';
    setOpen(false);
    paint();
  }

  function disconnected() {
    const wasActive = active, wasInRoom = !!room;
    clearConnection();
    if (wasActive) {
      setOpen(false);
      el.notice.textContent = word('disconnectedRun');
      el.notice.hidden = false;
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => { el.notice.hidden = true; }, 5000);
    }
    status = wasInRoom ? 'disconnected' : 'unavailable';
    paint();
  }

  function send(message) {
    if (socket?.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(message));
    return true;
  }

  function showCountdown(value) {
    if (countdownValue === value) return;
    countdownValue = value;
    el.countdown.hidden = false;
    el.countdownText.textContent = value === 'go' ? word('go') : value;
    el.countdown.classList.toggle('is-go', value === 'go');
    el.countdownText.classList.remove('is-ticking');
    void el.countdownText.offsetWidth;
    el.countdownText.classList.add('is-ticking');
  }

  function countdown() {
    const remaining = startAt - serverNow();
    if (remaining > 0) {
      showCountdown(Math.min(3, Math.ceil(remaining / 1000)));
      timer = setTimeout(countdown, Math.min(remaining, 80));
      return;
    }
    const member = room.members.find(player => player.id === room.self);
    active = true;
    startAt = 0;
    el.panel.classList.remove('is-counting');
    setOpen(false, false);
    showCountdown('go');
    timer = setTimeout(() => { el.countdown.hidden = true; }, 740);
    paint();
    MultiplayerRun.start(room.mode, room.seed, member.slot);
  }

  function beginCountdown(at) {
    if (active || startAt || !room) return;
    const member = room.members.find(player => player.id === room.self);
    if (!member) return;
    endRequest();
    status = '';
    startAt = at;
    setOpen(true);
    el.panel.classList.add('is-counting');
    showCountdown(clamp(Math.ceil((startAt - serverNow()) / 1000), 1, 3));
    MultiplayerRun.prepare(room.mode, room.seed, member.slot);
    paint();
    countdown();
  }

  function receive(event) {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (!message || typeof message !== 'object') return;
    switch (message.type) {
      case 'pong': {
        const now = performance.now();
        const roundTrip = now - message.at;
        if (roundTrip >= 0 && roundTrip < bestRoundTrip) {
          bestRoundTrip = roundTrip;
          clockOffset = message.now - (message.at + now) / 2;
        }
        break;
      }
      case 'room': {
        const first = !room;
        room = message;
        if (first) {
          endRequest();
          status = '';
          remember(room);
          messages = message.history || [];
          paintChat();
          send({ type: 'ping', at: performance.now() });
        }
        if (status === 'needReady' && room.members.every(player => player.ready)) status = '';
        MultiplayerRun.roster(room.members, room.self);
        paint();
        if (first && !el.panel.hidden) el.back.focus({ preventScroll: true });
        if (room.startsAt && room.members.some(member => member.id === room.self && member.playing)) beginCountdown(room.startsAt);
        break;
      }
      case 'start':
        room.startsAt = message.at;
        for (const member of room.members) member.playing = true;
        MultiplayerRun.roster(room.members, room.self);
        beginCountdown(message.at);
        break;
      case 'cancel':
        stopCountdown();
        MultiplayerRun.reset(!active);
        if (active && UI.state === 'run') {
          active = false;
          UI.toTop(false, true);
        }
        status = 'cancelled';
        paint();
        break;
      case 'pose':
        if (startAt || active) MultiplayerRun.pose(message);
        break;
      case 'chat':
        if (room) {
          messages.push(message);
          if (messages.length > 30) messages.shift();
          appendChat(message);
        }
        break;
      case 'error': {
        const pending = request;
        if (room) endRequest();
        else clearConnection();
        if (pending?.resumeToken && message.code === 'roomMissing') forget(pending);
        status = message.code;
        paint();
        break;
      }
    }
  }

  function submit(message) {
    if (request || !canPlay()) return;
    Sound.unlock();
    if (UI.hh && message.type !== 'start') Input.requestTilt().catch(() => {});
    request = message;
    status = room ? '' : 'connecting';
    deadline = setTimeout(disconnected, 8000);
    paint();
    if (send(message)) return;
    const url = new URL('/multiplayer', location.href);
    if (message.type === 'create') url.searchParams.set('create', message.mode);
    if (message.type === 'join') url.searchParams.set('join', message.code);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    let connection;
    try { connection = new WebSocket(url); } catch { disconnected(); return; }
    socket = connection;
    connection.addEventListener('open', () => {
      if (socket !== connection) return;
      send({ type: 'ping', at: performance.now() });
      send(message);
    });
    connection.addEventListener('message', event => { if (socket === connection) receive(event); });
    connection.addEventListener('close', () => { if (socket === connection) disconnected(); });
  }

  async function copy() {
    el.invite.value = invite(room.code);
    try {
      await navigator.clipboard.writeText(el.invite.value);
      status = 'copied';
    } catch {
      el.invite.hidden = false;
      el.invite.focus();
      el.invite.select();
      status = 'selectLink';
      try { if (document.execCommand('copy')) status = 'copied'; } catch {}
      if (status === 'copied') el.invite.hidden = true;
    }
    paint();
  }

  function chat() {
    const text = el.chatInput.value.trim();
    const now = performance.now();
    if (!room || !text || now - lastChat < 550 || !send({ type: 'chat', text })) return;
    lastChat = now;
    el.chatInput.value = '';
    el.chatInput.focus({ preventScroll: true });
  }

  function keyboard(event) {
    if (el.panel.hidden) return;
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) closePanel();
      return;
    }
    if (startAt && !active) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (event.key === 'Enter' && !event.isComposing && (event.target === el.code || event.target === el.chatInput)) {
      event.preventDefault();
      if (!event.repeat) {
        if (event.target === el.code) join();
        else chat();
      }
    }
    if (event.key === 'Tab') {
      const items = Array.from(el.panel.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled)'))
        .filter(node => !node.closest('[hidden]'));
      const focused = items.indexOf(document.activeElement);
      if (focused < 0 || (event.shiftKey ? focused === 0 : focused === items.length - 1)) {
        event.preventDefault();
        items[event.shiftKey ? items.length - 1 : 0].focus();
      }
    }
    event.stopImmediatePropagation();
  }

  function join() {
    const code = el.code.value.trim().toUpperCase();
    if (!roomCode.test(code)) {
      status = 'badCode';
      paint();
      return;
    }
    submit({ type: 'join', code, outfit: Outfit.choices });
  }

  function resume() {
    const saved = session || savedRoom('sessionStorage') || savedRoom('localStorage');
    if (!saved) return;
    submit({ type: 'join', ...saved, takeover: true, outfit: Outfit.choices });
  }

  function init() {
    if (!canPlay() || !/^https?:$/.test(location.protocol) || typeof WebSocket === 'undefined') return;
    const get = name => document.getElementById('multiplayer-' + name);
    el = { panel: get('panel'), setup: get('setup'), room: get('room'), title: get('title'), back: get('back'),
      mode: get('mode'), code: get('code'), resume: get('resume'), invite: get('invite'), share: get('share'),
      count: get('count'), players: get('players'), roomCode: get('room-code'), roomMode: get('room-mode'),
      ready: get('ready'), start: get('start'), status: get('status'), notice: get('notice'),
      chatLog: get('chat-log'), chatInput: get('chat-input'), countdown: get('countdown'), countdownText: get('countdown-value'),
      entry: document.getElementById('go-multiplayer'), menu: document.getElementById('m-multiplayer') };
    if (!el.panel) { el = null; return; }
    el.entry.addEventListener('click', event => {
      event.stopPropagation();
      if (UI.state === 'title' && !UI.layerTop() && canPlay()) { paint(); setOpen(true); }
    });
    el.menu.addEventListener('click', event => { event.stopPropagation(); if (active) setOpen(true); });
    el.panel.addEventListener('click', event => {
      event.stopPropagation();
      if (event.target === el.panel && !startAt) closePanel();
    });
    el.panel.addEventListener('touchmove', event => event.stopPropagation(), { passive: true });
    el.back.addEventListener('click', closePanel);
    get('leave').addEventListener('click', () => {
      const returnToTitle = active;
      leave();
      if (returnToTitle) UI.toTop();
    });
    get('create').addEventListener('click', () => submit({ type: 'create', mode: el.mode.value, outfit: Outfit.choices }));
    get('join').addEventListener('click', join);
    el.resume.addEventListener('click', resume);
    get('copy').addEventListener('click', copy);
    get('send').addEventListener('click', chat);
    el.ready.addEventListener('click', () => {
      const you = room.members.find(member => member.id === room.self);
      Sound.unlock();
      if (UI.hh && !Input.tiltLive()) Input.requestTilt().catch(() => {});
      status = '';
      send({ type: 'ready', ready: !you.ready });
    });
    el.start.addEventListener('click', () => submit({ type: 'start' }));
    addEventListener('keydown', keyboard, true);
    Outfit.onChange(outfit => { if (room) send({ type: 'outfit', outfit }); });
    I18N.on(relang);
    relang();
  }

  function ready() {
    if (!el) return;
    el.entry.hidden = false;
    const url = new URL(location.href);
    const saved = savedRoom('sessionStorage');
    const code = url.searchParams.get('room')?.trim().toUpperCase();
    if (code == null && !saved) return;
    if (code != null) {
      el.code.value = code.slice(0, el.code.maxLength);
      if (!roomCode.test(code)) status = 'badCode';
    }
    paint();
    setOpen(true);
    if (saved && (!code || saved.code === code)) submit({ type: 'join', ...saved, outfit: Outfit.choices });
    else el.code.focus({ preventScroll: true });
  }

  function sendPose(pose) {
    if (active && !finished && socket?.bufferedAmount < 2048) send({ type: 'pose', ...pose });
  }

  function finishRun() {
    if (active && !finished) finished = send({ type: 'finish' });
  }

  return { init, ready, leave, reopen, sendPose, finishRun, running: () => active, pending: () => !!room && !active };
  /*}web*/
  return { init() {}, ready() {}, leave() {}, reopen() {}, sendPose() {}, finishRun() {}, running: () => false, pending: () => false };
})();
