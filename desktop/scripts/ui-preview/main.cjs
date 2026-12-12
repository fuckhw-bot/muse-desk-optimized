// Renders the real renderer (fixture data) and captures dist/ui-preview-desktop.png.
// Run via: node scripts/generate-ui-preview.mjs   (after npm run build:renderer)
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1280, height: 800, useContentSize: true, show: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: false, sandbox: false },
  });
  await win.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  await new Promise((r) => setTimeout(r, 1800));
  const img = await win.webContents.capturePage();
  const out = path.join(__dirname, '..', '..', '..', 'dist', 'ui-preview-desktop.png');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, img.toPNG());
  console.log('wrote', out);
  app.quit();
});
