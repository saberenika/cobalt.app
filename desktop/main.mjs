import {
    app,
    BrowserWindow,
    Menu,
    dialog,
    ipcMain,
    session,
    shell,
} from "electron";

import { spawn } from "node:child_process";
import {
    appendFileSync,
    createReadStream,
    existsSync,
    mkdirSync,
    readFileSync,
    statSync,
    writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDev = !app.isPackaged;
const resourcesRoot = isDev ? path.join(__dirname, "resources") : process.resourcesPath;
const webDir = path.join(resourcesRoot, "web");
const apiDir = path.join(resourcesRoot, "api", "app");

const APP_NAME = "cobalt";
const API_START_TIMEOUT_MS = 45_000;
const WEB_START_TIMEOUT_MS = 15_000;

let mainWindow = null;
let apiProcess = null;
let webServer = null;
let apiURL = null;
let webURL = null;
let logFile = null;

const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json",
    ".wasm": "application/wasm",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".mp3": "audio/mpeg",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".xml": "application/xml",
    ".txt": "text/plain; charset=utf-8",
};

const log = (...args) => {
    const line = `[${new Date().toISOString()}] ${args.join(" ")}\n`;
    try {
        if (logFile) appendFileSync(logFile, line);
    } catch {}
};

// ---------------------------------------------------------------------------
// persisted desktop settings (currently: download folder)
// ---------------------------------------------------------------------------

const desktopSettingsFile = () => path.join(app.getPath("userData"), "settings.json");

const readDesktopSettings = () => {
    try {
        return JSON.parse(readFileSync(desktopSettingsFile(), "utf8")) || {};
    } catch {
        return {};
    }
};

const writeDesktopSettings = (settings) => {
    try {
        const file = desktopSettingsFile();
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, JSON.stringify(settings, null, 2), "utf8");
        return true;
    } catch {
        return false;
    }
};

const getSavePath = () => {
    const savePath = readDesktopSettings().savePath;
    return typeof savePath === "string" && savePath.length > 0 ? savePath : null;
};

const uniquePath = (dir, filename) => {
    const target = path.join(dir, filename);
    if (!existsSync(target)) return target;

    const ext = path.extname(filename);
    const base = path.basename(filename, ext);

    for (let i = 1; i < 10000; i++) {
        const candidate = path.join(dir, `${base} (${i})${ext}`);
        if (!existsSync(candidate)) return candidate;
    }

    return target;
};

const findFreePort = () =>
    new Promise((resolve, reject) => {
        const probe = net.createServer();
        probe.unref();
        probe.on("error", reject);
        probe.listen(0, "127.0.0.1", () => {
            const { port } = probe.address();
            probe.close(() => resolve(port));
        });
    });

const waitForHttp = async (url, timeoutMs, isReady) => {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
        try {
            const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
            if (response.ok) {
                if (!isReady) return true;
                const body = await response.text();
                if (isReady(body)) return true;
            }
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 150));
    }
    return false;
};

// ---------------------------------------------------------------------------
// bundled cobalt api
// ---------------------------------------------------------------------------

