import { readFile, writeFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const folder = path.join(root, 'dist')
const mime = {
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
}
const files = await readdir(path.join(folder, 'assets'))
const data = new Map()
for (const name of files) {
  const format = mime[path.extname(name)]
  if (!format) continue
  const bytes = await readFile(path.join(folder, 'assets', name))
  data.set(name, 'data:' + format + ';base64,' + bytes.toString('base64'))
}
function embed(content) {
  for (const [file, value] of data) {
    // Vite may emit an import.meta.url relative expression for nested assets.
    const exp = file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    content = content.replace(new RegExp('new URL\\(\\s*["\x27`](?:[.]/)?' + exp + '["\x27`]\\s*,\\s*import[.]meta[.]url\\s*\\)[.]href', 'g'), () => JSON.stringify(value))
    content = content.replaceAll('./assets/' + file, () => value).replaceAll('./' + file, () => value)
  }
  return content
}
let html = await readFile(path.join(folder, 'index.html'), 'utf8')
html=html.replace(/\s*<link rel="(?:apple-touch-icon|manifest)"[^>]*>/g,'')
html=html.replace(/\s*<meta (?:property="og:|name="twitter:)[^>]*>/g,'')
for (const file of files) {
  const loc = './assets/' + file
  if (file.endsWith('.js') && html.includes(loc)) {
    const js = embed(await readFile(path.join(folder, 'assets', file), 'utf8'))
    html = html.replace(/<script [^>]+src="[^"]+\.js"[^>]*><\/script>/, () =>
      '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script>')
  }
  if (file.endsWith('.css') && html.includes(loc)) {
    const css = embed(await readFile(path.join(folder, 'assets', file), 'utf8'))
    html = html.replace(/<link [^>]+href="[^"]+\.css"[^>]*>/, () => '<style>' + css + '</style>')
  }
}
html = embed(html)
for (const file of files) {
  if (html.includes(file)) throw Error('Could not embed ' + file)
}
const out = path.join(root, 'Lindängen.html')
await writeFile(out, html)
console.log('Lindängen.html · ' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MB')
