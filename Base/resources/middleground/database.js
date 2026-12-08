const fs = require('fs');
const path = require('path');
const paths = require('../../paths.config');

function resolveDbPath() {
    return path.join(paths.root, 'data', 'database.json');
}

function load() {
    const f = resolveDbPath();
    try {
        if (!fs.existsSync(f)) return {};
        const raw = fs.readFileSync(f, 'utf8');
        return JSON.parse(raw || '{}');
    } catch (e) { return {}; }
}

function save(data) {
    const f = resolveDbPath();
    const dir = path.dirname(f);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(f, JSON.stringify(data, null, 2), 'utf8');
}

function getBotConfig() {
    const cfgPath = path.join(paths.root, 'config', 'bot.js');
    if (fs.existsSync(cfgPath)) {
        try {
            delete require.cache[require.resolve(cfgPath)];
            return require(cfgPath) || {};
        } catch (_) {}
    }
    return {};
}

function getDbCfg() {
    return getBotConfig().database || {};
}

async function getSqlConn(dbType, dbCfg) {
    if (dbType === 'mysql') {
        const mysql = require('mysql2/promise');
        return dbCfg.uri
            ? await mysql.createConnection(dbCfg.uri)
            : await mysql.createConnection({
                host: dbCfg.host || '127.0.0.1',
                port: Number(dbCfg.port) || 3306,
                user: dbCfg.user || 'root',
                password: dbCfg.password ? String(dbCfg.password) : '',
                database: dbCfg.name || undefined
            });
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
        return pg;
    } else if (dbType === 'sqlite') {
        const Database = require('better-sqlite3');
        return new Database(dbCfg.sqlitePath || path.join(paths.root, 'data', 'database.sqlite'));
    }
    return null;
}

async function getMongoConn(dbCfg) {
    const { MongoClient } = require('mongodb');
    const uri = dbCfg.uri || `mongodb://${dbCfg.host || '127.0.0.1'}:${dbCfg.port || 27017}/${dbCfg.name || 'discordbot'}`;
    const client = new MongoClient(uri);
    await client.connect();
    return client;
}

async function getExternal(table, key, defaultValue) {
    const dbCfg = getDbCfg();
    const dbType = String(dbCfg.type || 'json').toLowerCase();
    const data = await getExternalAll(table, dbType, dbCfg);
    const row = data.find(r => String(r.id) === String(key));
    return row ? row[key ?? 'value'] : (defaultValue ?? null);
}

async function getExternalAll(table, dbType, dbCfg) {
    if (dbType === 'mongodb') {
        const client = await getMongoConn(dbCfg);
        const db = client.db(dbCfg.name || 'discordbot');
        const docs = await db.collection(table).find().toArray();
        await client.close();
        return docs.map(r => {
            const out = { id: String(r._id) };
            for (const [k, v] of Object.entries(r)) {
                if (k === '_id') continue;
                out[k] = v;
            }
            return out;
        });
    }
    // SQL
    const conn = await getSqlConn(dbType, dbCfg);
    if (!conn) return [];
    try {
        let rows;
        if (dbType === 'mysql') {
            const [rs] = await conn.execute(`SELECT * FROM \`${table}\``);
            rows = rs;
            await conn.end();
        } else if (dbType === 'postgresql') {
            const res = await conn.query(`SELECT * FROM "${table}"`);
            rows = res.rows;
            await conn.end();
        } else if (dbType === 'sqlite') {
            rows = conn.prepare(`SELECT * FROM "${table}"`).all();
            conn.close();
        }
        return rows || [];
    } catch (_) {
        if (dbType === 'mysql' || dbType === 'postgresql') conn.end();
        else if (dbType === 'sqlite') conn.close();
        return [];
    }
}

async function setExternal(table, key, value, mode, dbType, dbCfg) {
    if (dbType === 'mongodb') {
        const client = await getMongoConn(dbCfg);
        const db = client.db(dbCfg.name || 'discordbot');
        const doc = typeof value === 'object' && value !== null ? value : { value };
        if (mode === 'add_number') {
            const cur = await db.collection(table).findOne({ _id: key });
            const num = (parseFloat(cur?.value) || 0) + (parseFloat(value) || 0);
            doc.value = num;
        }
        await db.collection(table).updateOne({ _id: key }, { $set: doc }, { upsert: true });
        await client.close();
        return value;
    }
    const conn = await getSqlConn(dbType, dbCfg);
    if (!conn) return value;
    try {
        const exists = await conn.query(`SELECT 1 FROM "${table}" WHERE id = $1`, [key]);
        if (exists.rows && exists.rows.length > 0) {
            const cols = Object.keys(value).map(c => `"${c}"`).join(', ');
            const vals = Object.values(value).map((_, i) => `$${i + 1}`).join(', ');
            await conn.query(`INSERT INTO "${table}" (id, ${cols}) VALUES ($1, ${vals}) ON CONFLICT (id) DO UPDATE SET ${Object.keys(value).map((c, i) => `"${c}" = $${i + 2}`).join(', ')}`, [key, ...Object.values(value)]);
        } else {
            const cols = Object.keys(value).map(c => `"${c}"`).join(', ');
            const vals = Object.values(value).map((_, i) => `$${i + 1}`).join(', ');
            await conn.query(`INSERT INTO "${table}" (id, ${cols}) VALUES ($1, ${vals})`, [key, ...Object.values(value)]);
        }
        if (dbType === 'mysql' || dbType === 'postgresql') conn.end();
        else conn.close();
        return value;
    } catch (err) {
        if (dbType === 'mysql' || dbType === 'postgresql') conn.end();
        else conn.close();
        throw err;
    }
}