const startApi = async () => {
    const entry = path.join(apiDir, "src", "cobalt.js");
    if (!existsSync(entry)) {
        throw new Error(`bundled api not found at ${entry}`);
    }

    const port = await findFreePort();
    const url = `http://127.0.0.1:${port}`;

    log("starting api on", url);

    const env = {
        ...process.env,
        ELECTRON_RUN_AS_NODE: "1",
        // a packaged app has no shell PATH; keep node's dir first
        API_URL: `${url}/`,
        API_PORT: String(port),
        API_LISTEN_ADDRESS: "127.0.0.1",
        API_INSTANCE_COUNT: "1",
        CORS_WILDCARD: "1",
        RATELIMIT_WINDOW: "60",
        RATELIMIT_MAX: "120",
        SESSION_RATELIMIT_MAX: "120",
        TUNNEL_RATELIMIT_MAX: "240",
        DURATION_LIMIT: "10800",
        TUNNEL_LIFESPAN: "90",
        COBALT_GIT_BRANCH: "desktop",
        COBALT_GIT_COMMIT: app.getVersion(),
    };
    delete env.API_ENV_FILE;
    delete env.API_REDIS_URL;
    delete env.API_KEY_URL;
    delete env.TURNSTILE_SITEKEY;
    delete env.TURNSTILE_SECRET;
    delete env.JWT_SECRET;
    delete env.FREEBIND_CIDR;

    apiProcess = spawn(process.execPath, [entry], {
        cwd: apiDir,
        env,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
    });

    apiProcess.stdout.on("data", (chunk) => log("[api]", chunk.toString().trim()));
    apiProcess.stderr.on("data", (chunk) => log("[api!]", chunk.toString().trim()));

    apiProcess.on("exit", (code, signal) => {
        log(`api exited code=${code} signal=${signal}`);
        apiProcess = null;
    });

    const ready = await waitForHttp(`${url}/`, API_START_TIMEOUT_MS, (body) => {
        try {
            return "cobalt" in JSON.parse(body);
        } catch {
            return false;
        }
    });

    if (!ready) {
        throw new Error("the bundled cobalt api did not start in time");
    }

    apiURL = url;
    log("api ready on", url);
    return url;
};

const stopApi = () => {
    if (!apiProcess) return;
    try {
        apiProcess.kill();
    } catch {}
    apiProcess = null;
};

// ---------------------------------------------------------------------------
// static web server (serves the built frontend with the headers cobalt expects)
// ---------------------------------------------------------------------------

const serveStatic = (webRoot) => {
    const server = createServer((req, res) => {
        const headers = {
            "Cross-Origin-Opener-Policy": "same-origin",
            "Cross-Origin-Embedder-Policy": "require-corp",
        };

        if (req.method !== "GET" && req.method !== "HEAD") {
            res.writeHead(405, headers);
            res.end();
            return;
        }

        let pathname;
        try {
            pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
        } catch {
            res.writeHead(400, headers);
            res.end();
            return;
        }

        const normalized = path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
        let filePath = path.join(webRoot, normalized);

        if (!filePath.startsWith(webRoot)) {
            res.writeHead(403, headers);
            res.end();
            return;
        }

        let found = false;
        try {
            if (existsSync(filePath) && statSync(filePath).isFile()) {
                found = true;
            }
        } catch {}

        if (!found) {
            // sveltekit static build: prerendered pages end with .html,
            // anything else falls back to the 404 shell (spa fallback)
            const candidates = [
                `${filePath}.html`,
                path.join(filePath, "index.html"),
            ];
            for (const candidate of candidates) {
                if (existsSync(candidate) && statSync(candidate).isFile()) {
                    filePath = candidate;
                    found = true;
                    break;
                }
            }
        }

        let status = 200;
        if (!found) {
            const fallback = path.join(webRoot, "404.html");
            const index = path.join(webRoot, "index.html");
            filePath = existsSync(fallback) ? fallback : index;
            if (!existsSync(filePath)) {
                res.writeHead(404, headers);
                res.end("not found");
                return;
            }
            status = existsSync(fallback) ? 200 : 404;
        }

        const extension = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[extension] || "application/octet-stream";

        res.writeHead(status, {
            ...headers,
            "Content-Type": contentType,
            "Cache-Control": extension === ".html" ? "no-cache" : "public, max-age=3600",
        });

        if (req.method === "HEAD") {
            res.end();
            return;
        }

        createReadStream(filePath)
            .on("error", () => {
                if (!res.headersSent) res.writeHead(500, headers);
                res.end();
            })
            .pipe(res);
    });

    return new Promise((resolve, reject) => {
        server.on("error", reject);
        server.listen(0, "127.0.0.1", () => {
            const { port } = server.address();
            resolve({ server, url: `http://127.0.0.1:${port}` });
        });
    });
};

