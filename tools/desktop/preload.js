// Tells the page it is running inside the Windows app (hides "install" tips) and exposes native reminders.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("muscleDesktop", {
  app: true,
  notify(title, body) {
    ipcRenderer.send("atlas-notify", { title, body });
  }
});
