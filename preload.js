const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("pdfApp", {
  chooseFolder: () => ipcRenderer.invoke("choose-folder"),
  savePdf: (data) => ipcRenderer.invoke("save-pdf", data)
});
