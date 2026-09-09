const { app, BrowserWindow, dialog, shell } = require("electron");
const { spawn } = require("child_process");
const http = require("http");
const path = require("path");
const fs = require("fs");

const PORT = Number(process.env.WHOLECHAIN_DESKTOP_PORT || 3456);
const HOST = "127.0.0.1";

/** @type {import('child_process').ChildProcess | null} */
let serverProcess = null;
/** @type {BrowserWindow | null} */
let mainWindow = null;
let shuttingDown = false;

function repoRoot() {
  return path.join(__dirname, "..");
}

function standaloneServerPath() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "standalone", "server.js");
  }
  return path.join(repoRoot(), ".next", "standalone", "server.js");
}

function standaloneCwd() {
  return path.dirname(standaloneServerPath());
}

function iconPath() {
  const candidates = app.isPackaged
    ? [
        path.join(process.resourcesPath, "build", "icon.icns"),
        path.join(process.resourcesPath, "build", "icon.png"),
      ]
    : [
        path.join(repoRoot(), "build", "icon.icns"),
        path.join(repoRoot(), "build", "icon.png"),
      ];
  return candidates.find((candidate) => fs.existsSync(candidate));
}

function waitForServer(url, attempts = 120, delayMs = 400) {
  return new Promise((resolve, reject) => {
    let tries = 0;
    const tick = () => {
      tries += 1;
      const req = http.get(url, (res) => {
        res.resume();
        resolve(undefined);
      });
      req.on("error", () => {
        if (tries >= attempts) {
          reject(new Error(`Server did not start at ${url}`));
          return;
        }
        setTimeout(tick, delayMs);
      });
    };
    tick();
  });
}

function startServer() {
  const env = {
    ...process.env,
    PORT: String(PORT),
    HOSTNAME: HOST,
    ELECTRON_RUN: "1",
  };

  if (app.isPackaged) {
    const serverJs = standaloneServerPath();
    if (!fs.existsSync(serverJs)) {
      throw new Error(
        `Packaged server missing at ${serverJs}. Rebuild with npm run desktop:build.`
      );
    }
    serverProcess = spawn(process.execPath, [serverJs], {
      cwd: standaloneCwd(),
      env: {
        ...env,
        ELECTRON_RUN_AS_NODE: "1",
      },
      stdio: "pipe",
    });
  } else {
    const nextBin = path.join(repoRoot(), "node_modules", "next", "dist", "bin", "next");
    serverProcess = spawn(process.execPath, [nextBin, "dev", "-H", HOST, "-p", String(PORT)], {
      cwd: repoRoot(),
      env: {
        ...env,
        ELECTRON_RUN_AS_NODE: "1",
      },
      stdio: "pipe",
    });
  }

  serverProcess.stdout?.on("data", (chunk) => {
    process.stdout.write(`[next] ${chunk}`);
  });
  serverProcess.stderr?.on("data", (chunk) => {
    process.stderr.write(`[next] ${chunk}`);
  });
  serverProcess.on("exit", (code) => {
    serverProcess = null;
    if (!shuttingDown && code && code !== 0) {
      dialog.showErrorBox(
        "wholechain AI",
        `The local server stopped unexpectedly (code ${code}).`
      );
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: "wholechain AI",
    backgroundColor: "#ffffff",
    icon: iconPath(),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    show: false,
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  return mainWindow.loadURL(`http://${HOST}:${PORT}`);
}

async function boot() {
  try {
    startServer();
    await waitForServer(`http://${HOST}:${PORT}`);
    await createWindow();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    dialog.showErrorBox("wholechain AI failed to start", message);
    app.quit();
  }
}

function stopServer() {
  shuttingDown = true;
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill("SIGTERM");
    serverProcess = null;
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(boot);

  app.on("before-quit", stopServer);
  app.on("window-all-closed", () => {
    stopServer();
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0 && !serverProcess) {
      shuttingDown = false;
      boot();
    } else if (mainWindow) {
      mainWindow.show();
    }
  });
}
