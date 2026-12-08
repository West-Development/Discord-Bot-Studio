(function () {
  let currentTable = null;
  let editRowMode = 'edit';

  function getBotId() {
    return document.getElementById('bot-selector')?.value || null;
  }

  async function loadDbBuilder() {
    const botId = getBotId();
    const listEl = document.getElementById('db-table-list');
    const select = document.getElementById('db-builder-connection');
    const pill = document.getElementById('db-builder-status-pill');

    if (!botId) {
      if (listEl) listEl.innerHTML = '<div style="color:#ff6b6b;padding:10px;font-weight:600;">Select a bot first</div>';
      return;
    }

    try {
      const info = await window.ipcRenderer.invoke('db:get-connection-info', { botId });
      if (select) {
        select.innerHTML = `<option value="${info.type}">${info.label || info.badge || info.type}</option>`;
      }
      if (pill) {
        pill.textContent = info.badge || info.label || 'Database';
        pill.className = 'db-status-pill';
        if (info.enabled === false) {
          pill.style.color = '#ff6b6b';
          pill.style.background = 'rgba(255,107,107,0.12)';
          pill.style.borderColor = 'rgba(255,107,107,0.25)';
        } else if (info.type === 'json') {
          pill.style.color = '#4ade80';
          pill.style.background = 'rgba(74,222,128,0.12)';
          pill.style.borderColor = 'rgba(74,222,128,0.25)';
        } else {
          pill.style.color = '#3b82f6';
          pill.style.background = 'rgba(59,130,246,0.12)';
          pill.style.borderColor = 'rgba(59,130,246,0.25)';
        }
      }
    } catch (_) {
      if (select) select.innerHTML = '<option value="json">Local JSON (data/database.json)</option>';
    }

    loadTables(botId);
  }

  async function loadTables(botId) {
    if (!botId) botId = getBotId();
    if (!botId) return;

    const listEl = document.getElementById('db-table-list');
    const search = document.getElementById('db-table-search');
    if (!listEl) return;

    try {
      const res = await window.ipcRenderer.invoke('db:get-tables', { botId });
      const q = (search ? search.value : '').toLowerCase();

      if (res.success === false || res.error) {
        listEl.innerHTML = `<div style="color:#ff6b6b;padding:10px;font-weight:600;">${res.error || 'Failed to load tables'}</div>`;
        return;
      }

      let tableEntries = [];
      const tables = res.tables || {};
      if (Array.isArray(tables)) {
        tableEntries = tables.map(t => [typeof t === 'string' ? t : t.name || String(t), { count: t.count ?? 0 }]);
      } else {
        tableEntries = Object.entries(tables);
      }

      listEl.innerHTML = '';
      for (const [name, info] of tableEntries) {
        if (q && !String(name).toLowerCase().includes(q)) continue;
        const card = document.createElement('div');
        card.className = 'db-table-item';
        card.textContent = name;
        const countSpan = document.createElement('span');
        countSpan.className = 'db-table-count';
        countSpan.textContent = (info && info.count !== undefined) ? `${info.count} rows` : '0 rows';
        card.appendChild(countSpan);
        card.onclick = () => selectDbTable(name);
        listEl.appendChild(card);
      }
    } catch (e) {
      listEl.innerHTML = `<div style="color:#ff6b6b;padding:10px;font-weight:600;">${e.message || 'Error loading tables'}</div>`;
    }
  }

  async function selectDbTable(tableName) {
    const botId = getBotId();
    if (!botId) return;
    currentTable = tableName;
    switchDbSubtab('info');

    const cards = document.querySelectorAll('#db-table-list .db-table-item');
    cards.forEach(c => c.classList.remove('active'));
    const clicked = Array.from(cards).find(c => c.textContent.trim() === tableName);
    if (clicked) clicked.classList.add('active');

    const viewer = document.getElementById('db-table-viewer');
    const sidebar = document.getElementById('db-table-sidebar');
    if (viewer) viewer.style.display = 'flex';
    if (sidebar) sidebar.style.display = 'none';

    document.getElementById('db-viewer-table-name').textContent = tableName;
    document.getElementById('db-viewer-table-info').textContent = '';

    try {
      const res = await window.ipcRenderer.invoke('db:get-rows', { botId, tableName });
      const rows = res.rows || [];
      renderTableGrid(rows);
    } catch (_) {
      document.getElementById('db-table-grid-body').innerHTML = '<tr><td colspan="3" style="color:#ff6b6b;">Error loading rows</td></tr>';
    }
  }

  function renderTableGrid(rows) {
    const tbody = document.getElementById('db-table-grid-body');
    const search = document.getElementById('db-row-search');
    const q = (search ? search.value : '').toLowerCase();

    const allCols = [];
    const seen = new Set(['id']);
    for (const row of rows) {
      if (row && typeof row === 'object') {
        for (const k of Object.keys(row)) {
          if (k !== 'id' && !seen.has(k)) {
            seen.add(k);
            allCols.push(k);
          }
        }
      }
    }
    const columns = ['id', ...allCols];

    const thead = document.querySelector('#db-table-grid thead tr');
    if (thead) thead.innerHTML = '<th>ID</th>' + columns.filter(c => c !== 'id').map(c => `<th>${c}</th>`).join('') + '<th>Actions</th>';

    tbody.innerHTML = '';
    for (const row of rows) {
      const match = q ? JSON.stringify(row).toLowerCase().includes(q) : true;
      if (!match) continue;

      const tr = document.createElement('tr');
      const idCell = document.createElement('td');
      idCell.textContent = row.id;
      idCell.className = 'db-cell';
      idCell.title = String(row.id);
      tr.appendChild(idCell);

      for (const col of columns) {
        if (col === 'id') continue;
        const td = document.createElement('td');
        td.className = 'db-cell';
        const val = row[col] !== undefined ? row[col] : '';
        td.title = typeof val === 'object' ? JSON.stringify(val) : String(val);
        td.textContent = typeof val === 'object' ? JSON.stringify(val) : String(val);
        tr.appendChild(td);
      }

      const actionsCell = document.createElement('td');
      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'db-row-actions';
      const editBtn = document.createElement('button');
      editBtn.textContent = 'Edit';
      editBtn.className = 'db-row-edit-btn';
      editBtn.onclick = (e) => { e.stopPropagation(); openEditRow(row.id); };
      const delBtn = document.createElement('button');
      delBtn.textContent = 'Delete';
      delBtn.className = 'db-row-delete-btn';
      delBtn.onclick = (e) => { e.stopPropagation(); deleteRow(row.id); };
      actionsWrap.appendChild(editBtn);
      actionsWrap.appendChild(delBtn);
      actionsCell.appendChild(actionsWrap);
      tr.appendChild(actionsCell);

      tbody.appendChild(tr);
    }

    const empty = document.getElementById('db-empty-state');
    if (empty) empty.style.display = rows.length === 0 ? 'block' : 'none';
  }

  async function openEditRow(rowId) {
    const botId = getBotId();
    if (!botId || !currentTable) return;
    editRowMode = 'edit';
    const modalTitle = document.getElementById('db-edit-row-modal-title');
    if (modalTitle) modalTitle.textContent = 'Edit Entry';

    try {
      const [colRes, rowRes] = await Promise.all([
        window.ipcRenderer.invoke('db:get-columns', { botId, tableName: currentTable }),
        window.ipcRenderer.invoke('db:get-rows', { botId, tableName: currentTable })
      ]);
      const columns = colRes.columns || [];
      const rows = rowRes.rows || [];
      const row = rows.find(r => String(r.id) === String(rowId));
      if (!row) return;

      document.getElementById('db-edit-table-name').value = currentTable;
      document.getElementById('db-edit-row-id').value = rowId;

      const fieldsContainer = document.getElementById('db-edit-fields');
      fieldsContainer.innerHTML = '';

      for (const col of columns) {
        const key = col.name || col;
        const val = row[key] !== undefined ? row[key] : '';
        const div = document.createElement('div');
        div.style.cssText = 'display:flex;flex-direction:column;gap:4px;';
        const label = document.createElement('label');
        label.textContent = key;
        label.style.cssText = 'font-size:11px;font-weight:600;color:#9a9aa2;text-transform:uppercase;';
        const input = document.createElement('input');
        input.type = 'text';
        input.value = typeof val === 'object' ? JSON.stringify(val) : String(val !== undefined ? val : '');
        input.style.cssText = 'background:#1b1b1d;border:1px solid #35353a;color:#ececef;padding:6px 10px;border-radius:4px;font-size:13px;';
        input.dataset.key = key;
        div.appendChild(label);
        div.appendChild(input);
        fieldsContainer.appendChild(div);
      }

      document.getElementById('db-edit-row-modal').classList.add('open');
    } catch (_) {
      alert('Error loading row data');
    }
  }

  async function deleteRow(rowId) {
    const botId = getBotId();
    if (!botId || !currentTable) return;
    if (!confirm('Delete this row?')) return;
    try {
      await window.ipcRenderer.invoke('db:delete-row', { botId, tableName: currentTable, rowId });
      const res = await window.ipcRenderer.invoke('db:get-rows', { botId, tableName: currentTable });
      renderTableGrid(res.rows || []);
      loadTables(botId);
    } catch (_) {
      alert('Error deleting row');
    }
  }

  async function createTable() {
    const botId = getBotId();
    if (!botId) return;
    const nameInput = document.getElementById('db-new-table-name');
    const columnsInput = document.getElementById('db-new-table-columns');
    const name = nameInput.value.trim();
    if (!name) return alert('Enter a table name');
    let columns = {};
    try {
      const raw = columnsInput.value.trim();
      if (raw) columns = JSON.parse(raw);
    } catch (_) { return alert('Invalid JSON for columns'); }
    try {
      await window.ipcRenderer.invoke('db:create-table', { botId, tableName: name, columns });
      nameInput.value = '';
      columnsInput.value = '';
      document.getElementById('db-create-table-modal').classList.remove('open');
      loadTables(botId);
      selectDbTable(name);
    } catch (_) {
      alert('Error creating table');
    }
  }

  async function renameTable() {
    if (!currentTable) return;
    const oldInput = document.getElementById('db-rename-old-name');
    const newInput = document.getElementById('db-rename-new-name');
    oldInput.value = currentTable;
    newInput.value = currentTable;
    newInput.select();
    document.getElementById('db-rename-table-modal').classList.add('open');
  }

  async function confirmRenameTable() {
    const botId = getBotId();
    if (!botId || !currentTable) return;
    const newInput = document.getElementById('db-rename-new-name');
    const newName = newInput.value.trim();
    if (!newName || newName === currentTable) return;
    try {
      await window.ipcRenderer.invoke('db:rename-table', { botId, oldName: currentTable, newName });
      currentTable = null;
      document.getElementById('db-rename-table-modal').classList.remove('open');
      document.getElementById('db-table-sidebar').style.display = 'flex';
      document.getElementById('db-table-viewer').style.display = 'none';
      loadTables(botId);
    } catch (_) {
      alert('Error renaming table');
    }
  }

  async function deleteTable() {
    const botId = getBotId();
    if (!botId || !currentTable) return;
    if (!confirm(`Delete table "${currentTable}"?`)) return;
    try {
      await window.ipcRenderer.invoke('db:delete-table', { botId, tableName: currentTable });
      currentTable = null;
      document.getElementById('db-table-sidebar').style.display = 'flex';
      document.getElementById('db-table-viewer').style.display = 'none';
      loadTables(botId);
    } catch (_) {
      alert('Error deleting table');
    }
  }

  async function openEditColumns() {
    const botId = getBotId();
    if (!botId || !currentTable) return;
    document.getElementById('db-edit-cols-table').value = currentTable;

    try {
      const res = await window.ipcRenderer.invoke('db:get-columns', { botId, tableName: currentTable });
      const columns = res.columns || [];
      const list = document.getElementById('db-edit-cols-list');
      list.innerHTML = '';

      for (const col of columns) {
        const name = col.name || col;
        const type = col.type || '';
        const isPk = col.key === 'PRI';
        const div = document.createElement('div');
        div.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px;background:#1b1b1d;border:1px solid #35353a;border-radius:4px;flex-wrap:wrap;';

        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.value = name;
        nameInput.style.cssText = 'flex:1;min-width:120px;background:#1b1b1d;border:1px solid #35353a;color:#ececef;padding:4px 8px;border-radius:4px;font-size:12px;';
        nameInput.dataset.origName = name;

        const typeBadge = document.createElement('span');
        typeBadge.textContent = type || 'TEXT';
        typeBadge.style.cssText = 'font-size:10px;color:#94a3b8;background:#29292c;padding:2px 6px;border-radius:3px;border:1px solid #35353a;white-space:nowrap;';

        const renameBtn = document.createElement('button');
        renameBtn.textContent = 'Rename';
        renameBtn.style.cssText = 'background:#46464f;color:#fff;border:none;padding:4px 8px;border-radius:3px;font-size:11px;cursor:pointer;margin-right:4px;';
        renameBtn.onclick = (e) => { e.stopPropagation(); renameColumn(nameInput.dataset.origName, nameInput.value.trim()); };

        const delBtn = document.createElement('button');
        delBtn.textContent = 'Delete';
        delBtn.style.cssText = 'background:#a82424;color:#fff;border:none;padding:4px 8px;border-radius:3px;font-size:11px;cursor:pointer;' + (isPk ? ' opacity:0.5;cursor:not-allowed;' : '');
        delBtn.disabled = isPk;
        delBtn.onclick = (e) => { e.stopPropagation(); deleteColumn(name); };

        div.appendChild(nameInput);
        div.appendChild(typeBadge);
        div.appendChild(renameBtn);
        div.appendChild(delBtn);
        list.appendChild(div);
      }

      document.getElementById('db-edit-columns-modal').classList.add('open');
    } catch (_) {
      alert('Error loading columns');
    }
  }

  async function renameColumn(oldName, newName) {
    const botId = getBotId();
    if (!botId || !currentTable) return;
    if (!newName || newName === oldName) return;
    try {
      await window.ipcRenderer.invoke('db:rename-column', { botId, tableName: currentTable, oldColumn: oldName, newColumn: newName });
      openEditColumns();
    } catch (_) {
      alert('Error renaming column');
    }
  }

  async function deleteColumn(colName) {
    const botId = getBotId();
    if (!botId || !currentTable) return;
    if (!confirm(`Delete column "${colName}"?`)) return;
    try {
      await window.ipcRenderer.invoke('db:delete-column', { botId, tableName: currentTable, columnName: colName });
      openEditColumns();
    } catch (_) {
      alert('Error deleting column');
    }
  }

  async function confirmAddColumn() {
    const botId = getBotId();
    if (!botId || !currentTable) return;
    const nameInput = document.getElementById('db-new-col-name');
    const typeInput = document.getElementById('db-new-col-type');
    const name = nameInput.value.trim();
    if (!name) return alert('Enter a column name');
    const type = typeInput.value.trim() || 'TEXT';
    try {
      await window.ipcRenderer.invoke('db:add-column', { botId, tableName: currentTable, columnName: name, columnType: type });
      nameInput.value = '';
      typeInput.value = 'TEXT';
      openEditColumns();
      const viewer = document.getElementById('db-table-viewer');
      if (viewer.style.display === 'flex') {
        const res = await window.ipcRenderer.invoke('db:get-rows', { botId, tableName: currentTable });
        renderTableGrid(res.rows || []);
      }
      loadTables(botId);
    } catch (_) {
      alert('Error adding column');
    }
  }

  async function addRow() {
    const botId = getBotId();
    if (!botId || !currentTable) return;
    try {
      const colRes = await window.ipcRenderer.invoke('db:get-columns', { botId, tableName: currentTable });
      const columns = colRes.columns || [];

      const fieldsContainer = document.getElementById('db-edit-fields');
      fieldsContainer.innerHTML = '';

      const idDiv = document.createElement('div');
      idDiv.style.cssText = 'display:flex;flex-direction:column;gap:4px;';
      const idLabel = document.createElement('label');
      idLabel.textContent = 'Row ID (key)';
      idLabel.style.cssText = 'font-size:11px;font-weight:600;color:#9a9aa2;text-transform:uppercase;';
      const idInput = document.createElement('input');
      idInput.type = 'text';
      idInput.id = 'db-add-row-id-input';
      idInput.placeholder = 'Auto-generated if left blank';
      idInput.style.cssText = 'background:#1b1b1d;border:1px solid #35353a;color:#ececef;padding:6px 10px;border-radius:4px;font-size:13px;';
      idDiv.appendChild(idLabel);
      idDiv.appendChild(idInput);
      fieldsContainer.appendChild(idDiv);

      for (const col of columns) {
        const key = col.name || col;
        const div = document.createElement('div');
        div.style.cssText = 'display:flex;flex-direction:column;gap:4px;';
        const label = document.createElement('label');
        label.textContent = key;
        label.style.cssText = 'font-size:11px;font-weight:600;color:#9a9aa2;text-transform:uppercase;';
        const input = document.createElement('input');
        input.type = 'text';
        input.value = '';
        input.style.cssText = 'background:#1b1b1d;border:1px solid #35353a;color:#ececef;padding:6px 10px;border-radius:4px;font-size:13px;';
        input.dataset.key = key;
        div.appendChild(label);
        div.appendChild(input);
        fieldsContainer.appendChild(div);
      }

      document.getElementById('db-edit-table-name').value = currentTable;
      document.getElementById('db-edit-row-id').value = '';
      const errorEl = document.getElementById('db-edit-row-error');
      if (errorEl) errorEl.style.display = 'none';
      const modalTitle = document.getElementById('db-edit-row-modal-title');
      if (modalTitle) modalTitle.textContent = 'Add Entry';
      editRowMode = 'add';
      document.getElementById('db-edit-row-modal').classList.add('open');
    } catch (err) {
      const msg = err?.message || String(err);
      alert('Error adding row: ' + msg);
    }
  }

  function saveEditRow() {
    const tableName = document.getElementById('db-edit-table-name').value;
    const isNewRow = editRowMode === 'add';
    const idInput = document.getElementById('db-add-row-id-input');
    const rowId = isNewRow
      ? (idInput ? idInput.value.trim() : '')
      : document.getElementById('db-edit-row-id').value;
    const fieldsContainer = document.getElementById('db-edit-fields');
    const data = {};
    fieldsContainer.querySelectorAll('input').forEach(input => {
      if (input.dataset.key === undefined) return;
      data[input.dataset.key] = input.value;
    });
    const botId = getBotId();
    if (!botId) return;
    const errorEl = document.getElementById('db-edit-row-error');
    if (errorEl) errorEl.style.display = 'none';
    window.ipcRenderer.invoke('db:upsert-row', { botId, tableName, rowId, rowData: data, isNewRow }).then(res => {
      if (res && res.success === false) {
        const errMsg = res.error || 'Unknown error';
        if (errorEl) {
          errorEl.textContent = errMsg;
          errorEl.style.display = 'block';
        }
        alert('Error saving row: ' + errMsg);
        return;
      }
      document.getElementById('db-edit-row-modal').classList.remove('open');
      editRowMode = 'edit';
      loadTables(botId);
      const viewer = document.getElementById('db-table-viewer');
      if (viewer.style.display === 'flex') {
        window.ipcRenderer.invoke('db:get-rows', { botId, tableName }).then(r => {
          renderTableGrid(r.rows || []);
        });
      }
    }).catch(err => {
      const msg = err?.message || String(err);
      if (errorEl) {
        errorEl.textContent = msg;
        errorEl.style.display = 'block';
      }
      alert('Error saving row: ' + msg);
    });
  }

  function switchDbSubtab(name) {
    document.querySelectorAll('#db-table-subnav .db-subtab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.dbSubtab === name);
    });
    const info = document.getElementById('db-tab-info');
    const config = document.getElementById('db-tab-config');
    if (info) info.classList.toggle('active', name === 'info');
    if (config) config.classList.toggle('active', name === 'config');
    if (name === 'config') renderConfigColumns();
  }

  function refreshGridIfVisible() {
    const viewer = document.getElementById('db-table-viewer');
    if (viewer && viewer.style.display === 'flex' && currentTable) {
      window.ipcRenderer.invoke('db:get-rows', { botId: getBotId(), tableName: currentTable }).then(res => {
        renderTableGrid(res.rows || []);
      });
    }
  }

  async function renderConfigColumns() {
    const botId = getBotId();
    const list = document.getElementById('db-cfg-cols-list');
    if (!list) return;
    if (!botId || !currentTable) {
      list.innerHTML = '<div style="color:#71717a;padding:12px;font-size:13px;">Select a table to manage its sections.</div>';
      return;
    }
    try {
      const res = await window.ipcRenderer.invoke('db:get-columns', { botId, tableName: currentTable });
      const columns = res.columns || [];
      list.innerHTML = '';
      if (columns.length === 0) {
        list.innerHTML = '<div style="color:#71717a;padding:12px;font-size:13px;">No sections / columns defined.</div>';
        return;
      }
      for (const col of columns) {
        const name = col.name || col;
        const type = col.type || '';
        const isPk = col.key === 'PRI';

        const row = document.createElement('div');
        row.className = 'db-cfg-col-row';

        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.value = name;
        nameInput.className = 'db-cfg-col-name';
        nameInput.dataset.origName = name;

        const typeBadge = document.createElement('span');
        typeBadge.className = 'db-cfg-type-badge';
        typeBadge.textContent = type || 'TEXT';

        const renameBtn = document.createElement('button');
        renameBtn.textContent = 'Save Rename';
        renameBtn.className = 'db-cfg-rename-btn';
        renameBtn.onclick = (e) => { e.stopPropagation(); renameConfigColumn(nameInput.dataset.origName, nameInput.value.trim()); };

        const delBtn = document.createElement('button');
        delBtn.textContent = 'Remove';
        delBtn.className = 'db-cfg-remove-btn';
        delBtn.disabled = isPk;
        if (isPk) delBtn.title = 'Primary key column cannot be removed';
        delBtn.onclick = (e) => { e.stopPropagation(); deleteConfigColumn(name); };

        row.appendChild(nameInput);
        row.appendChild(typeBadge);
        row.appendChild(renameBtn);
        row.appendChild(delBtn);
        list.appendChild(row);
      }
    } catch (err) {
      list.innerHTML = `<div style="color:#ff6b6b;padding:12px;font-size:13px;">${err?.message || 'Error loading columns'}</div>`;
    }
  }

  async function renameConfigColumn(oldName, newName) {
    const botId = getBotId();
    if (!botId || !currentTable) return;
    if (!newName || newName === oldName) { renderConfigColumns(); return; }
    try {
      await window.ipcRenderer.invoke('db:rename-column', { botId, tableName: currentTable, oldColumn: oldName, newColumn: newName });
      renderConfigColumns();
      refreshGridIfVisible();
    } catch (_) {
      alert('Error renaming column');
    }
  }

  async function deleteConfigColumn(colName) {
    const botId = getBotId();
    if (!botId || !currentTable) return;
    if (!confirm(`Remove column "${colName}"?`)) return;
    try {
      await window.ipcRenderer.invoke('db:delete-column', { botId, tableName: currentTable, columnName: colName });
      renderConfigColumns();
      refreshGridIfVisible();
      loadTables(botId);
    } catch (_) {
      alert('Error removing column');
    }
  }

  async function addConfigColumn() {
    const botId = getBotId();
    if (!botId || !currentTable) return;
    const nameInput = document.getElementById('db-cfg-new-col-name');
    const typeInput = document.getElementById('db-cfg-new-col-type');
    const name = nameInput.value.trim();
    if (!name) return alert('Enter a section / column name');
    const type = (typeInput && typeInput.value) ? typeInput.value : 'TEXT';
    try {
      await window.ipcRenderer.invoke('db:add-column', { botId, tableName: currentTable, columnName: name, columnType: type });
      nameInput.value = '';
      renderConfigColumns();
      refreshGridIfVisible();
      loadTables(botId);
    } catch (_) {
      alert('Error adding section');
    }
  }

  window.initDatabaseBuilder = function () {
    document.getElementById('db-builder-refresh')?.addEventListener('click', async () => {
      await loadDbBuilder();
    });

    document.getElementById('db-table-search')?.addEventListener('input', () => loadTables());

    document.getElementById('db-create-table-btn')?.addEventListener('click', () => {
      document.getElementById('db-create-table-modal').classList.add('open');
    });

    document.getElementById('db-cancel-create-table')?.addEventListener('click', () => {
      document.getElementById('db-create-table-modal').classList.remove('open');
    });

    document.getElementById('db-confirm-create-table')?.addEventListener('click', createTable);

    document.getElementById('db-row-search')?.addEventListener('input', () => {
      if (currentTable) {
        window.ipcRenderer.invoke('db:get-rows', { botId: getBotId(), tableName: currentTable }).then(res => {
          renderTableGrid(res.rows || []);
        });
      }
    });

    document.getElementById('db-add-row-btn')?.addEventListener('click', addRow);
    document.getElementById('db-edit-columns-btn')?.addEventListener('click', openEditColumns);
    document.getElementById('db-rename-table-btn')?.addEventListener('click', renameTable);
    document.getElementById('db-delete-table-btn')?.addEventListener('click', deleteTable);

    document.querySelectorAll('#db-table-subnav .db-subtab').forEach(btn => {
      btn.addEventListener('click', () => switchDbSubtab(btn.dataset.dbSubtab));
    });

    document.getElementById('db-cfg-add-col-btn')?.addEventListener('click', addConfigColumn);

    document.getElementById('db-back-to-tables')?.addEventListener('click', () => {
      currentTable = null;
      document.getElementById('db-table-sidebar').style.display = 'flex';
      document.getElementById('db-table-viewer').style.display = 'none';
      loadTables();
    });

    document.getElementById('db-cancel-edit-row')?.addEventListener('click', () => {
      document.getElementById('db-edit-row-modal').classList.remove('open');
    });

    document.getElementById('db-confirm-edit-row')?.addEventListener('click', saveEditRow);

    document.getElementById('db-cancel-rename-table')?.addEventListener('click', () => {
      document.getElementById('db-rename-table-modal').classList.remove('open');
    });

    document.getElementById('db-confirm-rename-table')?.addEventListener('click', confirmRenameTable);

    document.getElementById('db-cancel-edit-cols')?.addEventListener('click', () => {
      document.getElementById('db-edit-columns-modal').classList.remove('open');
    });

    document.getElementById('db-confirm-edit-cols')?.addEventListener('click', confirmAddColumn);
  };

  // Switch tab handler
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-item');
    if (!btn) return;
    const tabId = btn.dataset.tab || btn.getAttribute('data-tab');
    if (tabId === 'database-builder') {
      loadDbBuilder();
    }
  });

  // Auto-refresh when the selected bot changes
  const botSelect = document.getElementById('bot-selector');
  if (botSelect) {
    botSelect.addEventListener('change', async () => {
      await loadDbBuilder();
    });
  }

  // Save database config in Settings also refreshes the builder
  const saveDbBtn = document.getElementById('save-database-btn');
  if (saveDbBtn) {
    saveDbBtn.addEventListener('click', async () => {
      await loadDbBuilder();
    });
  }

  // Initial load
  loadDbBuilder();

  window.initDatabaseBuilder();
})();
