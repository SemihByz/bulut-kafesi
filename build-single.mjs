import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const htmlPath = path.join(__dirname, 'index.html');
const cssPath = path.join(__dirname, 'engine', 'studio.css');
const engineJsPath = path.join(__dirname, 'engine', 'deck-engine.js');
const demosJsPath = path.join(__dirname, 'engine', 'studio-demos.js');
const outPath = path.join(__dirname, 'sunum-tek-dosya.html');

let html = fs.readFileSync(htmlPath, 'utf8');
const css = fs.readFileSync(cssPath, 'utf8');
const engineJs = fs.readFileSync(engineJsPath, 'utf8');
const demosJs = fs.readFileSync(demosJsPath, 'utf8');

html = html.replace(
  '<link rel="stylesheet" href="./engine/studio.css" />',
  () => `<style>\n${css}\n</style>`
);

html = html.replace(
  '<script src="./engine/deck-engine.js"></script>',
  () => `<script>\n${engineJs}\n</script>`
);

html = html.replace(
  '<script src="./engine/studio-demos.js"></script>',
  () => `<script>\n${demosJs}\n</script>`
);

fs.writeFileSync(outPath, html, 'utf8');

const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Tek dosya HTML oluşturuldu: ${outPath} (${sizeKb} KB)`);
