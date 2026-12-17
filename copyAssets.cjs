// Copy static extension assets without relying on shell-specific commands.
const fs = require('node:fs');
const path = require('node:path');

const assets = {
  webviews: ['webview.css'],
  geometry: ['geometryWebview.html', 'geometryWebview.css'],
  table: ['tableWebview.html', 'tableWebview.css']
};

const target = process.argv[2];
if (target === 'fixtures') {
  fs.mkdirSync(path.join(__dirname, 'out', 'test'), { recursive: true });
  fs.cpSync(path.join(__dirname, 'src', 'test', 'fixtures'),
    path.join(__dirname, 'out', 'test', 'fixtures'), { recursive: true });
} else if (Object.prototype.hasOwnProperty.call(assets, target)) {
  const src = path.join(__dirname, 'src', 'webviews', 'src');
  const dst = path.join(__dirname, 'out', 'webviews', 'src');
  fs.mkdirSync(dst, { recursive: true });
  for (const asset of assets[target]) {
    fs.copyFileSync(path.join(src, asset), path.join(dst, asset));
  }
} else {
  throw new Error('Expected copy target: webviews, geometry, table or fixtures.');
}
