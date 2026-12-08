const { ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

function slugify(name) {
  return String(name || 'item').toLowerCase().replace(/[^a-z0-9_-]/g, '_').replace(/^_+|_+$/g, '') || 'item';
}

function setupLibraryIpc(baseDir) {
  const ownedFile = (botId) => path.join(baseDir, 'Projects', botId, 'data', 'library_owned.json');

  function readOwned(botId) {
    try {
      const f = ownedFile(botId);
      if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
    } catch (_) {}
    return {};
  }
  function writeOwned(botId, obj) {
    const dir = path.join(baseDir, 'Projects', botId, 'data');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(ownedFile(botId), JSON.stringify(obj, null, 2));
  }

  // Build a set of installed library slugs for the active bot by scanning
  // data/commands.json + data/events.json. Entries keep their libraryId across
  // edits/renames, so owned state survives; deleting an entry drops it here.
  function readInstalledSlugs(botId) {
    const set = new Set();
    if (!botId) return set;
    let foundJson = false;
    for (const file of ['commands.json', 'events.json']) {
      const p = path.join(baseDir, 'Projects', botId, 'data', file);
      if (!fs.existsSync(p)) continue;
      foundJson = true;
      try {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
        const list = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
        for (const d of list) {
          if (!d || typeof d !== 'object') continue;
          if (d.libraryId) set.add(String(d.libraryId));
          if (d.name) set.add(slugify(d.name));
        }
      } catch (_) {}
    }
    // Fallback: compiled .js files (only when no JSON data exists at all)
    if (!foundJson) {
      for (const sub of ['commands', 'events']) {
        const dir = path.join(baseDir, 'Projects', botId, sub);
        if (!fs.existsSync(dir)) continue;
        for (const file of fs.readdirSync(dir)) {
          if (file.toLowerCase().endsWith('.js')) set.add(file.replace(/\.js$/i, ''));
        }
      }
    }
    return set;
  }

  // Mirror owned/ to match the active bot's real installed set: write missing
  // copies and delete stale ones so the Owned badge is always accurate.
  function reconcileOwned(items, installed) {
    ensureLibraryDirs();
    const ownedDir = path.join(libraryRoot(), 'owned');
    const keep = new Set();
    for (const it of items) {
      if (installed.has(it.slug) || installed.has(it.id)) keep.add(it.slug);
    }
    for (const it of items) {
      if (!keep.has(it.slug)) continue;
      const f = path.join(ownedDir, `${it.slug}.json`);
      if (!fs.existsSync(f)) {
        try { fs.writeFileSync(f, JSON.stringify({ ...it, libraryId: it.slug, owned: true }, null, 2)); } catch (_) {}
      }
    }
    if (fs.existsSync(ownedDir)) {
      for (const file of fs.readdirSync(ownedDir)) {
        if (!file.toLowerCase().endsWith('.json')) continue;
        const s = file.replace(/\.json$/i, '');
        if (!keep.has(s)) { try { fs.unlinkSync(path.join(ownedDir, file)); } catch (_) {} }
      }
    }
  }

  ipcMain.handle('library:list', async (event, { botId } = {}) => {
    try {
      const custom = loadLibraryDir();
      const installed = readInstalledSlugs(botId);
      const seen = new Set();
      const catalog = [];
      for (const it of custom) {
        // Dedupe by slug so the owned/ mirror never shows as a duplicate card
        if (seen.has(it.slug)) continue;
        seen.add(it.slug);
        const isOwned = installed.has(it.slug) || installed.has(it.id);
        catalog.push({ ...it, owned: isOwned, installed: isOwned });
      }
      reconcileOwned(custom, installed);
      return { success: true, items: catalog, owned: installed };
    } catch (e) {
      return { success: false, error: e.message, items: [] };
    }
  });

  ipcMain.handle('library:install', async (event, { botId, itemId } = {}) => {
    try {
      if (!botId) return { success: false, error: 'No active bot' };
      const all = loadLibraryDir();
      const item = all.find((i) => i.id === itemId);
      if (!item) return { success: false, error: 'Library item not found' };
      if (!Array.isArray(item.actions)) return { success: false, error: 'Item has no actions' };

      const cleanActions = stripEmptyKeys(item.actions);
      const isEvent = item.kind === 'event';
      const slug = item.slug || slugify(item.name);

      // 1. Save into Structures vault
      const structDir = path.join(baseDir, 'Projects', botId, 'resources', 'structures', isEvent ? 'events' : 'commands');
      if (!fs.existsSync(structDir)) fs.mkdirSync(structDir, { recursive: true });
      fs.writeFileSync(path.join(structDir, `${slug}.json`), JSON.stringify({ name: item.name, actions: cleanActions }, null, 2));

      // 2. Add to active Commands/Events data
      const dataDir = path.join(baseDir, 'Projects', botId, 'data');
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const dataFile = path.join(dataDir, isEvent ? 'events.json' : 'commands.json');
      let arr = [];
      if (fs.existsSync(dataFile)) {
        try { const p = JSON.parse(fs.readFileSync(dataFile, 'utf8')); arr = Array.isArray(p) ? p : Object.values(p || {}); } catch (_) {}
      }
      arr.push({ name: item.name, description: item.description || '', libraryId: slug, actions: cleanActions });
      fs.writeFileSync(dataFile, JSON.stringify(arr, null, 2));

      // 3. Compile immediately
      const compilerPath = path.join(baseDir, 'Base', 'resources', 'blueprints', 'compiler.js');
      if (fs.existsSync(compilerPath)) {
        delete require.cache[require.resolve(compilerPath)];
        const { compileCommandToJS, compileEventToJS } = require(compilerPath);
        const outDir = path.join(baseDir, 'Projects', botId, isEvent ? 'events' : 'commands');
        if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
        const code = isEvent ? compileEventToJS({ name: item.name, actions: cleanActions }) : compileCommandToJS({ name: item.name, description: item.description, actions: cleanActions });
        fs.writeFileSync(path.join(outDir, `${slug}.js`), code);
      }

      // 4. Mirror into electron/library/owned/<slug>.json
      ensureLibraryDirs();
      const ownedPath = path.join(libraryRoot(), 'owned', `${slug}.json`);
      try { fs.writeFileSync(ownedPath, JSON.stringify({ ...item, libraryId: slug, owned: true }, null, 2)); } catch (_) {}

      return { success: true, name: item.name, libraryId: slug };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });
}

function libraryRoot() {
  return path.join(__dirname, '..', 'library');
}

function ensureLibraryDirs() {
  const root = libraryRoot();
  for (const sub of ['commands', 'events', 'plugins', 'owned', 'all']) {
    const d = path.join(root, sub);
    if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  }
}

function parseItemFile(file, category, type, owned) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const arr = Array.isArray(raw) ? raw : [raw];
    return arr.map((r) => ({
      id: r.id || `${slugify(r.name)}_${category}`,
      slug: r.slug || slugify(r.name),
      name: r.name || 'Untitled',
      description: r.description || '',
      kind: r.type || type,
      category: r.category || category,
      tags: r.tag ? [r.tag] : (Array.isArray(r.tags) && r.tags.length ? r.tags : ['Developer']),
      actions: Array.isArray(r.actions) ? r.actions : [],
      owned: owned || !!r.owned
    }));
  } catch (_) {
    return [];
  }
}

