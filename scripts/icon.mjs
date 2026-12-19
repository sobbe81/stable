import { writeFile } from 'node:fs/promises'
import { Resvg } from '@resvg/resvg-js'
import { markLines } from '../src/ui/mark.ts'

const logo=`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>
 <radialGradient id="forest" cx=".28" cy=".1" r=".99" fx=".21" fy=".2">
 <stop stop-color="#325b49"/><stop offset=".56" stop-color="#163d32"/><stop offset="1" stop-color="#0d231f"/>
 </radialGradient>
 <linearGradient id="brass" x1=".2" y1="0" x2=".64" y2="1">
 <stop stop-color="#f8dc9d"/><stop offset=".23" stop-color="#fff5cc"/><stop offset=".43" stop-color="#eac783"/>
 <stop offset=".72" stop-color="#ffdea1"/><stop offset="1" stop-color="#c8914c"/>
 </linearGradient>
 <filter id="shadow" filterUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><feGaussianBlur stdDeviation="17"/></filter>
</defs>
<rect x="101" y="126" width="822" height="822" rx="188" fill="#030b0b" fill-opacity=".29" filter="url(#shadow)"/>
<rect x="100" y="100" width="824" height="824" rx="187" fill="url(#forest)" stroke="#486c57" stroke-width="4"/>
<rect x="139" y="139" width="746" height="746" rx="153" fill="none" stroke="url(#brass)" stroke-width="6" opacity=".91"/>
<rect x="154" y="154" width="716" height="716" rx="137" fill="none" stroke="url(#brass)" stroke-width="2" opacity=".49"/>
<g transform="translate(149 128) scale(11.45 11.48)" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.53" stroke="url(#brass)" fill="none">
${markLines.map(d=>`<path d="${d}"/>`).join('')}
</g>
<path d="M302 284q8 48 48 54-40 5-48 54-7-49-47-54 40-6 47-54" fill="url(#brass)"/>
</svg>`

const full=logo.replace('viewBox="0 0 1024 1024"','viewBox="105 105 814 814"')
  .replace('<rect x="101"', '<rect width="1024" height="1024" fill="url(#forest)"/><rect x="101"')
for(const size of [96,180,192,512]) {
  const png=new Resvg(size===96?logo:full,{fitTo:{mode:'width',value:size}}).render().asPng()
  await writeFile(size===96?'assets/club.png':`public/touch-${size}.png`,png)
}
