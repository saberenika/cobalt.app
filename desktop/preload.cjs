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
});
