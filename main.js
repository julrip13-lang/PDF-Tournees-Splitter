const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs");

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 950,
    minWidth: 1100,
    minHeight: 750,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile(path.join(__dirname, "index.html"));
}

app.whenReady().then(() => {

  ipcMain.handle("choose-folder", async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openDirectory", "createDirectory"]
    });

    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("save-pdf", async (_, { suggestedName, bytes, folder }) => {
    let target = folder;

    if (!target) {
      const result = await dialog.showOpenDialog({
        properties: ["openDirectory", "createDirectory"]
      });

      if (result.canceled) {
        return { canceled: true };
      }

      target = result.filePaths[0];
    }

    const safeName = suggestedName.replace(/[<>:"/\\|?*]/g, "_");
    const filePath = path.join(target, safeName);

   const pdfBuffer = Buffer.from(bytes);
console.log("PDF reçu :", pdfBuffer.length, "octets");
console.log("En-tête :", pdfBuffer.subarray(0, 8).toString("ascii"));

fs.writeFileSync(filePath, pdfBuffer);

    return {
      canceled: false,
      filePath
    };
  });

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
