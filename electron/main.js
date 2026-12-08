const { app, BrowserWindow, Menu, ipcMain, globalShortcut, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { setupBotIpc } = require('./ipc/bots');
const { setupProcessIpc, stopAllRunningBots } = require('./ipc/process');
const { setupCommandsIpc } = require('./ipc/commands');
const { setupEventsIpc } = require('./ipc/events');
const { setupDatabaseIpc } = require('./ipc/database');
const { setupStructuresIpc } = require('./ipc/structures');
const { setupDeployIpc } = require('./ipc/deploy');
const { setupLibraryIpc } = require('./ipc/library');
const { setupUpdaterIpc } = require('./ipc/updater');

let mainWindow;

function createWindow() {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1300,
    height: 800,
    backgroundColor: '#222224',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    frame: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.maximize();
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  ipcMain.removeAllListeners('win-minimize');
  ipcMain.removeAllListeners('win-maximize');
  ipcMain.removeAllListeners('win-close');

  ipcMain.on('win-minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });
  ipcMain.on('win-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('win-close', () => {
    stopAllRunningBots();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  });

  mainWindow.on('close', () => {
    stopAllRunningBots();
  });
}

app.whenReady().then(() => {
  const { nativeTheme } = require('electron');
  nativeTheme.themeSource = 'dark';
  const baseDir = path.join(__dirname, '..');

  // App Settings persisted to the main DBS root directory (NOT inside a bot folder)
  const settingsFile = path.join(baseDir, 'app-settings.json');
  const defaultSettings = { displayName: '', autoOpenLastBot: false };
  ipcMain.removeAllListeners('app:get-settings');
  ipcMain.removeAllListeners('app:save-settings');
  ipcMain.handle('app:get-settings', async () => {
    try {
      if (!fs.existsSync(settingsFile)) {
        fs.writeFileSync(settingsFile, JSON.stringify(defaultSettings, null, 2), 'utf8');
        return defaultSettings;
      }
      return JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
    } catch (e) {
      return defaultSettings;
    }
  });
  ipcMain.handle('app:save-settings', async (event, settings) => {
    try {
      const current = fs.existsSync(settingsFile) ? JSON.parse(fs.readFileSync(settingsFile, 'utf8')) : {};
      const merged = { ...current, ...(settings || {}) };
      fs.writeFileSync(settingsFile, JSON.stringify(merged, null, 2), 'utf8');
      const verify = fs.existsSync(settingsFile) ? JSON.parse(fs.readFileSync(settingsFile, 'utf8')) : null;
      return { success: !!verify, settings: merged, path: settingsFile };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // Open the real Projects/ folder (resolved relative to the app, portable across drives)
  ipcMain.removeAllListeners('shell:open-projects-folder');
  ipcMain.handle('shell:open-projects-folder', async () => {
    try {
      const projectsDir = path.join(__dirname, '..', 'Projects');
      if (!fs.existsSync(projectsDir)) fs.mkdirSync(projectsDir, { recursive: true });
      const result = await shell.openPath(projectsDir);
      return { success: true, path: projectsDir, result };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  setupBotIpc(baseDir);
  setupProcessIpc(baseDir, mainWindow);
  setupCommandsIpc(baseDir);
  setupEventsIpc(baseDir);
  setupDatabaseIpc(baseDir);
  setupStructuresIpc(baseDir);
  setupDeployIpc(baseDir);
  setupLibraryIpc(baseDir);
  setupUpdaterIpc(baseDir);

  createWindow();

  globalShortcut.register('CommandOrControl+Shift+I', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.toggleDevTools();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  try { stopAllRunningBots(); } catch (_) {}
});

app.on('will-quit', () => {
  try { stopAllRunningBots(); } catch (_) {}
});

process.on('exit', () => {
  try { stopAllRunningBots(); } catch (_) {}
});

app.on('window-all-closed', () => {
  try { stopAllRunningBots(); } catch (_) {}
  if (process.platform !== 'darwin') app.quit();
});