function loadLibraryDir() {
  ensureLibraryDirs();
  const root = libraryRoot();
  let items = [];
  const groups = [
    ['commands', 'commands', 'command'],
    ['events', 'events', 'event'],
    ['plugins', 'plugins', 'plugin']
  ];
  for (const [sub, cat, type] of groups) {
    const dir = path.join(root, sub);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (!file.toLowerCase().endsWith('.json')) continue;
      items = items.concat(parseItemFile(path.join(dir, file), cat, type, false));
    }
  }
  const ownedDir = path.join(root, 'owned');
  if (fs.existsSync(ownedDir)) {
    for (const file of fs.readdirSync(ownedDir)) {
      if (!file.toLowerCase().endsWith('.json')) continue;
      items = items.concat(parseItemFile(path.join(ownedDir, file), 'owned', 'command', true));
    }
  }
  const allDir = path.join(root, 'all');
  if (fs.existsSync(allDir)) {
    for (const file of fs.readdirSync(allDir)) {
      if (!file.toLowerCase().endsWith('.json')) continue;
      items = items.concat(parseItemFile(path.join(allDir, file), 'all', 'command', false));
    }
  }
  return items;
}

function stripEmptyKeys(actions) {
  return (actions || []).map((a) => {
    const data = {};
    for (const [k, v] of Object.entries(a.data || {})) {
      if (v === '' || v === null || v === undefined) continue;
      data[k] = v;
    }
    return { ...a, data };
  });
}

function loadCustom(baseDir) {
  return loadLibraryDir();
}

module.exports = { setupLibraryIpc };