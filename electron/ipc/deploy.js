const { ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

const UPLOAD_ENTRIES = ['index.js', 'package.json', 'project.json', 'config', 'commands', 'events', 'resources', 'public', 'data'];
const EXCLUDE_FILES = new Set(['.profile-cache.json']);

function loadSftpClient() {
  try {
    return require('ssh2-sftp-client');
  } catch (e) {
    const err = new Error("ssh2-sftp-client is not installed. Run \"npm install ssh2-sftp-client\" in the app folder, then restart.");
    err.code = 'MISSING_DEP';
    throw err;
  }
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function collectFiles(baseDir, rel, out) {
  const abs = path.join(baseDir, rel);
  if (!fs.existsSync(abs)) return;
  const stat = fs.lstatSync(abs);
  if (stat.isDirectory()) {
    for (const child of fs.readdirSync(abs)) {
      if (child === 'node_modules' || EXCLUDE_FILES.has(child)) continue;
      collectFiles(baseDir, path.join(rel, child), out);
    }
  } else {
    if (EXCLUDE_FILES.has(path.basename(rel))) return;
    out.push(rel);
  }
}

function buildUploadList(botDir, includeData) {
  const entries = UPLOAD_ENTRIES.filter((e) => includeData || e !== 'data');
  const files = [];
  for (const entry of entries) {
    if (!fs.existsSync(path.join(botDir, entry))) continue;
    collectFiles(botDir, entry, files);
  }
  return files;
}

function parseHostAddress(host, port) {
  let raw = String(host || '').trim();
  let parsedPort = Number(port) || 22;

  const schemeMatch = raw.match(/^[a-z][a-z0-9+.-]*:\/\//i);
  if (schemeMatch) raw = raw.slice(schemeMatch[0].length);

  raw = raw.split('/')[0];
  const atIdx = raw.lastIndexOf('@');
  if (atIdx >= 0) raw = raw.slice(atIdx + 1);

  let cleanHost = raw;
  const colonIdx = raw.lastIndexOf(':');
  if (colonIdx > -1 && /^\d+$/.test(raw.slice(colonIdx + 1))) {
    cleanHost = raw.slice(0, colonIdx);
    parsedPort = Number(raw.slice(colonIdx + 1));
  }

  return { host: cleanHost, port: parsedPort };
}

async function connectClient(cfg) {
  const Client = loadSftpClient();
  const sftp = new Client();
  const { host, port } = parseHostAddress(cfg.host, cfg.port);
  await sftp.connect({
    host,
    port,
    username: cfg.username,
    password: cfg.password
  });
  return sftp;
}

function normalizeRemoteRoot(remotePath) {
  let root = (remotePath || '/').trim() || '/';
  if (!root.startsWith('/')) root = '/' + root;
  return root.replace(/\/+$/, '') || '/';
}

async function uploadAll(sftp, botDir, remoteRoot, opts, log) {
  const files = buildUploadList(botDir, opts.includeData !== false);
  const root = normalizeRemoteRoot(remoteRoot);

  if (opts.clean) {
    for (const dir of ['commands', 'events']) {
      const remoteDir = (root === '/' ? '' : root) + '/' + dir;
      try {
        await sftp.delete(remoteDir, true);
        log(`[Clean] Removed old ${dir}/`);
      } catch (_) {
        log(`[Clean] No existing ${dir}/ to remove`);
      }
    }
  }

  let count = 0;
  for (const rel of files) {
    const local = path.join(botDir, rel);
    const remote = (root === '/' ? '' : root) + '/' + toPosix(rel);
    const remoteDir = path.posix.dirname(remote);
    try {
      await sftp.mkdir(remoteDir, true);
    } catch (_) {}
    await sftp.fastPut(local, remote);
    log(`[Upload] ${toPosix(rel)} -> ${remote}`);
    count++;
  }
  log(`[Done] Uploaded ${count} file(s) to ${root}`);
  return count;
}

async function runTest(baseDir, botId) {
  let sftp = null;
  try {
    const cfg = await getDeployConfig(baseDir, botId);
    if (!cfg.host || !cfg.username) return { success: false, error: 'Host config missing. Save Host Config in Settings first.' };
    const parsed = parseHostAddress(cfg.host, cfg.port);
    sftp = await connectClient(cfg);
    await sftp.end();
    return { success: true, message: `SFTP connection successful! (${parsed.host}:${parsed.port})` };
  } catch (e) {
    try { if (sftp) await sftp.end(); } catch (_) {}
    return { success: false, error: e.message };
  }
}

async function runDeploy(baseDir, botId, includeData, clean, sender) {
  let sftp = null;
  const logs = [];
  const log = (line) => {
    logs.push(line);
    try { if (sender) sender.send('deploy-log', { botId, line }); } catch (_) {}
  };
  try {
    const cfg = await getDeployConfig(baseDir, botId);
    if (!cfg.host || !cfg.username) return { success: false, error: 'Host config missing. Save Host Config in Settings first.', logs };
    const botDir = path.join(baseDir, 'Projects', botId);
    if (!fs.existsSync(botDir)) return { success: false, error: 'Bot project not found', logs };

    const parsed = parseHostAddress(cfg.host, cfg.port);
    log(`[Start] Connecting to ${parsed.host}:${parsed.port} ...`);
    sftp = await connectClient(cfg);
    log('[Start] Connected. Beginning upload...');

    const opts = { clean: Boolean(clean), includeData: includeData !== false };

    await uploadAll(sftp, botDir, cfg.remotePath, opts, log);
    try { await sftp.end(); } catch (_) {}
    return { success: true, logs };
  } catch (e) {
    try { if (sftp) await sftp.end(); } catch (_) {}
    log(`[Error] ${e.message}`);
    return { success: false, error: e.message, logs };
  }
}

function setupDeployIpc(baseDir) {
  ipcMain.handle('deploy:test', async (event, { botId }) => runTest(baseDir, botId));
  ipcMain.handle('deploy:test-sftp', async (event, { botId }) => runTest(baseDir, botId));

  ipcMain.handle('deploy:run', async (event, { botId, includeData, clean }) =>
    runDeploy(baseDir, botId, includeData, clean, event.sender));
  ipcMain.handle('deploy:push-bot', async (event, { botId, includeData, clean }) =>
    runDeploy(baseDir, botId, includeData, clean, event.sender));
}

function getDeployConfig(baseDir, botId) {
  return new Promise((resolve) => {
    try {
      const cfgPath = path.join(baseDir, 'Projects', botId, 'config', 'bot.js');
      if (!fs.existsSync(cfgPath)) return resolve({});
      delete require.cache[require.resolve(cfgPath)];
      const loaded = require(cfgPath) || {};
      const d = loaded.deploy || {};
      resolve({
        provider: d.provider || 'Custom SFTP',
        host: d.host || '',
        port: d.port || 22,
        username: d.username || '',
        password: d.password || '',
        remotePath: d.remotePath || '/'
      });
    } catch (_) {
      resolve({});
    }
  });
}

module.exports = { setupDeployIpc };