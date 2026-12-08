// Removed duplicate ipcRenderer declaration

let isRunning = false;
let studioErrors = [];
let consoleFilter = 'all';

const ERROR_DIAGNOSTICS = {
  '50013': 'Your bot\'s role is below the target role or lacks Manage Roles / Send Messages permission.',
  '50101': 'A provided action is not allowed (e.g. a required argument is missing).',
  '50035': 'Invalid Form Body — a field value is invalid or too long for Discord.',
  '10062': 'Unknown Interaction — the reply took longer than 3 seconds or the interaction was already replied to.',
  '10003': 'Unknown Channel — the channel was deleted or the ID is wrong.',
  '10004': 'Unknown Guild — the server ID is invalid or the bot was removed from it.',
  '10011': 'Unknown Role — the role was deleted or the ID is wrong.',
  '10060': 'Unknown Integration — the integration was removed.',
  '20028': 'Endpoint is temporarily too slow — Discord is rate limiting this route.',
  '40005': 'Request entity too large — the payload exceeds Discord\'s size limit.',
  '40041': 'Stickers cannot send files.',
  '50001': 'Missing Access — the bot lacks access to that resource.',
  '50024': 'This channel cannot send messages (permissions or channel type).',
  '50028': 'Invalid OAuth2 access token.',
  '50045': 'File exceeds the 10MB upload limit.',
  '50046': 'Invalid image/attachment file.',
  '50083': 'Message is too old to delete (older than 14 days).',
  '50095': 'Invalid role name.',
  '50096': 'Invalid role color.',
  '50097': 'Role name is too long.',
  '50101': 'A required action parameter is missing.',
  '50102': 'A provided emoji is invalid.',
  '50109': 'A message can only be pinned to a guild channel.',
  '50110': 'The action is not allowed on this message.',
  '50111': 'Invalid message size.',
  '50121': 'Invalid file upload.',
  '50138': 'Invalid file size.',
  '160001': 'Invalid message activity type.',
  '170001': 'Invalid file type.'
};
const CODE_DIAGNOSTICS = {
  'DISALLOWEDINTENTS': 'Privileged Gateway Intents are not enabled — turn on the required Intents in the Discord Developer Portal.',
  'TOKENINVALID': 'The bot token is invalid or expired — update it in config/bot.js.',
  'USEDISALLOWEDINTENTS': 'Privileged Gateway Intents are not enabled — turn on the required Intents in the Discord Developer Portal.',
  'RATELIMITED': 'Discord rate-limited a request — the bot is sending actions too quickly.'
};

function decodeStudioError(err) {
  const code = String((err && err.code) || '');
  const msg = String((err && err.message) || '');
  let diag = '';
  if (ERROR_DIAGNOSTICS[code]) diag = ERROR_DIAGNOSTICS[code];
  else {
    const upper = (code + ' ' + msg).toUpperCase();
    for (const key of Object.keys(CODE_DIAGNOSTICS)) {
      if (upper.includes(key)) { diag = CODE_DIAGNOSTICS[key]; break; }
    }
  }
  if (!diag) {
    if (/permission|missing access|50013/i.test(msg)) diag = 'A permission is missing — check the bot role hierarchy and channel permissions.';
    else if (/timeout|three seconds|3 seconds|interaction/i.test(msg)) diag = 'An interaction failed — reply within 3 seconds or defer the reply.';
    else diag = 'An unexpected error occurred while running this action.';
  }
  return diag;
}

