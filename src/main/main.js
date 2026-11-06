const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  Menu,
  shell,
} = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const ptyManager = require("./pty-manager");
const sessionStore = require("./session-store");
const {
  createSessionIndex,
  resolveSpawnSession,
} = require("./claude-sessions");
const {
  createGitParseUrlHandler,
  createGitCloneHandler,
} = require("./git-clone-handlers");
const {
  createTrashWorkspaceHandler,
  createRemoveRecentWorkspaceHandler,
} = require("./workspace-delete-handlers");

let mainWindow;

function createWindow(sessionData) {
  const win = sessionData?.window || sessionStore.DEFAULT_SESSION.window;
  const bgColor = sessionData?.themeBaseColor || "#1e1e2e";

  mainWindow = new BrowserWindow({
    x: win.x,
    y: win.y,
    width: win.width || 1200,
    height: win.height || 800,
    minWidth: 600,
    minHeight: 400,
    backgroundColor: bgColor,
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 12, y: 10 },
    webPreferences: {
      preload: path.join(__dirname, "..", "preload", "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, "..", "renderer", "index.html"));

  // DEBUG: Cmd+Option+I to open DevTools (window-local, not global)
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (
      input.type === "keyDown" &&
      input.key === "i" &&
      input.meta &&
      input.alt &&
      !input.shift &&
      !input.control
    ) {
      mainWindow.webContents.toggleDevTools();
    }
    if (
      input.type === "keyDown" &&
      input.key === "n" &&
      input.meta &&
      !input.alt &&
      !input.shift &&
      !input.control
    ) {
      event.preventDefault();
      mainWindow.webContents.send("menu:new-tab");
    }
  });

  mainWindow.on("close", async (event) => {
    if (mainWindow._forceClose) {
      saveSessionFromMain();
      return;
    }

    // Check if any tabs have active (non-exited) PTY processes
    const hasActiveTabs = ptyManager.hasActive();

    if (!hasActiveTabs) {
      saveSessionFromMain();
      return;
    }

    event.preventDefault();
    const result = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      buttons: ["Quit", "Cancel"],
      defaultId: 1,
      cancelId: 1,
      message: "You have active sessions.",
      detail: "Are you sure you want to quit?",
    });

    if (result.response === 0) {
      mainWindow._forceClose = true;
      mainWindow.close();
    }
  });
}

const claudeSessions = createSessionIndex();

// IPC: PTY management
ipcMain.on("pty:spawn", (event, tabId, directory, options) => {
  if (typeof tabId !== "string") return;
  if (typeof directory !== "string" || !path.isAbsolute(directory)) return;

  const session = resolveSpawnSession(claudeSessions, directory, {
    sessionId: options && options.sessionId,
    resume: options && options.resume,
  });
  const safeOptions = {
    dangerousMode: !!(options && options.dangerousMode),
    sessionId: session.sessionId,
    resume: session.resume,
  };

  ptyManager.spawn(
    tabId,
    directory,
    (id, data) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send("pty:data", id, data);
      }
    },
    (id, exitCode) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send("pty:exit", id, exitCode);
      }
    },
    safeOptions,
  );
});

ipcMain.handle("claude-sessions:list", (_event, directory) => {
  if (typeof directory !== "string" || !path.isAbsolute(directory)) return [];
  return claudeSessions.listSessions(directory);
});

ipcMain.handle("claude-sessions:latest", (_event, directory) => {
  if (typeof directory !== "string" || !path.isAbsolute(directory)) return null;
  return claudeSessions.latestSessionId(directory);
});

ipcMain.on("pty:write", (_event, tabId, data) => {
  ptyManager.write(tabId, data);
});

ipcMain.on("pty:resize", (_event, tabId, cols, rows) => {
  if (
    typeof cols !== "number" ||
    typeof rows !== "number" ||
    cols < 1 ||
    cols > 1000 ||
    rows < 1 ||
    rows > 1000
  )
    return;
  ptyManager.resize(tabId, cols, rows);
});

ipcMain.on("pty:kill", (_event, tabId) => {
  ptyManager.kill(tabId);
});

ipcMain.handle("pty:cwd", (_event, tabId) => {
  return ptyManager.getCwd(tabId);
});

ipcMain.handle("pty:persistence", () => {
  return ptyManager.persistent();
});

