const { ipcMain, app, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { spawn, execSync } = require('child_process');

// Hardcoded GitHub repository for auto-updates
const REPO = 'West-Development/Discord-Bot-Studio';
const USER_AGENT = 'Discord-Bot-Studio';

function httpGet(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: 'GET', headers: { 'User-Agent': USER_AGENT, ...headers } }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ statusCode: res.statusCode, body, headers: res.headers }));
    });
    req.on('error', reject);
    req.end();
  });
}

function stripV(tag) {
  return String(tag || '').trim().replace(/^v/i, '');
}

// Returns 1 if a is newer than b, -1 if older, 0 if equal
function compareVersions(a, b) {
  const pa = stripV(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = stripV(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

// Stream-download a URL (following 301/302/307/308 redirects) with progress callbacks
function downloadFile(url, destPath, onProgress, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error('Too many redirects'));
    const req = https.request(url, { method: 'GET', headers: { 'User-Agent': USER_AGENT } }, (res) => {
      const status = res.statusCode;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        return resolve(downloadFile(res.headers.location, destPath, onProgress, redirects + 1));
      }
      if (status !== 200) {
        res.resume();
        return reject(new Error(`Download failed: HTTP ${status}`));
      }
      const total = parseInt(res.headers['content-length'] || '0', 10);
      let received = 0;
      const file = fs.createWriteStream(destPath);
      res.on('data', (chunk) => {
        received += chunk.length;
        if (onProgress) {
          const percent = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
          onProgress({ percent, transferred: received, total });
        }
      });
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve(destPath)));
      file.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}

function setupUpdaterIpc(baseDir) {
  ipcMain.removeAllListeners('updater:check');
  ipcMain.removeAllListeners('updater:download-and-install');

  ipcMain.handle('updater:check', async () => {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(baseDir, 'package.json'), 'utf8'));
      const currentVersion = stripV(pkg.version) || '0.0.0';
      const res = await httpGet(`https://api.github.com/repos/${REPO}/releases/latest`);
      if (res.statusCode !== 200) return { success: false, error: `GitHub API ${res.statusCode}` };
      const data = JSON.parse(res.body);
      const latestVersion = stripV(data.tag_name);
      const updateAvailable = !!latestVersion && compareVersions(latestVersion, currentVersion) > 0;
      const exeAsset = (data.assets || []).find((a) => /\.exe$/i.test(a.name)) || null;
      return {
        success: true,
        repo: REPO,
        updateAvailable,
        currentVersion,
        latestVersion,
        exeUrl: exeAsset ? exeAsset.browser_download_url : '',
        releaseUrl: data.html_url || `https://github.com/${REPO}/releases`,
        notes: data.body || ''
      };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('updater:download-and-install', async (event) => {
    try {
      const res = await httpGet(`https://api.github.com/repos/${REPO}/releases/latest`);
      if (res.statusCode !== 200) return { success: false, error: `GitHub API ${res.statusCode}` };
      const data = JSON.parse(res.body);
      const latestVersion = stripV(data.tag_name);
      const releaseUrl = data.html_url || `https://github.com/${REPO}/releases`;
      const exeAsset = (data.assets || []).find((a) => /\.exe$/i.test(a.name)) || null;

      if (!exeAsset || !exeAsset.browser_download_url) {
        return { success: false, error: 'No .exe installer asset attached to this GitHub release.' };
      }

      const destPath = path.join(os.tmpdir(), `Discord-Bot-Studio-Setup-${latestVersion}.exe`);
      let lastPct = -1;
      await downloadFile(exeAsset.browser_download_url, destPath, (p) => {
        if (p.percent !== lastPct) {
          lastPct = p.percent;
          try { event.sender.send('updater:progress', { percent: p.percent, transferred: p.transferred, total: p.total, latestVersion }); } catch (_) {}
        }
      });

      // Verify the installer downloaded correctly
      if (!fs.existsSync(destPath) || fs.statSync(destPath).size < 1024 * 1024) {
        return { success: false, error: 'Downloaded installer is missing or smaller than 1 MB.' };
      }

      try { event.sender.send('updater:progress', { percent: 100, transferred: fs.statSync(destPath).size, total: fs.statSync(destPath).size, latestVersion }); } catch (_) {}

      // Launch the NSIS installer silently and quit so it can replace the app
      try {
        const child = spawn(destPath, ['/S'], { detached: true, stdio: 'ignore' });
        child.unref();
      } catch (e) {
        return { success: false, error: 'Failed to launch installer: ' + e.message };
      }

      setTimeout(() => { try { app.quit(); } catch (_) {} }, 600);
      return { success: true, latestVersion, exePath: destPath };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // Legacy .zip Base/ updater (kept for compatibility)
  ipcMain.removeAllListeners('updater:apply');
  ipcMain.handle('updater:apply', async () => {
    try {
      const res = await httpGet(`https://api.github.com/repos/${REPO}/releases/latest`);
      if (res.statusCode !== 200) return { success: false, error: `GitHub API ${res.statusCode}` };
      const data = JSON.parse(res.body);
      const zipAsset = (data.assets || []).find((a) => /\.zip$/i.test(a.name));
      if (!zipAsset) return { success: false, error: 'No .zip asset in latest release' };

      const tmpDir = path.join(baseDir, '.update_tmp_' + Date.now());
      const zipPath = path.join(tmpDir, 'release.zip');
      fs.mkdirSync(tmpDir, { recursive: true });

      const file = fs.createWriteStream(zipPath);
      await new Promise((resolve, reject) => {
        const req = https.request(zipAsset.browser_download_url, { method: 'GET', headers: { 'User-Agent': USER_AGENT } }, (r) => {
          r.pipe(file);
          file.on('finish', () => file.close(resolve));
        });
        req.on('error', reject);
        req.end();
      });

      const extractDir = path.join(tmpDir, 'extracted');
      execSync(`powershell -NoProfile -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${extractDir}' -Force"`);

      let baseSrc = null;
      const findBase = (dir) => {
        for (const entry of fs.readdirSync(dir)) {
          const full = path.join(dir, entry);
          if (fs.statSync(full).isDirectory()) {
            if (entry === 'Base') { baseSrc = full; return; }
            findBase(full);
          }
        }
      };
      findBase(extractDir);
      if (!baseSrc) throw new Error('Base/ folder not found in release archive');

      const targetBase = path.join(baseDir, 'Base');
      const copyRecursive = (src, dest) => {
        fs.mkdirSync(dest, { recursive: true });
        for (const entry of fs.readdirSync(src)) {
          const s = path.join(src, entry);
          const d = path.join(dest, entry);
          if (fs.statSync(s).isDirectory()) copyRecursive(s, d);
          else fs.copyFileSync(s, d);
        }
      };
      copyRecursive(baseSrc, targetBase);

      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
      return { success: true, version: stripV(data.tag_name) };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });
}

module.exports = { setupUpdaterIpc };