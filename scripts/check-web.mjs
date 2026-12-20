// Check the production paths as resolved by a browser on a project Pages site.
import { readFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const root=new URL('https://example.invalid/stable/')
const all=new Set()
async function scan(dir) {
  for(const entry of await readdir(join('dist',dir),{withFileTypes:true})) {
    const path=join(dir,entry.name)
    if(entry.isDirectory()) {await scan(path);continue}
    assert.ok(entry.isFile() && /\.(?:html|css|js|webmanifest|png|glb|webp|wav|mp3|woff2)$/.test(path), 'Unexpected output '+path)
    assert.ok((await stat(join('dist',path))).size>0,'Empty public file '+path)
    all.add(path)
  }
}
await scan('')
function check(url,base=root) {
  const resolved=new URL(url,base)
  assert.ok(resolved.href.startsWith(root.href),'Asset outside the Pages subdirectory '+url)
  const target=decodeURIComponent(resolved.href.slice(root.href.length))
  assert.ok(all.has(target),'Missing asset '+target)
}
const html=await readFile('dist/index.html','utf8')
for (const [,value] of html.matchAll(/\b(?:href|src)="(.*?)"/g)) check(value)
const meta=Object.fromEntries(Array.from(html.matchAll(/property="og:([^"]+)" content="([^"]+)"/g),m=>[m[1],m[2]]))
assert.equal(meta.url,'https://sobbe81.github.io/stable/')
assert.ok(meta.image.startsWith(meta.url))
const photo=meta.image.slice(meta.url.length)
check(photo)
const png=await readFile(join('dist',photo))
assert.equal(png.readUInt32BE(16),Number(meta['image:width']))
assert.equal(png.readUInt32BE(20),Number(meta['image:height']))
const manifest=JSON.parse(await readFile('dist/site.webmanifest','utf8'))
assert.equal(new URL(manifest.start_url,root).href,root.href)
for(const icon of manifest.icons) check(icon.src)
const library=[...all].filter(name=>/\.(js|css)$/.test(name))
const code=(await Promise.all(library.map(name=>readFile(join('dist',name),'utf8')))).join('\n')
for(const file of all) if(file.startsWith('assets/')) {
  const name=file.split('/').pop()
  assert.ok(html.includes(name)||code.includes(name),'Unreferenced asset '+file)
}
for (const [,value] of code.matchAll(/['"\x60(](\.{0,2}\/(?:assets\/)?[^"'\x60()\s/]+\.(?:glb|webp|wav|mp3|woff2))['"\x60)]/g)) {
  check(value,new URL('assets/chunk.js',root))
}
console.log(all.size+' files ready under /stable/')
