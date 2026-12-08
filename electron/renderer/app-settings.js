(() => {
  const ipc = window.ipcRenderer || require('electron').ipcRenderer;

  function el(id) { return document.getElementById(id); }

  async function load() {
    let s = {};
    try { s = (await ipc.invoke('app:get-settings')) || {}; } catch (_) {}
    if (!s || s.error) s = {};
    const name = el('app-set-display-name');
    const auto = el('app-set-auto-open');
    if (name) name.value = s.displayName || '';
    if (auto) auto.checked = !!s.autoOpenLastBot;
    window.appSettings = s;
    return s;
  }

  function banner(msg) {
    const b = el('app-settings-banner');
    if (!b) return;
    b.textContent = msg;
    b.style.display = 'block';
    b.style.background = 'rgba(22,163,74,0.15)';
    b.style.border = '1px solid #16a34a';
    b.style.color = '#4ade80';
    b.style.padding = '10px 14px';
    b.style.borderRadius = '8px';
    b.style.fontWeight = '600';
    b.style.fontSize = '13px';
    clearTimeout(b._hide);
    b._hide = setTimeout(() => { b.style.display = 'none'; }, 2600);
  }

  async function save() {
    const settings = {
      displayName: (el('app-set-display-name') && el('app-set-display-name').value || '').trim(),
      autoOpenLastBot: !!(el('app-set-auto-open') && el('app-set-auto-open').checked)
    };
    let res = { success: true, settings };
    try { res = await ipc.invoke('app:save-settings', settings); } catch (e) { res = { success: false, error: e.message }; }
    if (res && res.success) {
      window.appSettings = res.settings || settings;
      if (window.updateCoopStatus) { try { window.updateCoopStatus(); } catch (_) {} }
      banner('Saved to app-settings.json!');
    } else {
      banner('Save failed: ' + (res && res.error ? res.error : 'Unknown error'));
    }
    return res;
  }

  function showTab(tab) {
    document.querySelectorAll('.as-tab').forEach((t) => t.classList.toggle('active', t.getAttribute('data-as-tab') === tab));
    document.querySelectorAll('.as-panel').forEach((p) => p.classList.toggle('active', p.getAttribute('data-as-panel') === tab));
  }

  function open() {
    const page = el('app-settings-page');
    if (!page) return;
    load().then(() => {
      page.style.display = 'block';
      showTab('profile');
      const n = el('app-set-display-name');
      if (n) n.focus();
    });
  }
  function close() {
    const page = el('app-settings-page');
    if (page) page.style.display = 'none';
  }

  window.openAppSettings = open;

  function wire() {
    el('home-app-settings-btn')?.addEventListener('click', open);
    el('open-app-settings-btn')?.addEventListener('click', open);
    el('app-settings-cancel-btn')?.addEventListener('click', close);
    el('app-settings-save-btn')?.addEventListener('click', save);
    document.querySelectorAll('.as-tab').forEach((t) => {
      t.addEventListener('click', () => showTab(t.getAttribute('data-as-tab')));
    });
    el('app-set-check-updates-btn')?.addEventListener('click', async () => {
      const status = el('app-set-update-status');
      if (status) status.textContent = 'Checking…';
      let res = { success: false };
      try { res = await ipc.invoke('updater:check'); } catch (e) { res = { success: false, error: e.message }; }
      if (!res || !res.success) {
        if (status) status.textContent = 'Update check failed: ' + ((res && res.error) || 'Unknown');
        return;
      }
      if (el('app-set-version')) el('app-set-version').textContent = 'v' + (res.currentVersion || '1.0.0');
      if (status) {
        status.textContent = res.hasUpdate
          ? `Update available: v${res.latestVersion}`
          : `Up to date (v${res.currentVersion})`;
      }
    });
  }

  load();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();