// IPC: Session persistence
ipcMain.handle("sessions:save", (_event, sessionData) => {
  if (
    !sessionData ||
    typeof sessionData !== "object" ||
    !Array.isArray(sessionData.tabs)
  )
    return;
  sessionStore.save(sessionData);
});

ipcMain.handle("sessions:load", () => {
  return sessionStore.load();
});

// IPC: Workspace tracking
ipcMain.handle("workspace:track", (_event, dirPath) => {
  if (typeof dirPath !== "string" || !path.isAbsolute(dirPath)) return;
  try {
    sessionStore.trackWorkspace(dirPath);
  } catch {
    /* best-effort tracking */
  }
});

ipcMain.handle("workspace:recent", () => {
  const data = sessionStore.load();
  return (data && data.recentWorkspaces) || [];
});

// IPC: Directory picker
ipcMain.handle("dirs:list-workspace", () => {
  const sessionData = sessionStore.load();
  const workspaceDir =
    (sessionData && sessionData.workspaceDir) ||
    sessionStore.DEFAULT_SESSION.workspaceDir;
  try {
    const entries = fs.readdirSync(workspaceDir, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory() && !e.name.startsWith("."))
      .map((e) => ({ name: e.name, path: path.join(workspaceDir, e.name) }))
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
  } catch {
    return [];
  }
});

ipcMain.handle("dirs:open-dialog", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openDirectory"],
    defaultPath: os.homedir(),
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

// IPC: Git clone
function getConfiguredWorkspaceDir() {
  const data = sessionStore.load() || sessionStore.DEFAULT_SESSION;
  return data.workspaceDir || sessionStore.DEFAULT_SESSION.workspaceDir;
}

ipcMain.handle("git:parse-url", createGitParseUrlHandler());
ipcMain.handle(
  "git:clone",
  createGitCloneHandler({
    ptyManager,
    getWorkspaceDir: getConfiguredWorkspaceDir,
  }),
);

// IPC: Workspace deletion
ipcMain.handle(
  "workspace:remove-recent",
  createRemoveRecentWorkspaceHandler({
    removeRecentWorkspace: (p) => sessionStore.removeRecentWorkspace(p),
  }),
);
ipcMain.handle(
  "workspace:trash",
  createTrashWorkspaceHandler({
    trashItem: (p) => shell.trashItem(p),
    removeRecentWorkspace: (p) => sessionStore.removeRecentWorkspace(p),
  }),
);

// IPC: Settings
ipcMain.handle("settings:load", () => {
  const data = sessionStore.load() || sessionStore.DEFAULT_SESSION;
  return {
    workspaceDir:
      data.workspaceDir || sessionStore.DEFAULT_SESSION.workspaceDir,
    theme: data.theme || sessionStore.DEFAULT_SESSION.theme,
    fontFamily: data.fontFamily || sessionStore.DEFAULT_SESSION.fontFamily,
    fontSize: data.fontSize || sessionStore.DEFAULT_SESSION.fontSize,
    defaultDangerousMode: data.defaultDangerousMode || false,
    skipDangerousConfirm: data.skipDangerousConfirm || false,
  };
});

ipcMain.handle("settings:save", (_event, settings) => {
  if (!settings || typeof settings !== "object") return;
  const data = sessionStore.load() || sessionStore.DEFAULT_SESSION;
  if (typeof settings.workspaceDir === "string") {
    data.workspaceDir = settings.workspaceDir;
  }
  if (typeof settings.theme === "string") {
    data.theme = settings.theme;
  }
  if (typeof settings.fontFamily === "string") {
    data.fontFamily = settings.fontFamily;
  }
  if (
    typeof settings.fontSize === "number" &&
    settings.fontSize >= 8 &&
    settings.fontSize <= 32
  ) {
    data.fontSize = settings.fontSize;
  }
  if (typeof settings.themeBaseColor === "string") {
    data.themeBaseColor = settings.themeBaseColor;
  }
  if (typeof settings.defaultDangerousMode === "boolean") {
    data.defaultDangerousMode = settings.defaultDangerousMode;
  }
  if (typeof settings.skipDangerousConfirm === "boolean") {
    data.skipDangerousConfirm = settings.skipDangerousConfirm;
  }
  sessionStore.save(data);
});

// IPC: Custom themes
ipcMain.handle("themes:list-custom", () => {
  const themesDir = path.join(
    os.homedir(),
    ".config",
    "claude-code-desktop",
    "themes",
  );
  try {
    if (!fs.existsSync(themesDir)) return [];
    const files = fs.readdirSync(themesDir).filter((f) => f.endsWith(".json"));
    const themes = [];
    for (const file of files) {
      try {
        const content = fs.readFileSync(path.join(themesDir, file), "utf-8");
        const theme = JSON.parse(content);
        if (theme.name && theme.chrome && theme.terminal) {
          themes.push(theme);
        }
      } catch {
        // Skip invalid theme files
      }
    }
    return themes;
  } catch {
    return [];
  }
});

ipcMain.handle("themes:open-folder", () => {
  const themesDir = path.join(
    os.homedir(),
    ".config",
    "claude-code-desktop",
    "themes",
  );
  fs.mkdirSync(themesDir, { recursive: true });
  shell.openPath(themesDir);
});

// IPC: Utility
ipcMain.handle("util:home-path", () => {
  const raw = process.env.HOME || os.homedir();
  try {
    return fs.realpathSync(raw);
  } catch {
    return raw;
  }
});

ipcMain.handle("util:workspace-path", () => {
  const raw = process.env.HOME || os.homedir();
  const home = (() => {
    try {
      return fs.realpathSync(raw);
    } catch {
      return raw;
    }
  })();
  const workspacePath = path.join(home, "workspace");
  return fs.existsSync(workspacePath) ? workspacePath : null;
});

ipcMain.handle("util:open-external", (_event, url) => {
  if (typeof url === "string" && /^https?:\/\//.test(url)) {
    return shell.openExternal(url);
  }
});

ipcMain.handle("util:window-bounds", () => {
  if (!mainWindow) return null;
  const bounds = mainWindow.getBounds();
  return {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
  };
});

// Save session from main process (captures bounds before window is destroyed)
function saveSessionFromMain() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const bounds = mainWindow.getBounds();
    // Read current session and update window bounds
    const existing = sessionStore.load() || sessionStore.DEFAULT_SESSION;
    existing.window = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    };
    sessionStore.save(existing);
  } catch {
    // Window already destroyed — nothing to save
  }
}

