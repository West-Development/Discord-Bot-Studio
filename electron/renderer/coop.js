(function () {
  let peer = null;
  let conns = [];
  let isHost = false;
  let roomCode = '';
  let peerLoading = false;
  let peerCbs = [];
  let guestMode = false;

  function sendHost(msg) {
    const payload = JSON.stringify(msg);
    conns.forEach((c) => { try { if (c.open) c.send(payload); } catch (_) {} });
  }

  function ipc() {
    return window.ipcRenderer || require('electron').ipcRenderer;
  }
  function setStatus(color) {
    const dot = document.getElementById('coop-status-dot');
    if (dot) dot.style.background = color;
  }
  function loadPeer(cb) {
    if (window.Peer) return cb();
    if (peerLoading) { peerCbs.push(cb); return; }
    peerLoading = true;
    peerCbs = [cb];
    const s = document.createElement('script');
    s.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
    s.onload = () => { (peerCbs || []).forEach((f) => { try { f(); } catch (_) {} }); };
    s.onerror = () => { setStatus('#a82424'); alert('Failed to load PeerJS. Check your internet connection.'); };
    document.head.appendChild(s);
  }

  const PEER_CONFIG = {
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    }
  };

  let cachedName = '';
  async function refreshName() {
    try {
      const s = await ipc().invoke('app:get-settings');
      cachedName = (s && s.displayName ? String(s.displayName).trim() : '') || '';
    } catch (_) { cachedName = ''; }
    if (window.appSettings) window.appSettings.displayName = cachedName;
    updateCollaborators();
    return cachedName;
  }
  function displayName() {
    if (cachedName) return cachedName;
    if (window.appSettings && window.appSettings.displayName) return window.appSettings.displayName;
    return isHost ? 'Host' : 'Guest';
  }
  window.updateCoopStatus = () => { refreshName(); };

  function currentEditing() {
    const s = window.appState || {};
    if (s.selectedCommand != null && s.selectedCommand >= 0 && s.commands && s.commands[s.selectedCommand]) {
      return 'command: ' + (s.commands[s.selectedCommand].name || '');
    }
    if (s.selectedEvent != null && s.selectedEvent >= 0 && s.events && s.events[s.selectedEvent]) {
      return 'event: ' + (s.events[s.selectedEvent].name || '');
    }
    return '';
  }

  function broadcastState() {
    if (!conns.length) return;
    const state = {
      type: 'coop:sync-state',
      name: displayName(),
      editing: currentEditing(),
      commands: (window.appState && window.appState.commands) || [],
      events: (window.appState && window.appState.events) || []
    };
    const payload = JSON.stringify(state);
    conns.forEach((c) => { try { if (c.open) c.send(payload); } catch (_) {} });
  }
  window.coopSync = broadcastState;

  // Track connected collaborators: peerId -> { name, editing }
  let collaborators = {};
  function updateCollaborators(extra) {
    const el = document.getElementById('coop-collaborators');
    if (!el) return;
    const ids = Object.keys(collaborators);
    if (!ids.length) {
      el.textContent = conns.some((c) => c.open) ? 'Connecting…' : 'No collaborators connected';
      return;
    }
    el.innerHTML = ids.map((id) => {
      const c = collaborators[id] || {};
      const name = c.name || 'Guest';
      const editing = c.editing ? `<span class="coop-collab-editing">${escapeHtml(c.editing)}</span>` : '';
      return `<div class="coop-collab-row"><span class="coop-collab-dot"></span><span>${escapeHtml(name)}</span>${editing}</div>`;
    }).join('') + (extra ? `<div class="coop-collab-editing" style="margin-top:6px;">${escapeHtml(extra)}</div>` : '');
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function wire(conn) {
    const peerId = conn.peer;
    collaborators[peerId] = collaborators[peerId] || { name: 'Guest', editing: '' };
    conn.on('open', () => {
      setStatus('#237a3b');
      updateCollaborators();
      try { conn.send(JSON.stringify({ type: 'coop:sync-state', name: displayName(), editing: currentEditing(), commands: (window.appState && window.appState.commands) || [], events: (window.appState && window.appState.events) || [] })); } catch (_) {}
      if (isHost) { buildSessionInfo().then((info) => { try { conn.send(JSON.stringify(info)); } catch (_) {} }); }
    });
    conn.on('data', (raw) => {
      let msg = raw;
      if (typeof raw === 'string') { try { msg = JSON.parse(raw); } catch (_) { return; } }
      if (!msg || !msg.type) return;
      const entry = collaborators[peerId] || (collaborators[peerId] = { name: 'Guest', editing: '' });
      if (msg.type === 'coop:session-info') {
        if (!isHost) applySessionInfo(msg);
      } else if (msg.type === 'coop:action') {
        if (isHost) applyGuestAction(msg);
      } else if (msg.type === 'coop:host-ended') {
        if (!isHost) endGuestSession();
      } else if (msg.type === 'coop:sync-state') {
        if (msg.name) entry.name = msg.name;
        entry.editing = msg.editing || '';
        if (window.appState) {
          window.appState.commands = Array.isArray(msg.commands) ? msg.commands : [];
          window.appState.events = Array.isArray(msg.events) ? msg.events : [];
        }
        updateCollaborators();
        if (window.renderCommandList) window.renderCommandList();
        if (window.loadCommands) window.loadCommands();
        if (window.loadEvents) window.loadEvents();
      } else if (msg.type === 'coop:presence') {
        if (msg.name) entry.name = msg.name;
        if (msg.editing !== undefined) entry.editing = msg.editing || '';
        updateCollaborators(msg.text);
      } else if (msg.type === 'coop:log') {
        updateCollaborators('live log: ' + String(msg.line || '').slice(0, 60));
      }
    });
    conn.on('close', () => {
      conns = conns.filter((c) => c !== conn);
      delete collaborators[peerId];
      if (!isHost && guestMode) { endGuestSession(); return; }
      setStatus(conns.length ? '#237a3b' : '#71717a');
      updateCollaborators();
    });
    conn.on('error', () => {});
  }

  function setShareActive(active) {
    const btn = document.getElementById('share-code-btn');
    if (!btn) return;
    if (active) {
      btn.style.borderColor = '#237a3b';
      btn.style.boxShadow = '0 0 0 1px #237a3b inset';
    } else {
      btn.style.borderColor = '#474747';
      btn.style.boxShadow = 'none';
    }
  }

  function hostSession() {
    setStatus('#d97706');
    loadPeer(() => {
      const code = 'DBS-' + Math.floor(1000 + Math.random() * 9000);
      try {
        peer = new window.Peer(code, PEER_CONFIG);
        isHost = true;
        roomCode = code;
        peer.on('open', () => {
          setStatus('#237a3b');
          setShareActive(true);
          const disp = document.getElementById('coop-room-display');
          if (disp) disp.style.display = 'flex';
          const codeEl = document.getElementById('coop-room-code');
          if (codeEl) codeEl.textContent = code;
        });
        peer.on('connection', (conn) => { conns.push(conn); wire(conn); });
        peer.on('error', () => setStatus('#a82424'));
      } catch (e) { setStatus('#a82424'); alert('Host failed: ' + e.message); }
    });
  }

  function joinSession() {
    const input = document.getElementById('coop-join-input');
    const code = (input?.value || '').trim().toUpperCase();
    if (!code) return alert('Enter a room code (DBS-XXXX).');
    setStatus('#d97706');
    loadPeer(() => {
      try {
        peer = new window.Peer(PEER_CONFIG);
        isHost = false;
        roomCode = code;
        peer.on('open', () => {
          setShareActive(true);
          const conn = peer.connect(code, { reliable: true });
          conns.push(conn);
          wire(conn);
        });
        peer.on('disconnected', () => { if (!isHost && guestMode) endGuestSession(); });
        peer.on('error', () => setStatus('#a82424'));
      } catch (e) { setStatus('#a82424'); alert('Join failed: ' + e.message); }
    });
  }

  function stopSession() {
    if (isHost) sendHost({ type: 'coop:host-ended' });
    conns.forEach((c) => { try { c.close(); } catch (_) {} });
    conns = [];
    collaborators = {};
    if (peer) { try { peer.destroy(); } catch (_) {} peer = null; }
    isHost = false;
    roomCode = '';
    const disp = document.getElementById('coop-room-display');
    if (disp) disp.style.display = 'none';
    const codeEl = document.getElementById('coop-room-code');
    if (codeEl) codeEl.textContent = '—';
    setStatus('#71717a');
    setShareActive(false);
    updateCollaborators();
  }

  function openModal() {
    const m = document.getElementById('coop-modal');
    if (m) m.style.display = 'flex';
  }
  function closeModal() {
    const m = document.getElementById('coop-modal');
    if (m) m.style.display = 'none';
  }

  // ===== Generated code viewer + updater UI (wired here to keep editors untouched) =====
  function showCode(code) {
    const el = document.getElementById('code-viewer-content');
    if (el) el.textContent = code;
    const m = document.getElementById('code-viewer-modal');
    if (m) m.style.display = 'flex';
  }

  // ===== Co-Op guest mode: virtual project card + live workspace =====
  async function buildSessionInfo() {
    const botId = (window.appState && window.appState.currentBot) || '';
    const bots = (window.appState && window.appState.botsData) || {};
    const meta = bots[botId] || {};
    let icon = '';
    try { const r = await ipc().invoke('get-bot-icon', botId); if (r && r.success && r.icon) icon = r.icon; } catch (_) {}
    let cfg = {};
    try { cfg = (await ipc().invoke('get-bot-config', botId)) || {}; } catch (_) {}
    const db = cfg.database || {};
    const sanitizedConfig = {
      clientId: cfg.clientId || '',
      guildId: cfg.guildId || '',
      botName: cfg.botName || meta.name || '',
      botDescription: cfg.botDescription || meta.description || '',
      syncDiscordProfile: !!cfg.syncDiscordProfile,
      database: { type: db.type || 'json', host: db.host || '', port: db.port || '', name: db.name || '', user: db.user || '' }
    };
    return {
      type: 'coop:session-info',
      botId,
      botName: meta.name || botId,
      botDescription: meta.description || '',
      botIconDataUrl: icon,
      commands: (window.appState && window.appState.commands) || [],
      events: (window.appState && window.appState.events) || [],
      databaseTables: [],
      sanitizedConfig,
      hostName: displayName()
    };
  }

  function applySessionInfo(msg) {
    window.coopSession = {
      isGuest: true,
      hostName: msg.hostName || 'Host',
      botId: 'coop:' + (msg.botId || 'session'),
      botName: msg.botName || 'Co-Op Bot',
      botDescription: msg.botDescription || '',
      botIconDataUrl: msg.botIconDataUrl || '',
      commands: Array.isArray(msg.commands) ? msg.commands : [],
      events: Array.isArray(msg.events) ? msg.events : [],
      databaseTables: Array.isArray(msg.databaseTables) ? msg.databaseTables : [],
      sanitizedConfig: msg.sanitizedConfig || {}
    };
    if (window.appState) {
      window.appState.commands = window.coopSession.commands;
      window.appState.events = window.coopSession.events;
      window.appState.selectedCommand = -1;
      window.appState.selectedEvent = -1;
    }
    if (typeof window.renderHomeBotGrid === 'function') window.renderHomeBotGrid();
    if (guestMode) enterGuestWorkspace();
  }

  function applyGuestAction(msg) {
    const botId = (window.appState && window.appState.currentBot) || '';
    (async () => {
      try {
        if (msg.action === 'save-commands') await ipc().invoke('save-commands', { folderName: botId, commands: msg.commands });
        else if (msg.action === 'save-events') await ipc().invoke('save-events', { folderName: botId, events: msg.events });
        else if (msg.action === 'save-bot-config') await ipc().invoke('save-bot-config', { folderName: botId, config: msg.config });
      } catch (_) {}
      broadcastState();
    })();
  }

  function buildCoopCardHtml() {
    const s = window.coopSession || {};
    const icon = s.botIconDataUrl
      ? `<img class="launcher-card-avatar" src="${s.botIconDataUrl}" alt="" />`
      : `<div class="launcher-card-avatar-fallback">🤖</div>`;
    return `
      <div class="launcher-card launcher-card-coop" data-coop="1">
        <div class="launcher-card-top">
          ${icon}
          <div class="launcher-card-head">
            <div class="launcher-card-name">${escapeHtml(s.botName || 'Co-Op Bot')}</div>
            <span class="coop-live-pill">● LIVE CO-OP</span>
            <div class="launcher-card-path">Hosted by ${escapeHtml(s.hostName || 'Host')}</div>
          </div>
        </div>
        <div class="launcher-card-desc">${escapeHtml(s.botDescription || 'Live shared workspace — edits sync to the host in real time.')}</div>
        <div class="launcher-card-footer">
          <div class="launcher-card-tags"><span class="launcher-tag">Co-Op Guest</span></div>
          <span class="launcher-card-open">Open Live Workspace →</span>
        </div>
      </div>`;
  }

  function patchInvokeForGuest() {
    const ip = ipc();
    if (ip.__coopPatched) return;
    const orig = ip.invoke.bind(ip);
    ip.invoke = function (channel, ...args) {
      if (guestMode && window.coopSession && window.coopSession.isGuest) {
        if (channel === 'save-commands') { sendHost({ type: 'coop:action', action: 'save-commands', commands: args[0] && args[0].commands }); return Promise.resolve({ success: true }); }
        if (channel === 'save-events') { sendHost({ type: 'coop:action', action: 'save-events', events: args[0] && args[0].events }); return Promise.resolve({ success: true }); }
        if (channel === 'save-bot-config') { sendHost({ type: 'coop:action', action: 'save-bot-config', config: args[0] && args[0].config }); return Promise.resolve({ success: true }); }
      }
      return orig(channel, ...args);
    };
    ip.__coopPatched = true;
  }

  function enterGuestWorkspace() {
    guestMode = true;
    patchInvokeForGuest();
    const home = document.getElementById('studio-home-screen');
    if (home) home.style.display = 'none';
    if (window.appState && window.coopSession) {
      window.appState.currentBot = window.coopSession.botId;
      window.appState.commands = window.coopSession.commands;
      window.appState.events = window.coopSession.events;
    }
    document.querySelector('.nav-item[data-tab="console"]')?.click();
    if (window.renderCommandList) window.renderCommandList();
    if (window.renderEventList) window.renderEventList();
    if (window.refreshStudioHeading) window.refreshStudioHeading('console');
  }

  function endGuestSession() {
    guestMode = false;
    window.coopSession = null;
    conns = [];
    collaborators = {};
    if (peer) { try { peer.destroy(); } catch (_) {} peer = null; }
    isHost = false;
    roomCode = '';
    setStatus('#71717a');
    setShareActive(false);
    const home = document.getElementById('studio-home-screen');
    if (home) home.style.display = 'flex';
    if (window.renderHomeBotGrid) window.renderHomeBotGrid();
    if (window.refreshStudioHeading) window.refreshStudioHeading('console');
    if (window.studioAlert) window.studioAlert('The host ended the Co-Op session.');
    else alert('The host ended the Co-Op session.');
  }

  window.buildCoopCardHtml = buildCoopCardHtml;
  window.enterCoopGuestWorkspace = enterGuestWorkspace;

  function init() {
    refreshName();
    document.getElementById('home-join-coop-btn')?.addEventListener('click', openModal);
    window.addEventListener('beforeunload', () => { if (isHost) sendHost({ type: 'coop:host-ended' }); });
    document.getElementById('home-bots-grid')?.addEventListener('click', (e) => {
      if (e.target.closest('[data-coop="1"]') && window.coopSession) enterGuestWorkspace();
    });
    document.getElementById('share-code-btn')?.addEventListener('click', openModal);
    document.getElementById('coop-close-btn')?.addEventListener('click', closeModal);
    document.getElementById('coop-host-btn')?.addEventListener('click', hostSession);
    document.getElementById('coop-join-btn')?.addEventListener('click', joinSession);
    document.getElementById('coop-stop-btn')?.addEventListener('click', stopSession);
    document.getElementById('coop-copy-code-btn')?.addEventListener('click', () => {
      if (roomCode) navigator.clipboard?.writeText(roomCode);
    });

    document.getElementById('view-cmd-code-btn')?.addEventListener('click', async () => {
      const s = window.appState || {};
      const idx = s.selectedCommand;
      const cmd = idx != null && idx >= 0 ? s.commands?.[idx] : null;
      if (!cmd) return alert('Select a command first.');
      const res = await ipc().invoke('preview-command-code', cmd);
      if (res?.success) showCode(res.code);
      else alert('Compile failed: ' + (res?.error || 'Unknown error'));
    });
    document.getElementById('view-evt-code-btn')?.addEventListener('click', async () => {
      const s = window.appState || {};
      const idx = s.selectedEvent;
      const evt = idx != null && idx >= 0 ? s.events?.[idx] : null;
      if (!evt) return alert('Select an event first.');
      const res = await ipc().invoke('preview-event-code', evt);
      if (res?.success) showCode(res.code);
      else alert('Compile failed: ' + (res?.error || 'Unknown error'));
    });
    document.getElementById('close-code-viewer-btn')?.addEventListener('click', () => {
      const m = document.getElementById('code-viewer-modal');
      if (m) m.style.display = 'none';
    });
    document.getElementById('copy-code-btn')?.addEventListener('click', () => {
      const el = document.getElementById('code-viewer-content');
      if (el) navigator.clipboard?.writeText(el.textContent);
    });

    // Updater
    document.getElementById('check-updates-btn')?.addEventListener('click', async () => {
      const res = await ipc().invoke('updater:check');
      const txt = document.getElementById('update-status-text');
      if (!res?.success) { if (txt) txt.textContent = 'Update check failed: ' + (res?.error || 'Unknown'); return; }
      const cur = document.getElementById('update-current-version');
      if (cur) cur.textContent = res.currentVersion;
      if (res.hasUpdate) {
        if (txt) txt.textContent = `Current version: ${res.currentVersion} • Update available: ${res.latestVersion}`;
        const notes = document.getElementById('update-release-notes');
        if (notes) { notes.style.display = 'block'; notes.textContent = res.releaseNotes || ''; }
        const apply = document.getElementById('apply-update-btn');
        if (apply) apply.style.display = 'inline-block';
        const pill = document.getElementById('update-available-pill');
        if (pill) pill.style.display = 'inline-block';
      } else {
        if (txt) txt.textContent = `Current version: ${res.currentVersion} • Up to date`;
      }
    });
    document.getElementById('apply-update-btn')?.addEventListener('click', async () => {
      const btn = document.getElementById('apply-update-btn');
      if (btn) { btn.disabled = true; btn.textContent = 'Applying...'; }
      const res = await ipc().invoke('updater:apply');
      if (res?.success) alert('Update applied to Base/. Restart the app to load new templates.');
      else alert('Update failed: ' + (res?.error || 'Unknown error'));
      if (btn) { btn.disabled = false; btn.textContent = 'Download & Apply'; }
    });
    document.getElementById('update-available-pill')?.addEventListener('click', () => {
      document.querySelector('.nav-item[data-tab="settings"]')?.click();
    });

    // ---- Top update banner ----
    const banner = document.getElementById('studio-update-banner');
    const bannerText = document.getElementById('banner-update-text');
    const bannerProgress = document.getElementById('banner-progress');
    const bannerDismiss = document.getElementById('banner-update-dismiss');

    function hideBanner() {
      if (banner) banner.style.display = 'none';
      document.body.classList.remove('has-update-banner');
    }
    function showBanner(res) {
      if (!banner) return;
      if (bannerText) {
        bannerText.classList.remove('is-updating');
        bannerText.textContent = `New update available: v${res.latestVersion} (Current: v${res.currentVersion})`;
      }
      banner.style.display = 'flex';
      document.body.classList.add('has-update-banner');
      const pill = document.getElementById('update-available-pill');
      if (pill) pill.style.display = 'inline-block';
    }
    async function checkForUpdate() {
      let res;
      try { res = await ipc().invoke('updater:check'); } catch (_) { return; }
      if (res && res.success && res.updateAvailable) showBanner(res);
    }

    // Debug helper: force the banner visible from DevTools console
    window.previewUpdateBanner = function (fakeVersion = '1.0.1') {
      showBanner({ latestVersion: String(fakeVersion), currentVersion: '1.0.0' });
      return 'Update banner preview shown (v' + fakeVersion + ')';
    };
    bannerDismiss?.addEventListener('click', hideBanner);
    bannerText?.addEventListener('click', async () => {
      if (bannerText.classList.contains('is-updating')) return;
      bannerText.classList.add('is-updating');
      if (bannerProgress) bannerProgress.textContent = '';
      let res;
      try { res = await ipc().invoke('updater:download-and-install'); }
      catch (e) { res = { success: false, error: e.message }; }
      if (!res || !res.success) {
        bannerText.classList.remove('is-updating');
        if (bannerProgress) bannerProgress.textContent = (res && res.error) || 'Update failed';
      }
    });
    try {
      ipc().on('updater:progress', (_e, p) => {
        if (p.percent >= 100) {
          if (bannerText) bannerText.textContent = 'Installing update & restarting...';
          if (bannerProgress) bannerProgress.textContent = 'Installing update & restarting...';
        } else {
          const msg = `Downloading v${p.latestVersion || ''}... ${p.percent}%`;
          if (bannerText) bannerText.textContent = msg;
          if (bannerProgress) bannerProgress.textContent = msg;
        }
      });
    } catch (_) {}

    // Auto-check 2 seconds after startup
    setTimeout(checkForUpdate, 2000);
    console.log('[Updater] Run window.previewUpdateBanner() in console to test the update bar UI');

    // Stream host bot logs to guests
    try {
      ipc().on('bot-log', (_e, payload) => {
        if (!conns.length) return;
        const line = payload?.log || '';
        const payloadStr = JSON.stringify({ type: 'coop:log', line });
        conns.forEach((c) => { try { if (c.open) c.send(payloadStr); } catch (_) {} });
      });
    } catch (_) {}

    // Periodic incremental sync
    setInterval(() => { if (conns.some((c) => c.open)) broadcastState(); }, 1500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();