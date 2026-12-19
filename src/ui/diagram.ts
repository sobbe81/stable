import { aidPads } from '../sim/aids'

// All positions use the rider's perspective: the poll is at the top,
// with left and right hands alongside the reins and the calves lower down.
export function aidDiagram(mask:number) {
  const active=(bit:number)=>mask&bit?'#ffde9e':'#8e9d8e'
  const horse=`
    <path d="M182 38Q166 58 166 75C162 94 141 103 136 136C129 170 142 201 161 209Q180 221 199 209C218 201 231 170 224 136C219 103 198 94 194 75Q194 58 182 38Z"
      fill="#936246" stroke="#e1ae78" stroke-width="1.6"/>
    <path d="M169 59Q157 55 157 39L166 47Q166 33 170 24Q180 18 190 24Q194 33 194 47L203 39Q203 55 191 59L188 71H172Z"
      fill="#aa7149" stroke="#e1ae78" stroke-width="1.5"/>
    <path d="M180 62Q168 81 181 98Q187 105 177 136M180 203Q183 212 175 219" fill="none" stroke="#39261e" stroke-width="9" stroke-linecap="round"/>
    <path d="M171 61Q167 83 180 120M174 212L172 220" fill="none" stroke="#533729" stroke-width="3"/>
    <path d="M164 39H196M161 51Q180 60 199 51" fill="none" stroke="#3b241d" stroke-width="3.1"/>
    <rect x="139" y="119" width="82" height="62" rx="14" fill="#204b3c" stroke="#e8c68a" stroke-width="2"/>
    <rect x="148" y="124" width="64" height="52" rx="14" fill="#4a2d21" stroke="#d5975e"/>
    <path d="M163 134Q180 143 197 134L201 165Q180 173 159 165Z" fill="#6a3d2c"/>
    <path d="M132 142H228" stroke="#f3e5c4" opacity=".62" stroke-dasharray="3 3"/>
    <path d="M180 13V2M174 8L180 2 186 8" stroke="#f1dab0" fill="none" stroke-width="2" stroke-linecap="round"/>
  `
  const side=(left:boolean)=>{
    const rein=left?1:2,leg=left?4:8,back=left?16:32
    return `<g transform="${left?'':'translate(360 0) scale(-1 1)'}">
      <path d="M164 40Q148 66 153 94" stroke="${active(rein)}" stroke-width="3" fill="none"/>
      <path d="M131 135L121 176" stroke="#869589" stroke-width="2" stroke-dasharray="3 5"/>
      <path d="M150 91L113 69H97M131 142H97M121 177L107 188H97" stroke="#97a89a" fill="none" stroke-width="1.2"/>
      ${[[rein,153,95],[leg,131,142],[back,121,177]].map(([bit,x,y])=>`
        <circle cx="${x}" cy="${y}" r="${mask&bit?9:5}" fill="${active(bit)}" stroke="#192921" stroke-width="2"/>
        ${mask&bit?`<circle cx="${x}" cy="${y}" r="13" stroke="#ffe0a2" fill="none"/>`:''}`).join('')}</g>`
  }
  return `<figure class="aid-diagram">
    <svg viewBox="0 0 360 224" role="img" aria-label="Ryttarens vy uppifrån. ${aidPads.filter(a=>a.bit&mask).map(a=>a.name).join(' och ')}.">
      ${horse}${side(true)}${side(false)}
      ${['Vänster','Höger'].map((name,i)=>`<text x="${i?308:52}" y="29" class="side-label">${name}</text>`).join('')}
      ${aidPads.map((a,i)=>`<g fill="${active(a.bit)}" font-weight="${mask&a.bit?760:520}">
        <text x="${a.side===1?52:308}" y="${[74,147,193][i>>1]}">${a.label}</text>
      </g>`).join('')}
    </svg>
    <figcaption>Uppifrån · Markeringen visar var du ger hjälpen</figcaption>
  </figure>`
}