const startWeb = async () => {
    if (!existsSync(path.join(webDir, "index.html"))) {
        throw new Error(`built frontend not found at ${webDir}`);
    }
    const { server, url } = await serveStatic(webDir);
    webServer = server;
    webURL = url;
    log("web ready on", url);
    return url;
};

// ---------------------------------------------------------------------------
// window, downloads, navigation
// ---------------------------------------------------------------------------

const openExternal = (url) => {
    log("open external:", url);
    shell.openExternal(url).catch((error) => {
        log("open external failed:", error?.message || error);
    });
};

const buildMenu = () => {
    const isMac = process.platform === "darwin";
    const template = [
        ...(isMac
            ? [
                  {
                      label: APP_NAME,
                      submenu: [
                          { role: "about" },
                          { type: "separator" },
                          { role: "services" },
                          { type: "separator" },
                          { role: "hide" },
                          { role: "hideOthers" },
                          { role: "unhide" },
                          { type: "separator" },
                          { role: "quit" },
                      ],
                  },
              ]
            : []),
        {
            label: "File",
            submenu: [isMac ? { role: "close" } : { role: "quit" }],
        },
        {
            label: "Edit",
            submenu: [
                { role: "undo" },
                { role: "redo" },
                { type: "separator" },
                { role: "cut" },
                { role: "copy" },
                { role: "paste" },
                ...(isMac
                    ? [{ role: "pasteAndMatchStyle" }, { role: "delete" }, { role: "selectAll" }]
                    : [{ role: "delete" }, { type: "separator" }, { role: "selectAll" }]),
            ],
        },
        {
            label: "View",
            submenu: [
                { role: "reload" },
                { role: "forceReload" },
                { type: "separator" },
                { role: "resetZoom" },
                { role: "zoomIn" },
                { role: "zoomOut" },
                { type: "separator" },
                { role: "togglefullscreen" },
                ...(isDev ? [{ type: "separator" }, { role: "toggleDevTools" }] : []),
            ],
        },
        {
            label: "Window",
            submenu: [
                { role: "minimize" },
                { role: "zoom" },
                ...(isMac ? [{ type: "separator" }, { role: "front" }] : [{ role: "close" }]),
            ],
        },
        {
            role: "help",
            submenu: [
                {
                    label: "cobalt.tools",
                    click: () => openExternal("https://cobalt.tools"),
                },
                {
                    label: "Source code",
                    click: () => openExternal("https://github.com/imputnet/cobalt"),
                },
            ],
        },
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
};

const isLocalUrl = (url) => {
    try {
        const parsed = new URL(url);
        return (
            (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") &&
            url.startsWith(apiURL || "\0")
        );
    } catch {
        return false;
    }
};

const createWindow = () => {
    const windowIcon = path.join(resourcesRoot, "icon.png");
    mainWindow = new BrowserWindow({
        width: 1100,
        height: 760,
        minWidth: 480,
        minHeight: 480,
        show: false,
        backgroundColor: "#000000",
        title: APP_NAME,
        ...(existsSync(windowIcon) ? { icon: windowIcon } : {}),
        autoHideMenuBar: false,
        webPreferences: {
            preload: path.join(__dirname, "preload.cjs"),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
            spellcheck: false,
            additionalArguments: [`--cobalt-api-url=${apiURL}`],
        },
    });

    mainWindow.once("ready-to-show", () => mainWindow.show());

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (isLocalUrl(url)) {
            mainWindow.webContents.downloadURL(url);
        } else if (/^https?:\/\//i.test(url)) {
            openExternal(url);
        }
        return { action: "deny" };
    });

    mainWindow.webContents.on("will-navigate", (event, url) => {
        if (!webURL || url.startsWith(webURL)) return;
        event.preventDefault();
        if (/^https?:\/\//i.test(url)) {
            openExternal(url);
        }
    });

    mainWindow.on("closed", () => {
        mainWindow = null;
    });

    mainWindow.loadURL(webURL);
};