function renderErrorCards() {
  const wrap = document.getElementById('console-error-cards');
  if (!wrap) return;
  const list = consoleFilter === 'errors' ? studioErrors : (consoleFilter === 'warnings' ? studioErrors.filter((e) => e.warn) : studioErrors);
  wrap.innerHTML = '';
  list.slice().reverse().forEach((entry) => {
    const err = entry.error || {};
    const card = document.createElement('div');
    card.className = 'studio-error-card' + (entry.warn ? ' warn' : '');
    const type = err.type || 'Command';
    const code = err.code || '';
    const locParts = [];
    if (err.sourceName) locParts.push(`${type}: ${err.sourceName}`);
    if (err.actionIndex !== null && err.actionIndex !== undefined && err.actionLabel) locParts.push(`#${Number(err.actionIndex) + 1} ${err.actionLabel}`);
    const diag = decodeStudioError(err);
    card.innerHTML = `
      <div class="studio-error-head">
        <span class="studio-error-type">${escapeHtml(type)}</span>
        ${code ? `<span class="studio-error-code">${escapeHtml(code)}</span>` : ''}
        <span class="studio-error-loc">${escapeHtml(locParts.join(' → '))}</span>
      </div>
      <div class="studio-error-diag">${escapeHtml(diag)}</div>
      <div class="studio-error-msg">${escapeHtml(err.message || '')}</div>
      ${err.stack ? `<div class="studio-error-stack">${escapeHtml(err.stack)}</div>` : ''}
      ${err.actionIndex !== null && err.actionIndex !== undefined ? '<button type="button" class="studio-error-jump">Jump to Action →</button>' : ''}
    `;
    const jump = card.querySelector('.studio-error-jump');
    if (jump) jump.onclick = () => window.jumpToStudioAction(err);
    wrap.appendChild(card);
  });
  updateErrorCount();
}

