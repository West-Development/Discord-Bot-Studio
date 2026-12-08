// ============ Action table tools: context menu + copy/paste + shortcuts ============
(function () {
  const CONTAINER_TYPES = new Set([
    'slash_command', 'prefix_command', 'send_role_buttons', 'ui_button',
    'send_dm', 'create_embed', 'send_dropdown_menu', 'ui_dropdown_option', 'if_else'
  ]);
  const EMBED_PARTS = new Set([
    'embed_title', 'send_message', 'embed_field', 'embed_media',
    'embed_footer', 'embed_timestamp', 'embed_author', 'embed_banner'
  ]);
  const ROOT_TRIGGERS = new Set(['slash_command', 'prefix_command']);

  function ipc() {
    return window.ipcRenderer || require('electron').ipcRenderer;
  }
  function state() {
    return window.appState || (window.appState = { commands: [], events: [] });
  }
  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }
  function span(actions, idx) {
    const t = actions[idx] && actions[idx].type;
    if (!CONTAINER_TYPES.has(t)) return 1;
    let count = 1;
    for (let i = idx + 1; i < actions.length; i++) {
      const nt = actions[i].type;
      if (t === 'create_embed') { if (!EMBED_PARTS.has(nt)) break; }
      else if (t === 'send_dm') {
        if (ROOT_TRIGGERS.has(nt) || nt === 'send_dm' || nt === 'send_role_buttons' || nt === 'ui_button' || nt === 'send_dropdown_menu' || (nt !== 'create_embed' && !EMBED_PARTS.has(nt))) break;
      } else if (t === 'ui_button') {
        if (ROOT_TRIGGERS.has(nt) || nt === 'send_role_buttons' || nt === 'ui_button') break;
      } else if (t === 'send_role_buttons') {
        if (ROOT_TRIGGERS.has(nt) || nt === 'send_role_buttons') break;
      } else if (t === 'send_dropdown_menu') {
        if (nt === 'ui_dropdown_option') { count++; continue; }
        if (ROOT_TRIGGERS.has(nt) || nt === 'send_dropdown_menu') break;
      } else if (t === 'ui_dropdown_option') {
        if (ROOT_TRIGGERS.has(nt) || nt === 'ui_dropdown_option') break;
      } else if (ROOT_TRIGGERS.has(t)) {
        if (ROOT_TRIGGERS.has(nt)) break;
      }
      count++;
    }
    return count;
  }

  function modeOf(node) {
    if (node && node.closest && node.closest('#event-action-list-body')) return 'event';
    return 'command';
  }
  function listFor(mode) {
    const s = state();
    return mode === 'event' ? s.events : s.commands;
  }
  function selectedIdx(mode) {
    const s = state();
    if (mode === 'event') return s.selectedEvent;
    return s.selectedCommand;
  }
  function actionList(mode) {
    const s = state();
    const item = mode === 'event' ? s.events[selectedIdx(mode)] : s.commands[selectedIdx(mode)];
    return item && Array.isArray(item.actions) ? item.actions : null;
  }
  async function persist(mode) {
    const s = state();
    if (mode === 'event') {
      await ipc().invoke('save-events', { folderName: s.currentBot, events: s.events });
      if (window.renderEventList) window.renderEventList();
      if (window.renderEventActionTable) window.renderEventActionTable();
    } else {
      await ipc().invoke('save-commands', { folderName: s.currentBot, commands: s.commands });
      if (window.renderCommandList) window.renderCommandList();
      if (window.renderActionTable) window.renderActionTable();
      if (window.renderActionList) window.renderActionList();
    }
  }

  window.studioActionClipboard = window.studioActionClipboard || null;

  function copyAt(mode, idx, withChildren) {
    const actions = actionList(mode);
    if (!actions || idx < 0 || idx >= actions.length) return;
    const n = withChildren ? span(actions, idx) : 1;
    window.studioActionClipboard = { mode, actions: clone(actions.slice(idx, idx + n)) };
  }
  function pasteBelow(mode, idx) {
    const clip = window.studioActionClipboard;
    if (!clip || !clip.actions || !clip.actions.length) return;
    const s = state();
    const item = mode === 'event' ? s.events[selectedIdx(mode)] : s.commands[selectedIdx(mode)];
    if (!item) return;
    if (!Array.isArray(item.actions)) item.actions = [];
    const at = (idx === null || idx === undefined || idx < 0) ? item.actions.length : idx + 1;
    item.actions.splice(at, 0, ...clone(clip.actions));
    persist(mode);
  }
  function duplicateAt(mode, idx) {
    copyAt(mode, idx, true);
    pasteBelow(mode, idx);
  }
  function deleteAt(mode, idx) {
    const s = state();
    const item = mode === 'event' ? s.events[selectedIdx(mode)] : s.commands[selectedIdx(mode)];
    if (!item || !Array.isArray(item.actions)) return;
    item.actions.splice(idx, 1);
    s.selectedActionIdx = -1;
    persist(mode);
  }

  // ---------- Context menu ----------
  let menuEl = null;
  function closeMenu() {
    if (menuEl) { menuEl.remove(); menuEl = null; }
  }
  function showMenu(x, y, mode, idx) {
    closeMenu();
    const actions = actionList(mode);
    if (!actions) return;
    const isContainer = CONTAINER_TYPES.has(actions[idx] && actions[idx].type);
    menuEl = document.createElement('div');
    menuEl.className = 'studio-ctx-menu';
    const items = [
      { label: 'Copy Action', fn: () => copyAt(mode, idx, false) },
      isContainer ? { label: 'Copy Action + Nested Children', fn: () => copyAt(mode, idx, true) } : null,
      { label: 'Paste Below', fn: () => pasteBelow(mode, idx) },
      { label: 'Duplicate  (Ctrl+D)', fn: () => duplicateAt(mode, idx) },
      { sep: true },
      { label: 'Delete  (Del)', danger: true, fn: () => deleteAt(mode, idx) }
    ].filter(Boolean);
    for (const it of items) {
      if (it.sep) { const s = document.createElement('div'); s.className = 'studio-ctx-sep'; menuEl.appendChild(s); continue; }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'studio-ctx-item' + (it.danger ? ' danger' : '');
      b.textContent = it.label;
      b.onclick = (e) => { e.stopPropagation(); closeMenu(); it.fn(); };
      menuEl.appendChild(b);
    }
    menuEl.style.left = x + 'px';
    menuEl.style.top = y + 'px';
    document.body.appendChild(menuEl);
  }

  document.addEventListener('contextmenu', (e) => {
    const row = e.target.closest && e.target.closest('tr[data-aidx]');
    if (!row) return;
    if (!row.closest('#action-list-body, #event-action-list-body')) return;
    e.preventDefault();
    const mode = modeOf(row);
    const idx = Number(row.getAttribute('data-aidx'));
    const s = state();
    s.selectedActionIdx = idx;
    if (mode === 'event') s.selectedEvent = selectedIdx('event');
    showMenu(e.clientX, e.clientY, mode, idx);
  });
  document.addEventListener('click', closeMenu);
  document.addEventListener('scroll', closeMenu, true);

  // ---------- Keyboard shortcuts ----------
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const s = state();
    const mode = (s.selectedEvent !== null && s.selectedEvent !== undefined && s.selectedEvent >= 0 && document.getElementById('tab-events') && document.getElementById('tab-events').style.display !== 'none') ? 'event' : 'command';
    const idx = s.selectedActionIdx;
    if (idx === null || idx === undefined || idx < 0) return;
    const actions = actionList(mode);
    if (!actions) return;
    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 'c') { e.preventDefault(); copyAt(mode, idx, true); }
      else if (k === 'v') { e.preventDefault(); pasteBelow(mode, idx); }
      else if (k === 'd') { e.preventDefault(); duplicateAt(mode, idx); }
    } else if (e.key === 'Delete') {
      e.preventDefault();
      deleteAt(mode, idx);
    }
  });
})();