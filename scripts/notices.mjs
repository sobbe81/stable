import { readFile,writeFile } from 'node:fs/promises'

const deps={
  'Three.js':'three/LICENSE',
  'meshoptimizer':'gltfpack/LICENSE.md',
  'Lucide och Feather':'lucide/LICENSE',
  'Manrope':'@fontsource-variable/manrope/LICENSE',
  'Newsreader':'@fontsource-variable/newsreader/LICENSE',
}
const text=await Promise.all(Object.entries(deps).map(async([title,file])=>[
  title,'-'.repeat(title.length),await readFile('node_modules/'+file,'utf8')
].join('\n')))
await writeFile('docs/licenser.txt',text.join('\n\n'))