function updateErrorCount() {
  const badge = document.getElementById('console-error-count');
  if (badge) badge.textContent = String(studioErrors.filter((e) => !e.warn).length);
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

window.jumpToStudioAction = function (err) {
  const state = window.appState || {};
  const type = String(err.type || 'Command').toLowerCase();
  const isEvent = type === 'event';
  const name = err.sourceName;
  const list = isEvent ? state.events : state.commands;
  if (!Array.isArray(list)) return;
  let idx = list.findIndex((x) => x && (x.name === name || String(x.name) === String(name)));
  if (idx < 0) idx = 0;
  if (idx < 0) return;
  const tab = isEvent ? 'events' : 'commands';
  document.querySelector(`.nav-item[data-tab="${tab}"]`)?.click();
  if (isEvent) {
    if (window.openEventEditor) window.openEventEditor(idx);
  } else if (window.openCommandEditor) {
    window.openCommandEditor(idx);
  }
  const aIdx = err.actionIndex;
  if (aIdx !== null && aIdx !== undefined) {
    const tbody = document.getElementById(isEvent ? 'event-action-list-body' : 'action-list-body');
    const row = tbody && tbody.querySelector(`tr[data-aidx="${aIdx}"]`);
    if (row) {
      row.classList.add('action-row-error');
      row.scrollIntoView({ block: 'center' });
    }
    if (typeof window.openActionModal === 'function') {
      setTimeout(() => window.openActionModal(aIdx, isEvent ? 'event' : 'command'), 60);
    }
  }
};

function setRunningUI(running) {
  const toggleBtn = document.getElementById('toggle-bot-btn');
  const statusEl = document.getElementById('bot-status') || document.getElementById('bot-status-badge');
  if (!toggleBtn) return;
  isRunning = running;
  toggleBtn.classList.toggle('btn-stop', running);
  toggleBtn.classList.toggle('is-running', running);
  if (running) {
    toggleBtn.textContent = 'Stop Bot';
    toggleBtn.style.background = '#a82424';
    if (statusEl) {
      statusEl.textContent = '● Online';
      statusEl.classList.add('online', 'status-running');
      statusEl.style.color = '#4ade80';
      statusEl.style.background = 'rgba(74, 222, 128, 0.16)';
      statusEl.style.borderColor = 'rgba(74, 222, 128, 0.35)';
    }
  } else {
    toggleBtn.textContent = 'Start Bot';
    toggleBtn.style.background = '#237a3b';
    if (statusEl) {
      statusEl.textContent = '● Offline';
      statusEl.classList.remove('online', 'status-running');
      statusEl.style.color = '#f87171';
      statusEl.style.background = 'rgba(244, 67, 54, 0.16)';
      statusEl.style.borderColor = 'rgba(244, 67, 54, 0.35)';
    }
  }
}

setRunningUI(false);

document.addEventListener('DOMContentLoaded', () => {
  setRunningUI(false);

  const toggleBtn = document.getElementById('toggle-bot-btn');
  const restartBtn = document.getElementById('restart-bot-btn');
  const statusBadge = document.getElementById('bot-status-badge');
  const consoleOutput = document.getElementById('console-output');
  const consoleInput = document.getElementById('console-input');

  async function stopAllOtherBots(exceptFolder) {
    const allKeys = Object.keys(window.appState?.botsData || {});
    for (const key of allKeys) {
      if (key !== exceptFolder) {
        await window.ipcRenderer.invoke('stop-bot', key).catch(() => null);
      }
    }
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', async () => {
      const bot = window.appState.currentBot;
      if (!bot) return alert('No bot selected.');
      toggleBtn.disabled = true;
      try {
        if (isRunning) {
          await window.ipcRenderer.invoke('stop-bot', bot);
          setRunningUI(false);
        } else {
          await stopAllOtherBots(bot);
          await window.ipcRenderer.invoke('stop-bot', bot).catch(() => null);
          const res = await window.ipcRenderer.invoke('start-bot', bot);
          if (res && res.success) {
            setRunningUI(true);
          } else {
            setRunningUI(false);
            alert('Failed to start bot: ' + (res?.error || 'Unknown error'));
          }
        }
      } finally {
        toggleBtn.disabled = false;
      }
    });
  }

  if (restartBtn) {
    restartBtn.addEventListener('click', async () => {
      const bot = window.appState.currentBot;
      if (!bot) return alert('No bot selected.');
      restartBtn.disabled = true;
      restartBtn.textContent = 'Restarting...';
      try {
        appendConsoleLine('[System] Restarting bot...\n', '#e5c07b');
        await stopAllOtherBots(bot);
        await window.ipcRenderer.invoke('stop-bot', bot).catch(() => null);
        setRunningUI(false);
        await new Promise((r) => setTimeout(r, 700));
        const res = await window.ipcRenderer.invoke('start-bot', bot);
        if (res && res.success) {
          setRunningUI(true);
        } else {
          setRunningUI(false);
          alert('Failed to restart bot: ' + (res?.error || 'Unknown error'));
        }
      } finally {
        restartBtn.disabled = false;
        restartBtn.textContent = 'Restart Bot';
      }
    });
  }

  if (consoleInput) {
    consoleInput.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter') {
        const cmd = consoleInput.value.trim();
        if (!cmd || !window.appState.currentBot) return;
        appendConsoleLine(`> ${cmd}`, '#ffffff');
        await window.ipcRenderer.invoke('console-command', { folderName: window.appState.currentBot, command: cmd });
        consoleInput.value = '';
      }
    });
  }

  ipcRenderer.on('bot-log', (event, { folderName, type, data }) => {
    if (folderName === window.appState.currentBot) {
      const color = type === 'stderr' ? '#e06c75' : '#abb2bf';
      appendConsoleLine(data, color);
    }
  });

  ipcRenderer.on('bot-error', (event, { folderName, error }) => {
    if (folderName !== window.appState.currentBot) return;
    const warn = String((error && error.type) || '').toUpperCase() === 'REST';
    studioErrors.push({ error, warn });
    if (studioErrors.length > 100) studioErrors.shift();
    renderErrorCards();
    appendConsoleLine(`[STUDIO_ERR] ${(error && error.type) || ''} ${(error && error.sourceName) || ''} ${(error && error.code) || ''}`.trim() + '\n', '#f87171');
  });

  document.querySelectorAll('[data-console-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      consoleFilter = btn.getAttribute('data-console-filter') || 'all';
      document.querySelectorAll('[data-console-filter]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderErrorCards();
    });
  });
  document.getElementById('console-clear-errors')?.addEventListener('click', () => {
    studioErrors = [];
    renderErrorCards();
  });
  renderErrorCards();

  ipcRenderer.on('bot-stopped', (event, { folderName, code }) => {
    if (folderName === window.appState.currentBot) {
      setRunningUI(false);
      if (statusBadge) {
        statusBadge.textContent = 'Offline';
        statusBadge.className = 'badge badge-secondary';
      }
      appendConsoleLine(`[Bot process exited with code ${code}]`, '#e5c07b');
    }
  });
});

function appendConsoleLine(text, color = '#abb2bf') {
  const consoleOutput = document.getElementById('console-output');
  if (!consoleOutput) return;
  const div = document.createElement('div');
  div.style.color = color;
  div.style.fontFamily = 'monospace';
  div.style.whiteSpace = 'pre-wrap';
  div.textContent = text;
  consoleOutput.appendChild(div);
  consoleOutput.scrollTop = consoleOutput.scrollHeight;
}