const setupDownloads = () => {
    // headless/automated runs can skip the native save dialog
    const autoSaveDir = process.env.COBALT_AUTOSAVE_DIR;

    session.defaultSession.on("will-download", (event, item) => {
        const filename = item.getFilename() || "cobalt-download";

        const reportSaved = () => {
            item.once("done", (_event, state) => {
                if (state !== "completed") return;
                const savedPath = item.getSavePath();
                if (!savedPath || !mainWindow) return;
                mainWindow.webContents.send("cobalt:file-saved", {
                    filename,
                    path: savedPath,
                });
            });
        };

        if (autoSaveDir) {
            item.setSavePath(path.join(autoSaveDir, filename));
            reportSaved();
            return;
        }

        // user configured download folder (settings -> downloads)
        const saveDir = getSavePath();
        if (saveDir) {
            try {
                mkdirSync(saveDir, { recursive: true });
                item.setSavePath(uniquePath(saveDir, filename));
                reportSaved();
                return;
            } catch {}
        }

        const defaultPath = path.join(app.getPath("downloads"), filename);

        const target = dialog.showSaveDialogSync(mainWindow || undefined, {
            title: "Save file",
            defaultPath,
            buttonLabel: "Save",
        });

        if (!target) {
            item.cancel();
            return;
        }

        item.setSavePath(target);
        reportSaved();
    });
};

// ---------------------------------------------------------------------------
// lifecycle
// ---------------------------------------------------------------------------

const fatal = (error) => {
    const message = error?.message || String(error);
    log("fatal:", message);
    dialog.showErrorBox(
        "cobalt could not start",
        `${message}\n\nIf this keeps happening, check the log at:\n${logFile || app.getPath("userData")}`
    );
    app.quit();
};

