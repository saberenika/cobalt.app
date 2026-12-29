const { contextBridge, ipcRenderer } = require("electron");

const apiArg = process.argv.find((arg) => arg.startsWith("--cobalt-api-url="));
const apiURL = apiArg ? apiArg.slice("--cobalt-api-url=".length) : undefined;

if (apiURL) {
    contextBridge.exposeInMainWorld("COBALT_API_URL", apiURL);
}

contextBridge.exposeInMainWorld("cobaltDesktop", {
    platform: process.platform,
    downloadURL: (url) => {
        if (typeof url === "string" && /^https?:\/\//i.test(url)) {
            ipcRenderer.send("cobalt:download-url", url);
        }
    },
    openExternal: (url) => {
        if (typeof url === "string" && /^https?:\/\//i.test(url)) {
            ipcRenderer.send("cobalt:open-external", url);
        }
    },
    getSavePath: () => ipcRenderer.invoke("cobalt:get-save-path"),
    chooseSavePath: () => ipcRenderer.invoke("cobalt:choose-save-path"),
    clearSavePath: () => ipcRenderer.invoke("cobalt:clear-save-path"),
    getAppVersion: () => ipcRenderer.invoke("cobalt:get-app-version"),
    checkForUpdates: () => ipcRenderer.invoke("cobalt:check-for-updates"),
    installUpdate: () => ipcRenderer.invoke("cobalt:install-update"),
    onUpdateProgress: (callback) => {
        if (typeof callback !== "function") return () => {};
        const handler = (_event, info) => callback(info);
        ipcRenderer.on("cobalt:update-progress", handler);
        return () => ipcRenderer.removeListener("cobalt:update-progress", handler);
    },
    showItemInFolder: (filePath) => {
        if (typeof filePath === "string" && filePath.length > 0) {
            ipcRenderer.send("cobalt:show-item-in-folder", filePath);
        }
    },
    onFileSaved: (callback) => {
        if (typeof callback !== "function") return () => {};
        const handler = (_event, info) => callback(info);
        ipcRenderer.on("cobalt:file-saved", handler);
        return () => ipcRenderer.removeListener("cobalt:file-saved", handler);
    },
});
