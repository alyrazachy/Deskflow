/* global io */
(() => {
  const $ = (id) => document.getElementById(id);
  const state = { token: null, socket: null, user: null, openTickets: new Set() };

  function log(name, data, cls = '') {
    const el = document.createElement('div');
    el.className = `ev ${cls}`;
    const time = new Date().toLocaleTimeString();
    el.innerHTML = `<span class="t">${time}</span> <span class="n"></span> <span class="d"></span>`;
    el.querySelector('.n').textContent = name;
    el.querySelector('.d').textContent = data === undefined ? '' : JSON.stringify(data, null, 0);
    $('log').prepend(el);
  }

  function setStatus(on, text) {
    $('status').className = on ? 'on' : 'off';
    $('status').textContent = text;
  }

  async function api(method, path, body) {
    const res = await fetch(`/api/v1${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(state.token && { Authorization: `Bearer ${state.token}` }) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    log(`HTTP ${method} ${path} -> ${res.status}`, json, res.ok ? 'sys' : 'err');
    return { status: res.status, body: json };
  }

  function renderAgents(agents = []) {
    $('agents').innerHTML = agents.length ? '' : '<li class="muted">nobody online</li>';
    for (const a of agents) {
      const li = document.createElement('li');
      li.textContent = `🟢 ${a.name} (${a.role})`;
      $('agents').appendChild(li);
    }
  }

  function renderSnapshot(s) {
    $('tickets').innerHTML = '';
    for (const t of s.tickets) {
      const li = document.createElement('li');
      li.textContent = `#${t.ticketNumber} [${t.status}/${t.priority}] ${t.title} - ${t.id}`;
      li.style.cursor = 'pointer';
      li.title = 'click to use this id';
      li.onclick = () => ($('ticketId').value = t.id);
      $('tickets').appendChild(li);
    }
    renderAgents(s.onlineAgents);
  }

  /** Runs on EVERY (re)connect: rejoin rooms and get a fresh snapshot through the ack. */
  function syncState() {
    state.socket.emit('sync:state', { ticketIds: [...state.openTickets] }, (ack) => {
      log('ack sync:state', { ok: ack.ok, joinedTickets: ack.snapshot?.joinedTickets, rooms: ack.snapshot?.rooms, tickets: ack.snapshot?.tickets?.length, stats: ack.snapshot?.stats?.byStatus }, ack.ok ? 'sys' : 'err');
      if (ack.ok) renderSnapshot(ack.snapshot);
    });
  }

  function connect() {
    if (state.socket) state.socket.close();
    const socket = io({ auth: { token: state.token }, transports: ['websocket'], reconnectionDelay: 500, reconnectionDelayMax: 3000 });
    state.socket = socket;

    socket.on('connect', () => {
      setStatus(true, `connected ${socket.id}`);
      log('connect', { socketId: socket.id, recovered: socket.recovered }, 'sys');
      syncState();
    });
    socket.on('disconnect', (reason) => {
      setStatus(false, `disconnected (${reason}) - reconnecting...`);
      log('disconnect', { reason }, 'err');
    });
    socket.on('connect_error', (err) => {
      setStatus(false, `connect_error: ${err.message}`);
      log('connect_error', { message: err.message, data: err.data }, 'err');
    });
    socket.io.on('reconnect_attempt', (n) => log('reconnect_attempt', { attempt: n }));

    for (const ev of ['ticket:created', 'ticket:updated', 'ticket:deleted', 'comment:added']) {
      socket.on(ev, (data) => log(ev, data));
    }
    socket.on('presence:agents', (data) => {
      log('presence:agents', data);
      renderAgents(data.agents);
    });
    let typingTimer;
    socket.on('ticket:typing', (d) => {
      $('typing').textContent = d.isTyping ? `${d.user.name} is typing in ${d.ticketId}...` : '';
      clearTimeout(typingTimer);
      typingTimer = setTimeout(() => ($('typing').textContent = ''), 3000);
    });
  }

  $('preset').onchange = (e) => ($('email').value = e.target.value);

  $('loginBtn').onclick = async () => {
    const res = await api('POST', '/auth/login', { email: $('email').value, password: $('password').value });
    if (res.status !== 200) return;
    state.token = res.body.accessToken;
    state.user = res.body.user;
    state.openTickets.clear();
    $('who').textContent = `${res.body.user.name} · ${res.body.user.role} · ${res.body.tenant.name}`;
    connect();
  };

  $('disconnectBtn').onclick = () => state.socket?.close();

  $('joinBtn').onclick = () => {
    const ticketId = $('ticketId').value.trim();
    state.socket?.emit('ticket:join', { ticketId }, (ack) => {
      log('ack ticket:join', ack.ok ? { ticket: `#${ack.ticket.ticketNumber} ${ack.ticket.title}`, comments: ack.comments.length } : ack.error, ack.ok ? 'sys' : 'err');
      if (ack.ok) state.openTickets.add(ticketId);
    });
  };

  $('leaveBtn').onclick = () => {
    const ticketId = $('ticketId').value.trim();
    state.openTickets.delete(ticketId);
    state.socket?.emit('ticket:leave', { ticketId }, (ack) => log('ack ticket:leave', ack, 'sys'));
  };

  $('typingBtn').onclick = () => {
    state.socket?.emit('ticket:typing', { ticketId: $('ticketId').value.trim(), isTyping: true }, (ack) =>
      log('ack ticket:typing', ack, ack.ok ? 'sys' : 'err')
    );
  };

  $('createBtn').onclick = () =>
    api('POST', '/tickets', { title: $('newTitle').value, description: 'Created from the socket test page', priority: 'high' });

  $('statusBtn').onclick = () => api('PATCH', `/tickets/${$('ticketId').value.trim()}/status`, { status: $('newStatus').value });
})();
