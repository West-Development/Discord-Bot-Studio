(function () {
  function ipc() {
    return window.ipcRenderer || require('electron').ipcRenderer;
  }

  function log(line) {
    const box = document.getElementById('deploy-log');
    if (!box) return;
    box.innerText += line + '\n';
    box.scrollTop = box.scrollHeight;
  }

  function setSummary(cfg) {
    const provider = document.getElementById('deploy-sum-provider');
    const host = document.getElementById('deploy-sum-host');
    const pathEl = document.getElementById('deploy-sum-path');
    if (provider) provider.textContent = cfg.provider || '—';
    if (host) host.textContent = cfg.host ? `${cfg.host}:${cfg.port || 22}` : '—';
    if (pathEl) pathEl.textContent = cfg.remotePath || '/';
  }

  async function loadDeploy() {
    const botId = window.appState && window.appState.currentBot;
    if (!botId) {
      setSummary({});
      return;
    }
    const cfg = await ipc().invoke('get-bot-config', botId);
    setSummary(cfg.deploy || {});
  }

  function clearLog() {
    const box = document.getElementById('deploy-log');
    if (box) box.innerText = '';
  }

  window.initDeploy = function () {
    window.loadDeploy = loadDeploy;
    const ipcInst = ipc();
    if (ipcInst && typeof ipcInst.on === 'function') {
      ipcInst.removeAllListeners('deploy-log');
      ipcInst.on('deploy-log', (_e, payload) => {
        if (payload && payload.line) log(payload.line);
      });
    }

    document.getElementById('deploy-refresh-btn')?.addEventListener('click', loadDeploy);

    document.getElementById('deploy-clear-log-btn')?.addEventListener('click', clearLog);

    document.getElementById('deploy-test-btn')?.addEventListener('click', async () => {
      const botId = window.appState && window.appState.currentBot;
      if (!botId) return alert('Select a bot first!');
      log('[Test] Attempting SFTP connection...');
      const res = await ipc().invoke('deploy:test', { botId });
      if (res && res.success) log('[Test] ' + (res.message || 'Connection successful!'));
      else log('[Test] Failed: ' + (res?.error || 'Unknown error'));
    });

    document.getElementById('deploy-run-btn')?.addEventListener('click', async () => {
      const botId = window.appState && window.appState.currentBot;
      if (!botId) return alert('Select a bot first!');
      const includeData = document.getElementById('deploy-include-data')?.checked !== false;
      const clean = Boolean(document.getElementById('deploy-clean-old')?.checked);
      clearLog();
      log(`[Deploy] Starting deployment for "${botId}" ...`);
      const res = await ipc().invoke('deploy:run', { botId, includeData, clean });
      if (res && res.success) log('[Deploy] Deployment complete!');
      else log('[Deploy] Failed: ' + (res?.error || 'Unknown error'));
    });

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.nav-item');
      if (!btn) return;
      const tabId = btn.dataset.tab || btn.getAttribute('data-tab');
      if (tabId === 'deploy') loadDeploy();
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.initDeploy());
  } else {
    window.initDeploy();
  }
})();