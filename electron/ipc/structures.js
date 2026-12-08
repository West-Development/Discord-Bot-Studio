const { ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

function slugify(name) {
  return String(name || 'structure').toLowerCase().replace(/[^a-z0-9_-]/g, '_').replace(/^_+|_+$/g, '') || 'structure';
}

function structuresRoot(baseDir, botId) {
  return path.join(baseDir, 'Projects', botId, 'resources', 'structures');
}

function kindDir(baseDir, botId, kind) {
  return path.join(structuresRoot(baseDir, botId), kind === 'event' ? 'events' : 'commands');
}

function ensureDirs(baseDir, botId) {
  const cmdDir = kindDir(baseDir, botId, 'command');
  const evtDir = kindDir(baseDir, botId, 'event');
  if (!fs.existsSync(cmdDir)) fs.mkdirSync(cmdDir, { recursive: true });
  if (!fs.existsSync(evtDir)) fs.mkdirSync(evtDir, { recursive: true });
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (_) {
    return null;
  }
}

function listKind(baseDir, botId, kind) {
  const dir = kindDir(baseDir, botId, kind);
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const file of fs.readdirSync(dir)) {
    if (!file.toLowerCase().endsWith('.json')) continue;
    const slug = file.replace(/\.json$/i, '');
    let data = readJson(path.join(dir, file));
    if (!data) continue;
    // A bare array of actions is a valid blueprint — wrap it so it renders & imports
    if (Array.isArray(data)) data = { name: slug, actions: data };
    out.push({ kind, slug, name: data.name || slug, data });
  }
  return out;
}

function botDataFile(baseDir, botId, kind) {
  return path.join(baseDir, 'Projects', botId, 'data', kind === 'event' ? 'events.json' : 'commands.json');
}

function readBotData(baseDir, botId, kind) {
  const file = botDataFile(baseDir, botId, kind);
  if (!fs.existsSync(file)) return [];
  const parsed = readJson(file);
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') return Object.values(parsed);
  return [];
}

function compileBot(baseDir, botId, kind) {
  const compilerPath = path.join(baseDir, 'Base', 'resources', 'blueprints', 'compiler.js');
  if (!fs.existsSync(compilerPath)) return;
  delete require.cache[require.resolve(compilerPath)];
  const { compileCommandToJS, compileEventToJS } = require(compilerPath);
  const outDir = path.join(baseDir, 'Projects', botId, kind === 'event' ? 'events' : 'commands');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const data = readBotData(baseDir, botId, kind);
  const keep = new Set();
  for (const item of data) {
    const safeName = (item.name || 'unnamed').replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `${safeName}.js`;
    keep.add(fileName);
    const code = kind === 'event' ? compileEventToJS(item) : compileCommandToJS(item);
    fs.writeFileSync(path.join(outDir, fileName), code);
  }
  for (const f of fs.readdirSync(outDir)) {
    if (f.endsWith('.js') && !keep.has(f)) {
      try { fs.unlinkSync(path.join(outDir, f)); } catch (_) {}
    }
  }
}