ipcMain.handle("menu:rebuild", (_event, defaultDangerous) => {
  buildMenu(!!defaultDangerous);
});

function buildMenu(defaultDangerous) {
  const newTabLabel = defaultDangerous
    ? "New Tab (Skip Permissions)"
    : "New Tab";
  const dangerousTabLabel = defaultDangerous
    ? "New Tab (Standard)"
    : "New Tab (Skip Permissions)";

  const template = [
    { role: "appMenu" },
    {
      label: "File",
      submenu: [
        {
          label: newTabLabel,
          accelerator: "CmdOrCtrl+T",
          click: () => mainWindow?.webContents.send("menu:new-tab"),
        },
        {
          label: dangerousTabLabel,
          accelerator: "CmdOrCtrl+Shift+T",
          click: () => mainWindow?.webContents.send("menu:new-tab-dangerous"),
        },
        {
          label: "Close Tab",
          accelerator: "CmdOrCtrl+W",
          click: () => mainWindow?.webContents.send("menu:close-tab"),
        },
        { type: "separator" },
        {
          label: "Settings...",
          accelerator: "CmdOrCtrl+,",
          click: () => mainWindow?.webContents.send("menu:open-settings"),
        },
      ],
    },
    {
      label: "View",
      submenu: [
        {
          label: "Open Claude DevTools",
          accelerator: "CmdOrCtrl+Shift+D",
          enabled: fs.existsSync("/Applications/claude-devtools.app"),
          click: () => {
            shell.openPath("/Applications/claude-devtools.app");
          },
        },
      ],
    },
    { role: "editMenu" },
    { role: "windowMenu" },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// App lifecycle
app.whenReady().then(async () => {
  // Packaged builds get the icon from the bundle; dev runs need it set explicitly
  if (!app.isPackaged && app.dock) {
    app.dock.setIcon(path.join(__dirname, "../../build/icon.png"));
  }
  const sessionData = sessionStore.load() || sessionStore.DEFAULT_SESSION;
  createWindow(sessionData);
  buildMenu(sessionData.defaultDangerousMode || false);
});

app.on("window-all-closed", () => {
  ptyManager.killAll();
  app.quit();
});

app.on("before-quit", () => {
  ptyManager.killAll();
});
