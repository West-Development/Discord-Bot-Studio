(function () {
  let libState = { filter: 'owned', tag: 'all', search: '' };
  let libItems = [];
  let detailId = null;

  function ipc() {
    return window.ipcRenderer || require('electron').ipcRenderer;
  }
  function botId() {
    return (window.appState && window.appState.currentBot) || document.getElementById('bot-selector')?.value || null;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  async function loadLibrary() {
    const res = await ipc().invoke('library:list', { botId: botId() });
    libItems = (res && res.items) || [];
    renderLibrary();
  }
  window.loadLibrary = loadLibrary;

  // Auto-refresh whenever commands/events are saved (incl. deletes)
  const ip = ipc();
  if (!ip.__libPatched) {
    const orig = ip.invoke.bind(ip);
    ip.invoke = function (channel, ...args) {
      const p = orig(channel, ...args);
      if (channel === 'save-commands' || channel === 'save-events' || channel === 'delete-command' || channel === 'delete-event') {
        Promise.resolve(p).then(() => { try { loadLibrary(); } catch (_) {} }).catch(() => {});
      }
      return p;
    };
    ip.__libPatched = true;
  }

  function renderLibrary() {
    const grid = document.getElementById('library-grid');
    if (!grid) return;
    const q = libState.search.trim().toLowerCase();
    const items = libItems.filter((it) => {
      if (libState.filter === 'owned' && !it.owned) return false;
      if (libState.filter === 'command' && it.kind !== 'command') return false;
      if (libState.filter === 'event' && it.kind !== 'event') return false;
      if (libState.filter === 'plugin' && it.kind !== 'plugin') return false;
      if (libState.tag !== 'all' && !(it.tags || []).includes(libState.tag)) return false;
      if (q && !(`${it.name} ${it.description}`.toLowerCase().includes(q))) return false;
      return true;
    });

    if (!items.length) {
      grid.innerHTML = `<div class="library-empty">No library items match this filter.</div>`;
      return;
    }
    grid.innerHTML = items.map((it) => {
      const tagPills = (it.tags || []).map((t) => `<span class="lib-tag">${esc(t)}</span>`).join('');
      const btn = it.owned
        ? `<span class="lib-installed">Installed ✓</span>`
        : `<button class="lib-install-btn" data-id="${esc(it.id)}">Install</button>`;
      return `
        <div class="lib-card" data-id="${esc(it.id)}">
          <div class="lib-card-head">
            <div class="lib-card-name">${esc(it.name)}</div>
            ${btn}
          </div>
          <div class="lib-card-desc">${esc(it.description || '')}</div>
          <div class="lib-card-foot">${tagPills}<span class="lib-kind">${esc(it.kind || '')}</span></div>
        </div>
      `;
    }).join('');
  }

  function actionSummary(a) {
    if (!a || typeof a !== 'object') return '';
    if (a.summary) return String(a.summary);
    const d = a.data && typeof a.data === 'object' ? a.data : {};
    const keys = Object.keys(d);
    if (!keys.length) return '';
    return keys.map((k) => {
      const v = d[k];
      if (v && typeof v === 'object') return `${k}: ${JSON.stringify(v)}`;
      return `${k}: ${v}`;
    }).join(' | ');
  }

  const ROW_CLASS = {
    trigger: 'action-row-trigger',
    panel: 'action-row-panel',
    button: 'action-row-button',
    dm: 'action-row-dm',
    embed: 'action-row-embed'
  };
  const ROOT_TYPES = new Set(['slash_command', 'prefix_command', 'event_trigger', 'button_click', 'modal_submit', 'interaction_trigger']);
  const PANEL_TYPES = new Set(['button_panel', 'send_role_buttons', 'send_dropdown_menu', 'dropdown_panel']);
  const BUTTON_TYPES = new Set(['add_button', 'ui_button', 'add_dropdown_option', 'ui_dropdown_option']);
  const EMBED_PART_TYPES = new Set(['embed_title', 'send_message', 'embed_field', 'embed_media', 'embed_footer', 'embed_timestamp', 'embed_author', 'embed_banner']);

  function classifyRow(type) {
    if (ROOT_TYPES.has(type)) return ROW_CLASS.trigger;
    if (PANEL_TYPES.has(type)) return ROW_CLASS.panel;
    if (BUTTON_TYPES.has(type)) return ROW_CLASS.button;
    if (type === 'send_dm') return ROW_CLASS.dm;
    if (type === 'create_embed' || EMBED_PART_TYPES.has(type)) return ROW_CLASS.embed;
    return '';
  }

  const DEPTH_BG = ['#2d2d32', '#29292e', '#25252a', '#212126', '#1e1e23'];

  function rowSummary(action) {
    const d = (action && action.data) || {};
    if (action.type === 'slash_command') return `/${d.triggerName || 'unnamed'} — ${d.description || ''}`;
    if (action.type === 'prefix_command') return `${d.prefix || '!'}${d.triggerName || 'unnamed'}`;
    if (action.type === 'role_permission') return `Allowed Roles: ${d.roleIds || 'None'}`;
    if (action.type === 'add_role' || action.type === 'remove_role') return `Role ID: ${d.roleId || ''}`;
    if (action.type === 'send_message') return d.message || '';
    if (action.type === 'user_argument' || action.type === 'role_argument' || action.type === 'text_argument') return `Option: ${d.optionName || ''} ${d.required ? '(Required)' : ''}`;
    return action.summary || Object.values(d).filter(Boolean).join(' | ');
  }

  function buildDetailRows(actions) {
    let rootIdx = null;
    let panelIdx = null;
    let btnIdx = null;
    let dmIdx = null;
    let embedIdx = null;
    return actions.map((action, aIdx) => {
      const t = action.type;
      const isRoot = ROOT_TYPES.has(t);
      const isPanel = PANEL_TYPES.has(t);
      const isBtn = BUTTON_TYPES.has(t);
      const isDm = t === 'send_dm';
      const isEmbed = t === 'create_embed';
      const isEmbedPart = EMBED_PART_TYPES.has(t);

      if (isRoot) { rootIdx = aIdx; panelIdx = null; btnIdx = null; dmIdx = null; embedIdx = null; }
      else if (isPanel) { panelIdx = aIdx; btnIdx = null; dmIdx = null; embedIdx = null; }
      else if (isBtn) { btnIdx = aIdx; dmIdx = null; embedIdx = null; }
      else if (isDm) { dmIdx = aIdx; embedIdx = null; }
      else if (isEmbed) { embedIdx = aIdx; }
      else if (!isEmbedPart) { dmIdx = null; embedIdx = null; if (btnIdx === null) panelIdx = null; }

      const parents = [];
      if (!isRoot && rootIdx !== null) parents.push(rootIdx);
      if (!isRoot && !isPanel && panelIdx !== null) parents.push(panelIdx);
      if (!isRoot && !isPanel && !isBtn && btnIdx !== null) parents.push(btnIdx);
      if (!isRoot && !isPanel && !isBtn && !isDm && dmIdx !== null) parents.push(dmIdx);
      if (!isRoot && !isPanel && !isBtn && !isDm && !isEmbed && isEmbedPart && embedIdx !== null) parents.push(embedIdx);

      const depth = parents.length;
      const cls = classifyRow(t);
      const catDef = (window.actionDefinitions || []).find((d) => d.id === t);
      const catColor = (window.CATEGORY_COLORS && catDef && catDef.category) ? window.CATEGORY_COLORS[catDef.category] : '#94a3b8';
      const def = catDef;
      const label = esc(def ? def.name : (action.label || action.type));
      const summary = esc(rowSummary(action));
      const arrow = depth > 0 ? '<span style="color:#8e8e98;font-weight:700;">↳ </span>' : '';
      return `<tr class="${cls}" style="background:${DEPTH_BG[depth] || '#1e1e23'} !important;border-left:4px solid ${catColor} !important;">
        <td style="color:#9a9aa2;font-family:monospace;width:150px;white-space:nowrap;"><span style="display:inline-block;margin-left:${depth * 24}px;">${arrow}#${aIdx + 1}</span></td>
        <td style="padding:8px 10px;color:#f4f4f5;font-weight:600;width:240px;">${label}</td>
        <td style="padding:8px 10px;color:#94a3b8;">${summary}</td>
      </tr>`;
    }).join('');
  }

  function renderDetail(item) {
    const card = document.getElementById('lib-detail-card');
    const slot = document.getElementById('lib-detail-install-slot');
    if (!card || !slot || !item) return;
    const cat = String(item.kind || '').toUpperCase();
    const tags = (item.tags || []).map((t) => `<span class="lib-tag">${esc(t)}</span>`).join('');
    const actions = Array.isArray(item.actions) ? item.actions : [];
    const rows = buildDetailRows(actions)
      || `<tr><td colspan="3" style="padding:8px 10px;color:#94a3b8;">No actions in this blueprint.</td></tr>`;

    card.innerHTML = `
      <div class="lib-detail-header">
        <div class="lib-detail-title">${esc(item.name)}</div>
        <div class="lib-detail-badges">
          <span class="lib-detail-cat">${esc(cat)}</span>
          ${tags}
          <span class="lib-detail-count">${actions.length} Action${actions.length === 1 ? '' : 's'}</span>
        </div>
      </div>
      <div class="lib-detail-desc">${esc(item.description || 'No description provided.')}</div>
      <div>
        <div class="lib-detail-section-title">Included Actions / Blueprint Steps</div>
        <div class="action-table-box" style="border-radius:6px;overflow-y:auto;min-height:0;">
          <table>
            <thead style="position:sticky;top:0;">
              <tr style="text-align:left;">
                <th style="width:85px;">#</th>
                <th style="width:240px;">Type</th>
                <th>Action Summary</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;

    slot.innerHTML = item.owned
      ? `<span class="lib-installed">Installed ✓</span><button class="lib-detail-reset-btn" data-id="${esc(item.id)}">Reinstall / Reset</button>`
      : `<button class="lib-install-btn" data-id="${esc(item.id)}">Install</button>`;
  }

  function openDetail(itemId) {
    const item = libItems.find((it) => it.id === itemId);
    if (!item) return;
    detailId = itemId;
    renderDetail(item);
    const bar = document.querySelector('#tab-library .library-bar');
    const grid = document.getElementById('library-grid');
    const view = document.getElementById('library-detail-view');
    if (bar) bar.style.display = 'none';
    if (grid) grid.style.display = 'none';
    if (view) view.style.display = 'flex';
  }

  function closeDetail() {
    detailId = null;
    const bar = document.querySelector('#tab-library .library-bar');
    const grid = document.getElementById('library-grid');
    const view = document.getElementById('library-detail-view');
    if (view) view.style.display = 'none';
    if (bar) bar.style.display = 'flex';
    if (grid) grid.style.display = 'grid';
  }

  async function install(itemId) {
    const res = await ipc().invoke('library:install', { botId: botId(), itemId });
    if (res && res.success) {
      await loadLibrary();
      if (window.loadCommands) window.loadCommands();
      if (window.loadEvents) window.loadEvents();
      if (window.renderCommandList) window.renderCommandList();
      if (detailId) {
        const item = libItems.find((it) => it.id === detailId);
        if (item) renderDetail(item);
      }
    } else {
      alert('Install failed: ' + (res?.error || 'Unknown error'));
    }
  }

  function init() {
    document.querySelectorAll('.lib-filter').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.lib-filter').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        libState.filter = b.getAttribute('data-filter');
        renderLibrary();
      });
    });
    document.getElementById('library-tag-filter')?.addEventListener('change', (e) => {
      libState.tag = e.target.value;
      renderLibrary();
    });
    document.getElementById('library-search')?.addEventListener('input', (e) => {
      libState.search = e.target.value;
      renderLibrary();
    });
    document.getElementById('library-grid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.lib-install-btn');
      if (btn) { e.stopPropagation(); install(btn.getAttribute('data-id')); return; }
      const card = e.target.closest('.lib-card');
      if (card) openDetail(card.getAttribute('data-id'));
    });
    document.getElementById('lib-detail-back-btn')?.addEventListener('click', closeDetail);
    document.getElementById('lib-detail-install-slot')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.lib-install-btn, .lib-detail-reset-btn');
      if (btn) { e.stopPropagation(); install(btn.getAttribute('data-id')); }
    });
    document.addEventListener('click', (e) => {
      const nav = e.target.closest('.nav-item');
      if (nav && (nav.getAttribute('data-tab') === 'library')) { closeDetail(); loadLibrary(); }
    });
    loadLibrary();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();