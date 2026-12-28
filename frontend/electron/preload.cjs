const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("nexoUpdater", {
  onStatus(callback) {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("updater:status", listener);
    return () => ipcRenderer.removeListener("updater:status", listener);
  },
  restart() {
    ipcRenderer.send("updater:restart");
  },
  check() {
    ipcRenderer.send("updater:check");
  },
  getStatus() {
    return ipcRenderer.invoke("updater:get-status");
  }
});

contextBridge.exposeInMainWorld("nexoCredentials", {
  load: () => ipcRenderer.invoke("credentials:load"),
  save: credentials => ipcRenderer.invoke("credentials:save", credentials),
  clear: () => ipcRenderer.invoke("credentials:clear")
});

contextBridge.exposeInMainWorld("nexoServerUpdater", {
  status: (url, token) => ipcRenderer.invoke("server-updater:status", url, token),
  run: (url, token) => ipcRenderer.invoke("server-updater:run", url, token)
});