const start = async () => {
    const logsDir = path.join(app.getPath("userData"), "logs");
    try {
        mkdirSync(logsDir, { recursive: true });
        logFile = path.join(logsDir, "desktop.log");
    } catch {}

    log(`starting cobalt desktop ${app.getVersion()} (${process.platform}/${process.arch}) packaged=${app.isPackaged}`);

    try {
        await startApi();
        await startWeb();
    } catch (error) {
        return fatal(error);
    }

    setupDownloads();
    buildMenu();
    createWindow();
};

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

    ipcMain.on("cobalt:open-external", (event, url) => {
        if (
            mainWindow &&
            typeof url === "string" &&
            /^https?:\/\//i.test(url) &&
            event.sender === mainWindow.webContents
        ) {
            openExternal(url);
        }
    });

    ipcMain.on("cobalt:download-url", (event, url) => {
        if (
            mainWindow &&
            typeof url === "string" &&
            /^https?:\/\//i.test(url) &&
            event.sender === mainWindow.webContents
        ) {
            mainWindow.webContents.downloadURL(url);
        }
    });

    ipcMain.on("cobalt:show-item-in-folder", (event, filePath) => {
        if (
            mainWindow &&
            typeof filePath === "string" &&
            filePath.length > 0 &&
            event.sender === mainWindow.webContents &&
            existsSync(filePath)
        ) {
            shell.showItemInFolder(filePath);
        }
    });

    ipcMain.handle("cobalt:get-save-path", () => getSavePath());

    ipcMain.handle("cobalt:choose-save-path", async () => {
        const current = getSavePath();

        const result = await dialog.showOpenDialog(mainWindow || undefined, {
            title: "Choose download folder",
            buttonLabel: "Use this folder",
            defaultPath: current || app.getPath("downloads"),
            properties: ["openDirectory", "createDirectory"],
        });

        const dir = result.filePaths?.[0];
        if (result.canceled || !dir) return current;

        const settings = readDesktopSettings();
        settings.savePath = dir;
        writeDesktopSettings(settings);
        return dir;
    });

    ipcMain.handle("cobalt:clear-save-path", () => {
        const settings = readDesktopSettings();
        delete settings.savePath;
        writeDesktopSettings(settings);
        return null;
    });

    ipcMain.handle("cobalt:get-app-version", () => ({
        version: app.getVersion(),
        platform: process.platform,
        arch: process.arch,
    }));

    ipcMain.handle("cobalt:check-for-updates", async () => {
        const current = app.getVersion();

        const parse = (v) => {
            const m = String(v || "").trim().match(/^v?(\d+(?:\.\d+)*)/i);
            return m ? m[1].split(".").map(Number) : [];
        };

        const pickAsset = (assets) => {
            const find = (re) => assets.find((a) => re.test(a?.name || ""))?.browser_download_url;
            if (process.platform === "darwin") {
                return process.arch === "arm64"
                    ? (find(/macos-apple-silicon\.dmg$/i) || find(/macos-arm64\.dmg$/i) || find(/macos[^/]*\.dmg$/i))
                    : (find(/macos-intel\.dmg$/i) || find(/macos-x64\.dmg$/i) || find(/macos[^/]*\.dmg$/i));
            }
            if (process.platform === "win32") {
                return find(/windows-x64-setup\.exe$/i) || find(/windows[^/]*\.(exe|msi)$/i);
            }
            if (process.platform === "linux") {
                return find(/linux-x64\.AppImage$/i) || find(/linux[^/]*\.(appimage|deb|rpm)$/i);
            }
            return undefined;
        };

        try {
            const res = await fetch("https://api.github.com/repos/saberenika/cobalt.app/releases/latest", {
                headers: {
                    "user-agent": `cobalt-desktop/${current}`,
                    "accept": "application/vnd.github+json",
                },
                signal: AbortSignal.timeout(15000),
            });

            if (!res.ok) {
                return {
                    ok: false,
                    current,
                    error: res.status === 404 ? "no releases found yet" : `github returned ${res.status}`,
                };
            }

            const release = await res.json();
            const tag = String(release.tag_name || release.name || "");
            const latest = tag.match(/^v?(\d+(?:\.\d+)*)/i)?.[1] || tag.replace(/^v/i, "");
            const a = parse(latest), b = parse(current);

            let hasUpdate = false;
            for (let i = 0; i < Math.max(a.length, b.length); i++) {
                const x = a[i] || 0, y = b[i] || 0;
                if (x !== y) { hasUpdate = x > y; break; }
            }

            return {
                ok: true,
                current,
                latest,
                hasUpdate,
                name: release.name || "",
                url: release.html_url || "https://github.com/saberenika/cobalt.app/releases",
                downloadUrl: pickAsset(release.assets || []) || release.html_url,
                publishedAt: release.published_at || null,
            };
        } catch (error) {
            return {
                ok: false,
                current,
                error: error?.name === "TimeoutError" || error?.name === "AbortError"
                    ? "github took too long to respond"
                    : "couldn't reach github",
            };
        }
    });

    app.whenReady().then(() => {
        if (process.platform === "darwin") {
            app.setAboutPanelOptions({
                applicationName: APP_NAME,
                applicationVersion: app.getVersion(),
                copyright: "cobalt by imput; desktop app by Samuel Aberenika",
                credits: "desktop app for macOS, Windows and Linux by Samuel Aberenika — github.com/saberenika\n\nbuilt on cobalt, made by the cobalt team (imput) — github.com/imputnet/cobalt. thank you for making it and keeping it open.\n\nunofficial desktop wrapper, not affiliated with or endorsed by imput.",
            });
        }
        start();
    });

    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0 && webURL) {
            createWindow();
        }
    });

    app.on("window-all-closed", () => {
        if (process.platform !== "darwin") {
            app.quit();
        }
    });

    app.on("before-quit", () => {
        stopApi();
    });

    process.on("exit", stopApi);
}