async function delExternal(table, key, dbType, dbCfg) {
    if (dbType === 'mongodb') {
        const client = await getMongoConn(dbCfg);
        const db = client.db(dbCfg.name || 'discordbot');
        await db.collection(table).deleteOne({ _id: key });
        await client.close();
        return true;
    }
    const conn = await getSqlConn(dbType, dbCfg);
    if (!conn) return false;
    try {
        if (dbType === 'mysql') {
            const mysql = require('mysql2/promise');
            const c = dbCfg.uri ? await mysql.createConnection(dbCfg.uri) : await mysql.createConnection({
                host: dbCfg.host || '127.0.0.1',
                port: Number(dbCfg.port) || 3306,
                user: dbCfg.user || 'root',
                password: dbCfg.password ? String(dbCfg.password) : '',
                database: dbCfg.name || undefined
            });
            await c.execute(`DELETE FROM \`${table}\` WHERE id = ?`, [key]);
            await c.end();
        } else if (dbType === 'postgresql') {
            await conn.query(`DELETE FROM "${table}" WHERE id = $1`, [key]);
            await conn.end();
        } else if (dbType === 'sqlite') {
            conn.prepare(`DELETE FROM "${table}" WHERE id = ?`).run(key);
            conn.close();
        }
        return true;
    } catch (_) {
        if (dbType === 'mysql' || dbType === 'postgresql') conn.end();
        else conn.close();
        return false;
    }
}

async function get(table, key, defaultValue) {
    const dbCfg = getDbCfg();
    const dbType = String(dbCfg.type || 'json').toLowerCase();
    if (dbCfg.enabled && dbType !== 'json') {
        return getExternal(table, key, defaultValue);
    }
    const data = load();
    return (data[table] && Object.prototype.hasOwnProperty.call(data[table], key)) ? data[table][key] : (defaultValue ?? null);
}

async function set(table, key, value, mode) {
    const dbCfg = getDbCfg();
    const dbType = String(dbCfg.type || 'json').toLowerCase();
    if (dbCfg.enabled && dbType !== 'json') {
        return setExternal(table, key, value, mode, dbType, dbCfg);
    }
    const data = load();
    if (!data[table]) data[table] = {};
    if (mode === 'add_number') {
        data[table][key] = (parseFloat(data[table][key]) || 0) + (parseFloat(value) || 0);
    } else if (mode === 'push_list') {
        const list = Array.isArray(data[table][key]) ? data[table][key] : [];
        list.push(value);
        data[table][key] = list;
    } else {
        data[table][key] = value;
    }
    save(data);
    return data[table][key];
}

async function del(table, key) {
    const dbCfg = getDbCfg();
    const dbType = String(dbCfg.type || 'json').toLowerCase();
    if (dbCfg.enabled && dbType !== 'json') {
        return delExternal(table, key, dbType, dbCfg);
    }
    const data = load();
    if (data[table] && Object.prototype.hasOwnProperty.call(data[table], key)) {
        delete data[table][key];
        save(data);
        return true;
    }
    return false;
}

async function query(sql, params = []) {
    try {
        const botCfgPath = path.join(paths.root, 'config', 'bot.js');
        delete require.cache[require.resolve(botCfgPath)];
        const botCfg = require(botCfgPath);
        const dbCfg = botCfg?.database || {};
        if (!dbCfg.enabled) return { success: false, rows: [], error: 'Database is disabled in settings.' };

        const dbType = String(dbCfg.type || 'json').toLowerCase();
        if (dbType === 'mongodb') {
            const client = await getMongoConn(dbCfg);
            const db = client.db(dbCfg.name || 'discordbot');
            const trimmed = sql.trim().toLowerCase();
            let result;
            if (trimmed.startsWith('select') || trimmed.startsWith('find')) {
                const docs = await db.collection(params[0] || 'default').find().limit(500).toArray();
                result = docs.map(r => {
                    const out = { id: String(r._id) };
                    for (const [k, v] of Object.entries(r)) {
                        if (k === '_id') continue;
                        out[k] = v;
                    }
                    return out;
                });
            } else {
                result = [];
            }
            await client.close();
            return { success: true, rows: result };
        }

        const conn = await getSqlConn(dbType, dbCfg);
        if (!conn) return { success: false, rows: [], error: 'Unable to connect to database.' };
        let rows;
        if (dbType === 'mysql') {
            const [rs] = await conn.execute(sql, params);
            rows = rs;
            await conn.end();
        } else if (dbType === 'postgresql') {
            const res = await conn.query(sql, params);
            rows = res.rows;
            await conn.end();
        } else if (dbType === 'sqlite') {
            const stmt = conn.prepare(sql);
            rows = /^\s*select/i.test(sql) ? stmt.all(...params) : [stmt.run(...params)];
            conn.close();
        } else {
            if (dbType === 'mysql' || dbType === 'postgresql') conn.end();
            else conn.close();
            return { success: false, rows: [], error: `SQL queries are not supported on "${dbType}".` };
        }
        return { success: true, rows };
    } catch (err) {
        return { success: false, rows: [], error: err.message };
    }
}

module.exports = { get, set, delete: del, query, resolveDbPath };