function setupStructuresIpc(baseDir) {
  ipcMain.handle('structures:list', async (event, payload) => {
    try {
      const botId = typeof payload === 'string' ? payload : payload?.botId;
      if (!botId) return { success: false, error: 'No active bot', commands: [], events: [] };
      ensureDirs(baseDir, botId);
      return {
        success: true,
        commands: listKind(baseDir, botId, 'command'),
        events: listKind(baseDir, botId, 'event')
      };
    } catch (e) {
      return { success: false, error: e.message, commands: [], events: [] };
    }
  });

  ipcMain.handle('structures:save-from-bot', async (event, payload) => {
    try {
      const { botId, kind, name } = payload || {};
      if (!botId) return { success: false, error: 'No active bot' };
      const type = kind === 'event' ? 'event' : 'command';

      // Prefer the full command/event object passed directly from the open editor
      let item = payload.itemData || payload.data || payload.obj || null;

      if (!item || typeof item !== 'object') {
        const data = readBotData(baseDir, botId, type);
        item = data.find((d) => String(d.name) === String(name)) || data.find((d) => slugify(d.name) === slugify(name));
      }

      if (!item || typeof item !== 'object' || !Array.isArray(item.actions)) {
        return { success: false, error: 'Command/Event data is empty or not saved yet.' };
      }

      ensureDirs(baseDir, botId);
      const slug = slugify(item.name || name);
      const outPath = path.join(kindDir(baseDir, botId, type), `${slug}.json`);
      fs.writeFileSync(outPath, JSON.stringify(item, null, 2), 'utf8');

      if (!fs.existsSync(outPath) || fs.statSync(outPath).size <= 10) {
        return { success: false, error: 'Command/Event data is empty or not saved yet.' };
      }

      return { success: true, filePath: outPath, slug, name: item.name };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('structures:import-to-bot', async (event, { botId, kind, slug }) => {
    try {
      if (!botId) return { success: false, error: 'No active bot' };
      const k = kind === 'event' ? 'event' : 'command';
      const dir = kindDir(baseDir, botId, k);
      const wanted = slugify(slug);

      // Resolve the file: exact <slug>.json first, then scan for a slug/filename match
      let file = path.join(dir, `${slug}.json`);
      if (!fs.existsSync(file)) {
        file = null;
        if (fs.existsSync(dir)) {
          for (const f of fs.readdirSync(dir)) {
            if (!f.toLowerCase().endsWith('.json')) continue;
            const fSlug = slugify(f.replace(/\.json$/i, ''));
            const data = readJson(path.join(dir, f)) || {};
            const dSlug = slugify(data.name || '');
            if (fSlug === wanted || dSlug === wanted) { file = path.join(dir, f); break; }
          }
        }
      }
      if (!file || !fs.existsSync(file)) return { success: false, error: 'Structure file missing' };
      let data = readJson(file);
      if (Array.isArray(data)) data = { name: slug, actions: data };
      if (!data || !Array.isArray(data.actions)) return { success: false, error: 'Command/Event data is empty or not saved yet.' };

      const dataFile = botDataFile(baseDir, botId, k);
      let arr = readBotData(baseDir, botId, k);
      const idx = arr.findIndex((d) => String(d.name) === String(data.name));
      if (idx >= 0) arr[idx] = data;
      else arr.push(data);
      fs.mkdirSync(path.dirname(dataFile), { recursive: true });
      fs.writeFileSync(dataFile, JSON.stringify(arr, null, 2), 'utf8');

      compileBot(baseDir, botId, k);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('structures:rename', async (event, { botId, kind, slug, newName }) => {
    try {
      if (!botId) return { success: false, error: 'No active bot' };
      const k = kind === 'event' ? 'event' : 'command';
      const dir = kindDir(baseDir, botId, k);
      const oldFile = path.join(dir, `${slug}.json`);
      if (!fs.existsSync(oldFile)) return { success: false, error: 'Structure file missing' };
      const data = readJson(oldFile) || {};
      data.name = newName;
      const newSlug = slugify(newName);
      const newFile = path.join(dir, `${newSlug}.json`);
      fs.writeFileSync(newFile, JSON.stringify(data, null, 2), 'utf8');
      if (oldFile !== newFile) {
        try { fs.unlinkSync(oldFile); } catch (_) {}
      }
      return { success: true, slug: newSlug };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('structures:update', async (event, { botId, kind, slug, data }) => {
    try {
      if (!botId) return { success: false, error: 'No active bot' };
      const k = kind === 'event' ? 'event' : 'command';
      const file = path.join(kindDir(baseDir, botId, k), `${slug}.json`);
      const obj = typeof data === 'string' ? JSON.parse(data) : data;
      fs.writeFileSync(file, JSON.stringify(obj, null, 2), 'utf8');
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('structures:delete', async (event, { botId, kind, slug }) => {
    try {
      if (!botId) return { success: false, error: 'No active bot' };
      const k = kind === 'event' ? 'event' : 'command';
      const file = path.join(kindDir(baseDir, botId, k), `${slug}.json`);
      if (fs.existsSync(file)) fs.unlinkSync(file);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });
}

module.exports = { setupStructuresIpc };