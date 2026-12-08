(function () {
  let structuresCache = { commands: [], events: [] };
  let editingTarget = null;
  let renameTarget = null;

  function ipc() {
    return window.ipcRenderer || require('electron').ipcRenderer;
  }

  function currentBot() {
    return (window.appState && window.appState.currentBot) || document.getElementById('bot-selector')?.value || null;
  }

  function esc(str) {
    return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('open');
  }
  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
  }

  async function loadStructures() {
    const botId = currentBot();
    if (!botId) {
      structuresCache = { commands: [], events: [] };
      renderList('command');
      renderList('event');
      return;
    }
    const res = await ipc().invoke('structures:list', { botId });
    if (res && res.success !== false) {
      structuresCache = { commands: res.commands || [], events: res.events || [] };
    } else {
      structuresCache = { commands: [], events: [] };
      const errMsg = (res && res.error) || 'Failed to load structures';
      renderError(errMsg);
      return;
    }
    renderList('command');
    renderList('event');
  }

  function getListEl(kind) {
    return document.getElementById(`structures-${kind}s-list`)
      || document.getElementById(`structures-${kind}-list`);
  }

  function renderError(msg) {
    for (const kind of ['command', 'event']) {
      const el = getListEl(kind);
      if (el) el.innerHTML = `<div style="color:#ff6b6b;padding:16px;font-size:13px;">${esc(msg)}</div>`;
    }
  }

  function renderList(kind) {
    const listEl = getListEl(kind);
    if (!listEl) return;
    const searchEl = document.getElementById(`structures-${kind}-search`);
    const q = (searchEl ? searchEl.value : '').toLowerCase();
    const listKey = kind === 'event' ? 'events' : 'commands';
    const items = (structuresCache[listKey] || []).filter((it) => !q || String(it.name).toLowerCase().includes(q));

    if (items.length === 0) {
      listEl.innerHTML = `<div style="color:#71717a;padding:16px;font-size:13px;">No saved ${kind}s${q ? ' match your search' : ''}.</div>`;
      return;
    }

    listEl.innerHTML = '';
    for (const it of items) {
      const row = document.createElement('div');
      row.className = 'structures-item';
      row.innerHTML = `
        <div class="structures-item-name">${esc(it.name)}</div>
        <div class="structures-item-actions">
          <button class="structures-btn-add" data-act="add">Add to Active Bot</button>
          <button class="structures-btn-edit" data-act="edit">Edit JSON</button>
          <button class="structures-btn-rename" data-act="rename">Rename</button>
          <button class="structures-btn-delete" data-act="delete">Delete</button>
        </div>`;
      row.querySelector('[data-act="add"]').onclick = () => addToBot(kind, it);
      row.querySelector('[data-act="edit"]').onclick = () => openEdit(kind, it);
      row.querySelector('[data-act="rename"]').onclick = () => openRename(kind, it);
      row.querySelector('[data-act="delete"]').onclick = () => deleteItem(kind, it);
      listEl.appendChild(row);
    }
  }

  async function addToBot(kind, it) {
    const botId = currentBot();
    if (!botId) return alert('Select a bot first!');
    const res = await ipc().invoke('structures:import-to-bot', { botId, kind, slug: it.slug });
    if (res && res.success) {
      if (kind === 'event') { if (window.loadEvents) await window.loadEvents(); }
      else { if (window.loadCommands) await window.loadCommands(); }
      alert(`"${it.name}" added to the active bot and compiled.`);
    } else {
      alert('Failed to add to bot: ' + (res?.error || 'Unknown error'));
    }
  }

  function openRename(kind, it) {
    renameTarget = { kind, slug: it.slug, name: it.name };
    const input = document.getElementById('structures-rename-input');
    if (input) input.value = it.name || '';
    openModal('structures-rename-modal');
    setTimeout(() => { if (input) { input.focus(); input.select(); } }, 20);
  }

  async function confirmRename() {
    if (!renameTarget) return;
    const input = document.getElementById('structures-rename-input');
    const newName = input ? input.value.trim() : '';
    if (!newName || newName === renameTarget.name) { closeModal('structures-rename-modal'); return; }
    const res = await ipc().invoke('structures:rename', { botId: currentBot(), kind: renameTarget.kind, slug: renameTarget.slug, newName });
    if (res && res.success) {
      closeModal('structures-rename-modal');
      await loadStructures();
    } else {
      alert('Failed to rename: ' + (res?.error || 'Unknown error'));
    }
  }

  async function deleteItem(kind, it) {
    if (!(await window.studioConfirm(`Delete saved ${kind} "${it.name}"?`, 'Delete Structure', 'Delete', true))) return;
    const res = await ipc().invoke('structures:delete', { botId: currentBot(), kind, slug: it.slug });
    if (res && res.success) await loadStructures();
    else alert('Failed to delete: ' + (res?.error || 'Unknown error'));
  }

  function openEdit(kind, it) {
    editingTarget = { kind, slug: it.slug };
    document.getElementById('structures-edit-title').textContent = `Edit ${kind} JSON — ${it.name}`;
    document.getElementById('structures-edit-json').value = JSON.stringify(it.data, null, 2);
    const errEl = document.getElementById('structures-edit-error');
    if (errEl) errEl.style.display = 'none';
    openModal('edit-structure-modal');
  }

  async function saveEdit() {
    if (!editingTarget) return;
    const raw = document.getElementById('structures-edit-json').value;
    const errEl = document.getElementById('structures-edit-error');
    try {
      JSON.parse(raw);
    } catch (e) {
      if (errEl) { errEl.textContent = 'Invalid JSON: ' + e.message; errEl.style.display = 'block'; }
      return;
    }
    const res = await ipc().invoke('structures:update', { botId: currentBot(), kind: editingTarget.kind, slug: editingTarget.slug, data: raw });
    if (res && res.success) {
      closeModal('edit-structure-modal');
      await loadStructures();
    } else {
      if (errEl) { errEl.textContent = res?.error || 'Save failed'; errEl.style.display = 'block'; }
    }
  }

  async function openPick(kind) {
    const botId = currentBot();
    if (!botId) return alert('Select a bot first!');
    const res = kind === 'event'
      ? await ipc().invoke('get-events', botId)
      : await ipc().invoke('get-commands', botId);
    const list = Array.isArray(res) ? res : Object.values(res || {});
    const listEl = document.getElementById('structures-pick-list');
    document.getElementById('structures-pick-title').textContent = `Import From Active Bot — ${kind === 'event' ? 'Events' : 'Commands'}`;
    listEl.innerHTML = '';
    if (!list.length) {
      listEl.innerHTML = `<div style="color:#71717a;padding:12px;font-size:13px;">This bot has no ${kind}s yet.</div>`;
    }
    for (const item of list) {
      if (!item || !Array.isArray(item.actions)) continue;
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;background:#29292c;border:1px solid #35353a;border-radius:5px;padding:9px 12px;';
      row.innerHTML = `<span style="font-size:13px;color:#fff;font-weight:600;">${esc(item.name || 'unnamed')}</span>`;
      const btn = document.createElement('button');
      btn.textContent = 'Import';
      btn.style.cssText = 'background:#237a3b;border:1px solid #2ea04d;color:#fff;padding:5px 12px;border-radius:4px;font-size:11px;font-weight:600;cursor:pointer;';
      btn.onclick = () => importOne(kind, botId, item);
      row.appendChild(btn);
      listEl.appendChild(row);
    }
    openModal('structures-pick-modal');
  }

  async function importOne(kind, botId, item) {
    const res = await ipc().invoke('structures:save-from-bot', { botId, kind, name: item.name, itemData: item, data: item });
    if (!res || !res.success) {
      return alert(res?.error || 'Failed to save to Structures');
    }
    closeModal('structures-pick-modal');
    await loadStructures();
    alert(`"${item.name}" saved to Structures vault.`);
  }

  async function saveFromEditor(kind) {
    const state = window.appState || {};
    const botId = currentBot();
    const idx = kind === 'event' ? state.selectedEvent : state.selectedCommand;
    const arr = kind === 'event' ? state.events : state.commands;
    if (!botId || idx == null || idx < 0 || !arr || !arr[idx]) {
      return alert(`Select a ${kind} first.`);
    }
    const item = arr[idx];
    const res = await ipc().invoke('structures:save-from-bot', { botId, kind, name: item.name, itemData: item, data: item });
    if (!res || !res.success) {
      return alert(res?.error || 'Failed to save to Structures');
    }
    await loadStructures();
    alert(`"${item.name}" saved to Structures vault.`);
  }

  window.initStructures = function () {
    document.getElementById('structures-refresh-btn')?.addEventListener('click', loadStructures);
    document.getElementById('structures-command-search')?.addEventListener('input', () => renderList('command'));
    document.getElementById('structures-event-search')?.addEventListener('input', () => renderList('event'));
    document.getElementById('structures-import-command-btn')?.addEventListener('click', () => openPick('command'));
    document.getElementById('structures-import-event-btn')?.addEventListener('click', () => openPick('event'));

    document.getElementById('structures-rename-cancel')?.addEventListener('click', () => closeModal('structures-rename-modal'));
    document.getElementById('structures-rename-confirm')?.addEventListener('click', confirmRename);
    document.getElementById('structures-rename-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); confirmRename(); }
      else if (e.key === 'Escape') { e.preventDefault(); closeModal('structures-rename-modal'); }
    });

    document.getElementById('structures-pick-cancel')?.addEventListener('click', () => closeModal('structures-pick-modal'));

    document.getElementById('structures-edit-cancel')?.addEventListener('click', () => closeModal('edit-structure-modal'));
    document.getElementById('structures-edit-save')?.addEventListener('click', saveEdit);

    document.getElementById('save-cmd-structure-btn')?.addEventListener('click', () => saveFromEditor('command'));
    document.getElementById('save-evt-structure-btn')?.addEventListener('click', () => saveFromEditor('event'));

    document.getElementById('bot-selector')?.addEventListener('change', () => loadStructures());

    // Initial load: current bot may be set programmatically after bots load
    loadStructures();
    setTimeout(() => loadStructures(), 600);
    setTimeout(() => loadStructures(), 1500);

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.nav-item');
      if (!btn) return;
      const tabId = btn.dataset.tab || btn.getAttribute('data-tab');
      if (tabId === 'structures') loadStructures();
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.initStructures());
  } else {
    window.initStructures();
  }
})();