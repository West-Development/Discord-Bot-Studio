const { ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

function setupDatabaseIpc(baseDir) {
  const projectsDir = path.join(baseDir, 'Projects');

  function getBotDir(botId) {
    return path.join(projectsDir, botId);
  }

  function getBotConfig(botId) {
    const cfgPath = path.join(getBotDir(botId), 'config', 'bot.js');
    if (fs.existsSync(cfgPath)) {
      try {
        delete require.cache[require.resolve(cfgPath)];
        return require(cfgPath) || {};
      } catch (_) {}
    }
    return {};
  }

  function getDatabaseFilePath(botId) {
    return path.join(getBotDir(botId), 'data', 'database.json');
  }

  function getActiveDatabaseInfo(botId) {
    const cfg = getBotConfig(botId);
    const dbCfg = cfg.database || {};

    if (!dbCfg.enabled && dbCfg.type !== 'json') {
      const pretty = dbCfg.type.charAt(0).toUpperCase() + dbCfg.type.slice(1);
      return { type: dbCfg.type, badge: 'Off', label: `Off (Using Local JSON Fallback)`, uri: '', enabled: false };
    }

    if (dbCfg.type === 'json') {
      return { type: 'json', badge: 'Local JSON', label: 'Local JSON (data/database.json)', uri: 'data/database.json', enabled: true };
    }

    const dbType = String(dbCfg.type || '').toLowerCase();
    const pretty = dbType.charAt(0).toUpperCase() + dbType.slice(1);
    const host = dbCfg.host || '127.0.0.1';
    const port = Number(dbCfg.port) || (dbType === 'postgresql' ? 5432 : dbType === 'mongodb' ? 27017 : 3306);
    const name = dbCfg.name || (dbType === 'mongodb' ? 'discordbot' : '');
    const uri = dbCfg.uri || `mongodb://${host}:${port}/${name}`;
    const isLocal = /^(localhost|127\.0\.0\.1|::1)$/.test(host) || dbType === 'sqlite' || /^mongodb:\/\/(localhost|127\.0\.0\.1|::1)/.test(uri);
    const badge = dbType === 'sqlite' ? `Local SQLite` : isLocal ? `Localhost ${pretty}` : `Web ${pretty}`;
    const label = dbType === 'sqlite' ? 'Local SQLite (data/database.sqlite)' : `${host}:${port}/${name}`;

    return { type: dbType, badge, label, uri, enabled: dbCfg.enabled === true };
  }

  function loadJsonDb(botId) {
    const dbPath = getDatabaseFilePath(botId);
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(dbPath)) {
      fs.writeFileSync(dbPath, '{}', 'utf8');
      return {};
    }
    try {
      const raw = fs.readFileSync(dbPath, 'utf8');
      return JSON.parse(raw || '{}');
    } catch (_) { return {}; }
  }

  function saveJsonDb(botId, data) {
    const dbPath = getDatabaseFilePath(botId);
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
  }

  async function getSqlRowCount(dbCfg, tableName) {
    const dbType = String(dbCfg.type || 'json').toLowerCase();
    try {
      if (dbType === 'mysql') {
        const mysql = require('mysql2/promise');
        const conn = dbCfg.uri
          ? await mysql.createConnection(dbCfg.uri)
          : await mysql.createConnection({
            host: dbCfg.host || '127.0.0.1',
            port: Number(dbCfg.port) || 3306,
            user: dbCfg.user || 'root',
            password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
        const [[row]] = await conn.execute(`SELECT COUNT(*) as cnt FROM \`${tableName}\``);
        await conn.end();
        return row.cnt;
      } else if (dbType === 'postgresql') {
        const { Client: PgClient } = require('pg');
        const pg = dbCfg.uri
          ? new PgClient({ connectionString: dbCfg.uri })
          : new PgClient({
            host: dbCfg.host || '127.0.0.1',
            port: Number(dbCfg.port) || 5432,
            user: dbCfg.user || 'postgres',
            password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
        await pg.connect();
        const res = await pg.query(`SELECT COUNT(*) as cnt FROM "${tableName}"`);
        await pg.end();
        return parseInt(res.rows[0].cnt, 10);
      } else if (dbType === 'sqlite') {
        const Database = require('better-sqlite3');
        const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(''), 'data', 'database.sqlite'));
        const row = db.prepare(`SELECT COUNT(*) as cnt FROM "${tableName}"`).get();
        db.close();
        return row.cnt;
      }
    } catch (err) { throw err; }
    return 0;
  }

  async function getSqlTables(dbCfg, botId) {
    const dbType = String(dbCfg.type || 'json').toLowerCase();
    try {
      if (dbType === 'mysql') {
        const mysql = require('mysql2/promise');
        const conn = dbCfg.uri
          ? await mysql.createConnection(dbCfg.uri)
          : await mysql.createConnection({
            host: dbCfg.host || '127.0.0.1',
            port: Number(dbCfg.port) || 3306,
            user: dbCfg.user || 'root',
            password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
        const [rows] = await conn.execute(`SHOW TABLES`);
        await conn.end();
        return rows.map(r => Object.values(r)[0]);
      } else if (dbType === 'postgresql') {
        const { Client: PgClient } = require('pg');
        const pg = dbCfg.uri
          ? new PgClient({ connectionString: dbCfg.uri })
          : new PgClient({
            host: dbCfg.host || '127.0.0.1',
            port: Number(dbCfg.port) || 5432,
            user: dbCfg.user || 'postgres',
            password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
        await pg.connect();
        const res = await pg.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`);
        await pg.end();
        return res.rows.map(r => r.tablename);
      } else if (dbType === 'sqlite') {
        const Database = require('better-sqlite3');
        const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
        const rows = db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all();
        db.close();
        return rows.map(r => r.name);
      }
    } catch (err) { throw err; }
    return [];
  }

  async function getMongoClient(dbCfg) {
    const { MongoClient } = require('mongodb');
    const uri = dbCfg.uri || `mongodb://${dbCfg.host || '127.0.0.1'}:${dbCfg.port || 27017}/${dbCfg.name || 'discordbot'}`;
    const client = new MongoClient(uri);
    await client.connect();
    return client;
  }

  async function getMongoTables(dbCfg) {
    const client = await getMongoClient(dbCfg);
    const db = client.db(dbCfg.name || 'discordbot');
    const collections = await db.listCollections().toArray();
    await client.close();
    return collections.map(c => c.name);
  }

  async function getMongoRowCount(dbCfg, tableName) {
    const client = await getMongoClient(dbCfg);
    const db = client.db(dbCfg.name || 'discordbot');
    const count = await db.collection(tableName).countDocuments();
    await client.close();
    return count;
  }

  async function getMongoRows(dbCfg, tableName) {
    const client = await getMongoClient(dbCfg);
    const db = client.db(dbCfg.name || 'discordbot');
    const rows = await db.collection(tableName).find().limit(500).toArray();
    await client.close();
    return rows.map(r => {
      const out = { id: String(r._id) };
      for (const [k, v] of Object.entries(r)) {
        if (k === '_id') continue;
        out[k] = v;
      }
      return out;
    });
  }

  async function mongoUpsertRow(dbCfg, tableName, rowId, rowData) {
    const client = await getMongoClient(dbCfg);
    const db = client.db(dbCfg.name || 'discordbot');
    await db.collection(tableName).updateOne({ _id: rowId }, { $set: rowData }, { upsert: true });
    await client.close();
  }

  async function mongoDeleteRow(dbCfg, tableName, rowId) {
    const client = await getMongoClient(dbCfg);
    const db = client.db(dbCfg.name || 'discordbot');
    await db.collection(tableName).deleteOne({ _id: rowId });
    await client.close();
  }

  ipcMain.handle('db:get-connection-info', async (event, { botId }) => {
    try {
      return getActiveDatabaseInfo(botId);
    } catch (e) {
      return { type: 'json', label: 'Local JSON (data/database.json)', uri: 'data/database.json', enabled: false, error: e.message };
    }
  });

  ipcMain.handle('db:get-tables', async (event, { botId }) => {
    try {
      const cfg = getBotConfig(botId);
      const dbCfg = cfg.database || {};
      if (dbCfg.enabled && dbCfg.type && dbCfg.type !== 'json') {
        const dbType = String(dbCfg.type || 'json').toLowerCase();
        let tableNames;
        if (dbType === 'mongodb') {
          tableNames = await getMongoTables(dbCfg);
        } else {
          tableNames = await getSqlTables(dbCfg, botId);
        }
        const tables = {};
        for (const t of tableNames) {
          tables[t] = dbType === 'mongodb' ? { count: await getMongoRowCount(dbCfg, t) } : { count: await getSqlRowCount(dbCfg, t) };
        }
        return { success: true, tables, type: dbType };
      }
      const data = loadJsonDb(botId);
      const tables = {};
      for (const [key, val] of Object.entries(data)) {
        const count = val && typeof val === 'object' && !Array.isArray(val) ? Object.keys(val).length : 0;
        tables[key] = { count };
      }
      return { success: true, tables, type: 'json' };
    } catch (e) {
      return { success: false, error: e.message, tables: {} };
    }
  });

  async function getSqlPkColumn(dbCfg, tableName, botId) {
    const dbType = String(dbCfg.type || 'json').toLowerCase();
    try {
      if (dbType === 'mysql') {
        const mysql = require('mysql2/promise');
        const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
          host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
          user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
          database: dbCfg.name || undefined
        });
        const [rows] = await conn.execute(`SHOW COLUMNS FROM \`${tableName}\``);
        await conn.end();
        const pk = rows.find(r => String(r.Key).toUpperCase() === 'PRI');
        if (pk) return pk.Field;
        return rows.length > 0 ? rows[0].Field : 'id';
      } else if (dbType === 'postgresql') {
        const { Client: PgClient } = require('pg');
        const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
          host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
          user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
          database: dbCfg.name || undefined
        });
        await pg.connect();
        const res = await pg.query(`SELECT column_name FROM information_schema.columns WHERE table_name = $1 AND column_default IS NULL ORDER BY ordinal_position LIMIT 1`, [tableName]);
        await pg.end();
        if (res.rows.length > 0) return res.rows[0].column_name;
        return 'id';
      } else if (dbType === 'sqlite') {
        const Database = require('better-sqlite3');
        const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
        const rows = db.prepare(`PRAGMA table_info("${tableName}")`).all();
        db.close();
        const pk = rows.find(r => r.pk > 0);
        if (pk) return pk.name;
        return rows.length > 0 ? rows[0].name : 'id';
      }
    } catch (_) {}
    return 'id';
  }

  async function getSqlColumns(dbCfg, tableName, botId) {
    const dbType = String(dbCfg.type || 'json').toLowerCase();
    try {
      if (dbType === 'mysql') {
        const mysql = require('mysql2/promise');
        const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
          host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
          user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
          database: dbCfg.name || undefined
        });
        const [rows] = await conn.execute(`SHOW COLUMNS FROM \`${tableName}\``);
        await conn.end();
        return rows.map(r => ({ name: r.Field, type: r.Type, key: r.Key, extra: r.Extra }));
      } else if (dbType === 'postgresql') {
        const { Client: PgClient } = require('pg');
        const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
          host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
          user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
          database: dbCfg.name || undefined
        });
        await pg.connect();
        const res = await pg.query(`SELECT column_name AS name, data_type AS type FROM information_schema.columns WHERE table_name = $1`, [tableName]);
        await pg.end();
        return res.rows.map(r => ({ name: r.name, type: r.type, key: '', extra: '' }));
      } else if (dbType === 'sqlite') {
        const Database = require('better-sqlite3');
        const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
        const rows = db.prepare(`PRAGMA table_info("${tableName}")`).all();
        db.close();
        return rows.map(r => ({ name: r.name, type: r.type, key: r.pk > 0 ? 'PRI' : '', extra: '' }));
      }
    } catch (_) {}
    return [];
  }

  ipcMain.handle('db:get-columns', async (event, { botId, tableName }) => {
    try {
      const cfg = getBotConfig(botId);
      const dbCfg = cfg.database || {};
      const dbType = String(dbCfg.type || 'json').toLowerCase();

      if (dbType === 'mongodb') {
        const client = await getMongoClient(dbCfg);
        const db = client.db(dbCfg.name || 'discordbot');
        const rows = await db.collection(tableName).find().limit(500).toArray();
        await client.close();
        const keys = new Set();
        for (const r of rows) {
          for (const k of Object.keys(r)) {
            if (k !== '_id') keys.add(k);
          }
        }
        return { success: true, columns: [...keys].map(k => ({ name: k, type: '', key: '', extra: '' })) };
      }

      if (dbCfg.enabled && dbCfg.type && dbCfg.type !== 'json') {
        const columns = await getSqlColumns(dbCfg, tableName, botId);
        return { success: true, columns };
      }

      const data = loadJsonDb(botId);
      const table = data[tableName];
      const keys = new Set();
      if (table && typeof table === 'object') {
        for (const [key, val] of Object.entries(table)) {
          if (key !== 'id') keys.add(key);
          if (val && typeof val === 'object') {
            for (const k of Object.keys(val)) keys.add(k);
          }
        }
      }
      // Fall back to stored _schema for empty tables
      if (keys.size === 0 && data._schema && data._schema[tableName]) {
        for (const k of Object.keys(data._schema[tableName])) keys.add(k);
      }
      if (keys.size === 0) keys.add('value');
      return { success: true, columns: [...keys].map(k => ({ name: k, type: '', key: '', extra: '' })) };
    } catch (e) {
      return { success: false, error: e.message, columns: [] };
    }
  });

  ipcMain.handle('db:create-table', async (event, { botId, tableName, columns }) => {
    try {
      const cfg = getBotConfig(botId);
      const dbCfg = cfg.database || {};
      if (dbCfg.enabled && dbCfg.type && dbCfg.type !== 'json') {
        const dbType = String(dbCfg.type || 'json').toLowerCase();
        if (dbType === 'mongodb') {
          const client = await getMongoClient(dbCfg);
          const db = client.db(dbCfg.name || 'discordbot');
          await db.collection(tableName).insertOne({ _id: '__init__' });
          await db.collection(tableName).deleteOne({ _id: '__init__' });
          await client.close();
          return { success: true };
        }
        let sql = '';
        if (dbType === 'mysql') {
          sql = `CREATE TABLE IF NOT EXISTS \`${tableName}\` (id INT AUTO_INCREMENT PRIMARY KEY`;
        } else if (dbType === 'postgresql') {
          sql = `CREATE TABLE IF NOT EXISTS "${tableName}" (id SERIAL PRIMARY KEY`;
        } else if (dbType === 'sqlite') {
          sql = `CREATE TABLE IF NOT EXISTS "${tableName}" (id INTEGER PRIMARY KEY AUTOINCREMENT`;
        }
        if (columns && typeof columns === 'object') {
          for (const [colName, colType] of Object.entries(columns)) {
            sql += `, \`${colName}\` ${colType}`;
          }
        }
        sql += `)`;

        if (dbType === 'mysql') {
          const mysql = require('mysql2/promise');
          const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
            user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await conn.execute(sql);
          await conn.end();
        } else if (dbType === 'postgresql') {
          const { Client: PgClient } = require('pg');
          const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
            user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await pg.connect();
          await pg.query(sql);
          await pg.end();
        } else if (dbType === 'sqlite') {
          const Database = require('better-sqlite3');
          const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
          db.prepare(sql).run();
          db.close();
        }
        return { success: true };
      }
      const data = loadJsonDb(botId);
      if (!data[tableName]) {
        data[tableName] = columns && typeof columns === 'object' ? {} : {};
        saveJsonDb(botId, data);
      }
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('db:rename-table', async (event, { botId, oldName, newName }) => {
    try {
      const cfg = getBotConfig(botId);
      const dbCfg = cfg.database || {};
      if (dbCfg.enabled && dbCfg.type && dbCfg.type !== 'json') {
        const dbType = String(dbCfg.type || 'json').toLowerCase();
        if (dbType === 'mongodb') {
          const client = await getMongoClient(dbCfg);
          const db = client.db(dbCfg.name || 'discordbot');
          const docs = await db.collection(oldName).find().toArray();
          for (const doc of docs) await db.collection(newName).insertOne(doc);
          await db.collection(oldName).drop();
          await client.close();
          return { success: true };
        }
        let sql = '';
        if (dbType === 'mysql') sql = `RENAME TABLE \`${oldName}\` TO \`${newName}\``;
        else if (dbType === 'postgresql') sql = `ALTER TABLE "${oldName}" RENAME TO "${newName}"`;
        else if (dbType === 'sqlite') sql = `ALTER TABLE "${oldName}" RENAME TO "${newName}"`;
        if (dbType === 'mysql') {
          const mysql = require('mysql2/promise');
          const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
            user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await conn.execute(sql);
          await conn.end();
        } else if (dbType === 'postgresql') {
          const { Client: PgClient } = require('pg');
          const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
            user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await pg.connect();
          await pg.query(sql);
          await pg.end();
        } else if (dbType === 'sqlite') {
          const Database = require('better-sqlite3');
          const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
          db.prepare(sql).run();
          db.close();
        }
        return { success: true };
      }
      const data = loadJsonDb(botId);
      if (data[oldName]) {
        data[newName] = data[oldName];
        delete data[oldName];
        saveJsonDb(botId, data);
      }
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('db:delete-table', async (event, { botId, tableName }) => {
    try {
      const cfg = getBotConfig(botId);
      const dbCfg = cfg.database || {};
      if (dbCfg.enabled && dbCfg.type && dbCfg.type !== 'json') {
        const dbType = String(dbCfg.type || 'json').toLowerCase();
        if (dbType === 'mongodb') {
          const client = await getMongoClient(dbCfg);
          const db = client.db(dbCfg.name || 'discordbot');
          await db.collection(tableName).drop();
          await client.close();
          return { success: true };
        }
        let sql = '';
        if (dbType === 'mysql') sql = `DROP TABLE IF EXISTS \`${tableName}\``;
        else if (dbType === 'postgresql') sql = `DROP TABLE IF EXISTS "${tableName}"`;
        else if (dbType === 'sqlite') sql = `DROP TABLE IF EXISTS "${tableName}"`;
        if (dbType === 'mysql') {
          const mysql = require('mysql2/promise');
          const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
            user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await conn.execute(sql);
          await conn.end();
        } else if (dbType === 'postgresql') {
          const { Client: PgClient } = require('pg');
          const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
            user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await pg.connect();
          await pg.query(sql);
          await pg.end();
        } else if (dbType === 'sqlite') {
          const Database = require('better-sqlite3');
          const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
          db.prepare(sql).run();
          db.close();
        }
        return { success: true };
      }
      const data = loadJsonDb(botId);
      if (data[tableName]) {
        delete data[tableName];
        saveJsonDb(botId, data);
      }
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('db:get-rows', async (event, { botId, tableName }) => {
    try {
      const cfg = getBotConfig(botId);
      const dbCfg = cfg.database || {};
      if (dbCfg.enabled && dbCfg.type && dbCfg.type !== 'json') {
        const dbType = String(dbCfg.type || 'json').toLowerCase();
        if (dbType === 'mongodb') {
          const rows = await getMongoRows(dbCfg, tableName);
          return { success: true, rows };
        }
        let rows = [];
        if (dbType === 'mysql') {
          const mysql = require('mysql2/promise');
          const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
            user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          const [rs] = await conn.execute(`SELECT * FROM \`${tableName}\` LIMIT 500`);
          rows = rs;
          await conn.end();
        } else if (dbType === 'postgresql') {
          const { Client: PgClient } = require('pg');
          const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
            user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await pg.connect();
          const res = await pg.query(`SELECT * FROM "${tableName}" LIMIT 500`);
          rows = res.rows;
          await pg.end();
        } else if (dbType === 'sqlite') {
          const Database = require('better-sqlite3');
          const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
          rows = db.prepare(`SELECT * FROM "${tableName}" LIMIT 500`).all();
          db.close();
        }
        return { success: true, rows };
      }
      const data = loadJsonDb(botId);
      const table = data[tableName];
      if (!table) return { success: true, rows: [] };
      const rows = [];
      if (Array.isArray(table)) {
        table.forEach((v, i) => rows.push({ id: i, value: v }));
      } else if (table && typeof table === 'object') {
        for (const [key, val] of Object.entries(table)) {
          if (val && typeof val === 'object') {
            rows.push({ id: key, ...val });
          } else {
            rows.push({ id: key, value: val });
          }
        }
      }
      return { success: true, rows };
    } catch (e) {
      return { success: false, error: e.message, rows: [] };
    }
  });

  ipcMain.handle('db:upsert-row', async (event, { botId, tableName, rowId, rowData, isNewRow }) => {
    try {
      const cfg = getBotConfig(botId);
      const dbCfg = cfg.database || {};
      if (dbCfg.enabled && dbCfg.type && dbCfg.type !== 'json') {
        const dbType = String(dbCfg.type || 'json').toLowerCase();
        if (dbType === 'mongodb') {
          await mongoUpsertRow(dbCfg, tableName, rowId, rowData);
          return { success: true };
        }

        // Fetch full column info to detect PK, auto_increment, and data types
        let columnsInfo = [];
        if (dbType === 'mysql') {
          const mysql = require('mysql2/promise');
          const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
            user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          const [rows] = await conn.execute(`SHOW COLUMNS FROM \`${tableName}\``);
          await conn.end();
          columnsInfo = rows.map(r => ({ name: r.Field, type: r.Type, key: r.Key, extra: r.Extra }));
        } else if (dbType === 'postgresql') {
          const { Client: PgClient } = require('pg');
          const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
            user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await pg.connect();
          const res = await pg.query(`SELECT column_name AS name, data_type AS type, is_nullable, column_default FROM information_schema.columns WHERE table_name = $1`, [tableName]);
          await pg.end();
          columnsInfo = res.rows.map(r => ({ name: r.name, type: r.type, key: r.column_default ? '' : 'PRI', extra: r.column_default ? '' : 'auto_increment' }));
        } else if (dbType === 'sqlite') {
          const Database = require('better-sqlite3');
          const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
          const rows = db.prepare(`PRAGMA table_info("${tableName}")`).all();
          db.close();
          columnsInfo = rows.map(r => ({ name: r.name, type: r.type, key: r.pk > 0 ? 'PRI' : '', extra: r.pk > 0 && r.type.toUpperCase().includes('INT') ? 'auto_increment' : '' }));
        }

        const pkCols = columnsInfo.filter(c => c.key === 'PRI' || c.extra?.toLowerCase().includes('auto')).map(c => c.name);
        const pkCol = pkCols[0] || columnsInfo[0]?.name || 'id';
        const autoIncPk = columnsInfo.find(c => c.name === pkCol && c.extra?.toLowerCase().includes('auto'));
        const isTextType = (type) => /text|char|clob|json|blob/i.test(type);

        if (!rowData || Object.keys(rowData).length === 0) {
          return { success: false, error: 'No column values were collected from the modal inputs.' };
        }

        // Convert empty strings to null for non-text columns; strip auto_inc PK when blank on INSERT
        const cleanRow = {};
        for (const [k, v] of Object.entries(rowData)) {
          const colDef = columnsInfo.find(c => c.name === k);
          const val = v === '' ? null : v;
          if (isNewRow && autoIncPk && k === pkCol && (val === null || val === undefined || val === '')) {
            continue; // skip auto_increment PK on INSERT
          }
          cleanRow[k] = val;
        }

        const cols = Object.keys(cleanRow);
        if (isNewRow) {
          // Pure INSERT
          const colList = cols.map(c => `\`${c}\``).join(', ');
          const placeholders = cols.map(() => '?').join(', ');
          if (dbType === 'mysql') {
            const mysql = require('mysql2/promise');
            const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
              host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
              user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
              database: dbCfg.name || undefined
            });
            await conn.execute(`INSERT INTO \`${tableName}\` (${colList}) VALUES (${placeholders})`, cols.map(c => cleanRow[c]));
            await conn.end();
          } else if (dbType === 'postgresql') {
            const { Client: PgClient } = require('pg');
            const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
              host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
              user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
              database: dbCfg.name || undefined
            });
            await pg.connect();
            const pgVals = cols.map((_, i) => `$${i + 1}`).join(', ');
            await pg.query(`INSERT INTO "${tableName}" (${cols.map(c => `"${c}"`).join(', ')}) VALUES (${pgVals})`, cols.map(c => cleanRow[c]));
            await pg.end();
          } else if (dbType === 'sqlite') {
            const Database = require('better-sqlite3');
            const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
            const colList = cols.map(c => `"${c}"`).join(', ');
            const placeholders = cols.map(() => '?').join(', ');
            db.prepare(`INSERT INTO "${tableName}" (${colList}) VALUES (${placeholders})`).run(...cols.map(c => cleanRow[c]));
            db.close();
          }
          return { success: true };
        }
        // UPDATE existing row
        const setCols = cols.filter(c => c !== pkCol);
        const setClause = setCols.map(c => `\`${c}\` = ?`).join(', ');
        const vals = [...setCols.map(c => cleanRow[c]), rowId];
        if (dbType === 'mysql') {
          const mysql = require('mysql2/promise');
          const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
            user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await conn.execute(`UPDATE \`${tableName}\` SET ${setClause} WHERE \`${pkCol}\` = ?`, vals);
          await conn.end();
        } else if (dbType === 'postgresql') {
          const { Client: PgClient } = require('pg');
          const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
            user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await pg.connect();
          const setClausePg = setCols.map((c, i) => `"${c}" = $${i + 1}`).join(', ');
          await pg.query(`UPDATE "${tableName}" SET ${setClausePg} WHERE "${pkCol}" = $${setCols.length + 1}`, vals);
          await pg.end();
        } else if (dbType === 'sqlite') {
          const Database = require('better-sqlite3');
          const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
          const setClauseSql = setCols.map(c => `"${c}" = ?`).join(', ');
          db.prepare(`UPDATE "${tableName}" SET ${setClauseSql} WHERE "${pkCol}" = ?`).run(...vals);
          db.close();
        }
        return { success: true };
      }
      // Local JSON fallback
      const data = loadJsonDb(botId);
      if (!data[tableName]) data[tableName] = {};
      if (!rowId) rowId = String(Date.now());
      if (Object.keys(rowData).length === 1 && 'value' in rowData) {
        let parsedVal = rowData.value;
        try { parsedVal = JSON.parse(rowData.value); } catch (_) {}
        // Check if existing entries are primitives
        const existing = Object.values(data[tableName])[0];
        if (existing !== undefined && typeof existing !== 'object') {
          data[tableName][rowId] = parsedVal;
        } else {
          data[tableName][rowId] = rowData;
        }
      } else {
        data[tableName][rowId] = rowData;
      }
      saveJsonDb(botId, data);
      return { success: true };
    } catch (err) {
      console.error('[db:upsert-row]', err);
      return { success: false, error: err?.sqlMessage || err?.message || String(err) };
    }
  });

  ipcMain.handle('db:delete-row', async (event, { botId, tableName, rowId }) => {
    try {
      const cfg = getBotConfig(botId);
      const dbCfg = cfg.database || {};
      if (dbCfg.enabled && dbCfg.type && dbCfg.type !== 'json') {
        const dbType = String(dbCfg.type || 'json').toLowerCase();
        if (dbType === 'mongodb') {
          await mongoDeleteRow(dbCfg, tableName, rowId);
          return { success: true };
        }
        const pkCol = await getSqlPkColumn(dbCfg, tableName, botId);
        if (dbType === 'mysql') {
          const mysql = require('mysql2/promise');
          const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
            user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await conn.execute(`DELETE FROM \`${tableName}\` WHERE \`${pkCol}\` = ?`, [rowId]);
          await conn.end();
        } else if (dbType === 'postgresql') {
          const { Client: PgClient } = require('pg');
          const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
            user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await pg.connect();
          await pg.query(`DELETE FROM "${tableName}" WHERE "${pkCol}" = $1`, [rowId]);
          await pg.end();
        } else if (dbType === 'sqlite') {
          const Database = require('better-sqlite3');
          const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
          const pkCol = await getSqlPkColumn(dbCfg, tableName, botId);
          db.prepare(`DELETE FROM "${tableName}" WHERE "${pkCol}" = ?`).run(rowId);
          db.close();
        }
        return { success: true };
      }
      const data = loadJsonDb(botId);
      if (data[tableName]) {
        delete data[tableName][rowId];
        saveJsonDb(botId, data);
      }
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // Column / Section Editor endpoints
  ipcMain.handle('db:add-column', async (event, { botId, tableName, columnName, columnType }) => {
    try {
      const cfg = getBotConfig(botId);
      const dbCfg = cfg.database || {};
      if (dbCfg.enabled && dbCfg.type && dbCfg.type !== 'json') {
        const dbType = String(dbCfg.type || 'json').toLowerCase();
        if (dbType === 'mongodb') {
          // MongoDB is schema-less; nothing to add at collection level
          return { success: true };
        }
        let sql = '';
        if (dbType === 'mysql') sql = `ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${columnType || 'TEXT'}`;
        else if (dbType === 'postgresql') sql = `ALTER TABLE "${tableName}" ADD COLUMN "${columnName}" ${columnType || 'TEXT'}`;
        else if (dbType === 'sqlite') sql = `ALTER TABLE "${tableName}" ADD COLUMN "${columnName}" ${columnType || 'TEXT'}`;
        if (dbType === 'mysql') {
          const mysql = require('mysql2/promise');
          const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
            user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await conn.execute(sql);
          await conn.end();
        } else if (dbType === 'postgresql') {
          const { Client: PgClient } = require('pg');
          const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
            user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await pg.connect();
          await pg.query(sql);
          await pg.end();
        } else if (dbType === 'sqlite') {
          const Database = require('better-sqlite3');
          const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
          db.prepare(sql).run();
          db.close();
        }
        return { success: true };
      }
      const data = loadJsonDb(botId);
      const table = data[tableName] || {};
      for (const [key, val] of Object.entries(table)) {
        if (val && typeof val === 'object') val[columnName] = null;
      }
      data[tableName] = table;
      if (!data._schema) data._schema = {};
      if (!data._schema[tableName]) data._schema[tableName] = {};
      data._schema[tableName][columnName] = columnType || 'TEXT';
      saveJsonDb(botId, data);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('db:rename-column', async (event, { botId, tableName, oldColumn, newColumn }) => {
    try {
      const cfg = getBotConfig(botId);
      const dbCfg = cfg.database || {};
      if (dbCfg.enabled && dbCfg.type && dbCfg.type !== 'json') {
        const dbType = String(dbCfg.type || 'json').toLowerCase();
        if (dbType === 'mongodb') {
          const client = await getMongoClient(dbCfg);
          const db = client.db(dbCfg.name || 'discordbot');
          await db.collection(tableName).updateMany({}, [{ $set: { [newColumn]: `$$ROOT.${oldColumn}` } }], { pipeline: true });
          await db.collection(tableName).updateMany({}, { $unset: { [oldColumn]: '' } });
          await client.close();
          return { success: true };
        }
        let sql = '';
        if (dbType === 'mysql') sql = `ALTER TABLE \`${tableName}\` RENAME COLUMN \`${oldColumn}\` TO \`${newColumn}\``;
        else if (dbType === 'postgresql') sql = `ALTER TABLE "${tableName}" RENAME COLUMN "${oldColumn}" TO "${newColumn}"`;
        else if (dbType === 'sqlite') sql = `ALTER TABLE "${tableName}" RENAME COLUMN "${oldColumn}" TO "${newColumn}"`;
        if (dbType === 'mysql') {
          const mysql = require('mysql2/promise');
          const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
            user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await conn.execute(sql);
          await conn.end();
        } else if (dbType === 'postgresql') {
          const { Client: PgClient } = require('pg');
          const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
            user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await pg.connect();
          await pg.query(sql);
          await pg.end();
        } else if (dbType === 'sqlite') {
          const Database = require('better-sqlite3');
          const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
          db.prepare(sql).run();
          db.close();
        }
        return { success: true };
      }
      const data = loadJsonDb(botId);
      const table = data[tableName] || {};
      for (const [key, val] of Object.entries(table)) {
        if (val && typeof val === 'object' && oldColumn in val) {
          val[newColumn] = val[oldColumn];
          delete val[oldColumn];
        }
      }
      data[tableName] = table;
      if (data._schema && data._schema[tableName] && data._schema[tableName][oldColumn]) {
        data._schema[tableName][newColumn] = data._schema[tableName][oldColumn];
        delete data._schema[tableName][oldColumn];
      }
      saveJsonDb(botId, data);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('db:delete-column', async (event, { botId, tableName, columnName }) => {
    try {
      const cfg = getBotConfig(botId);
      const dbCfg = cfg.database || {};
      if (dbCfg.enabled && dbCfg.type && dbCfg.type !== 'json') {
        const dbType = String(dbCfg.type || 'json').toLowerCase();
        if (dbType === 'mongodb') {
          const client = await getMongoClient(dbCfg);
          const db = client.db(dbCfg.name || 'discordbot');
          await db.collection(tableName).updateMany({}, { $unset: { [columnName]: '' } });
          await client.close();
          return { success: true };
        }
        let sql = '';
        if (dbType === 'mysql') sql = `ALTER TABLE \`${tableName}\` DROP COLUMN \`${columnName}\``;
        else if (dbType === 'postgresql') sql = `ALTER TABLE "${tableName}" DROP COLUMN "${columnName}"`;
        else if (dbType === 'sqlite') sql = `ALTER TABLE "${tableName}" DROP COLUMN "${columnName}"`;
        if (dbType === 'mysql') {
          const mysql = require('mysql2/promise');
          const conn = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 3306,
            user: dbCfg.user || 'root', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await conn.execute(sql);
          await conn.end();
        } else if (dbType === 'postgresql') {
          const { Client: PgClient } = require('pg');
          const pg = dbCfg.uri ? new PgClient({ connectionString: dbCfg.uri }) : new PgClient({
            host: dbCfg.host || '127.0.0.1', port: Number(dbCfg.port) || 5432,
            user: dbCfg.user || 'postgres', password: dbCfg.password ? String(dbCfg.password) : '',
            database: dbCfg.name || undefined
          });
          await pg.connect();
          await pg.query(sql);
          await pg.end();
        } else if (dbType === 'sqlite') {
          const Database = require('better-sqlite3');
          const db = new Database(dbCfg.sqlitePath || path.join(getBotDir(botId), 'data', 'database.sqlite'));
          db.prepare(sql).run();
          db.close();
        }
        return { success: true };
      }
      const data = loadJsonDb(botId);
      const table = data[tableName] || {};
      for (const [key, val] of Object.entries(table)) {
        if (val && typeof val === 'object') delete val[columnName];
      }
      data[tableName] = table;
      if (data._schema && data._schema[tableName]) {
        delete data._schema[tableName][columnName];
      }
      saveJsonDb(botId, data);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });
}

module.exports = { setupDatabaseIpc };
