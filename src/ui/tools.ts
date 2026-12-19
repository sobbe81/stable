// Small equipment illustrations for the tool in hand and the grooming tray.
const line=(x:number,y:number,u:number,v:number)=>`<path d="M${x} ${y}L${u} ${v}"/>`
const bristles=Array.from({length:19},(_,i)=>line(11+2.35*i,32,8+2.61*i,46+Math.sin(i)*1.5)).join('')
const brush=`<g stroke="#debb81" stroke-width="2.8">${bristles}</g><g stroke="#9d7646" stroke-width=".75">${bristles}</g>
  <rect x="7" y="23" width="50" height="13" rx="5" fill="#985435" stroke="#542f21" stroke-width="2"/>
  <rect x="8" y="22" width="48" height="8" rx="4" fill="#e7ae6d"/>
  <path d="M10 24H52" stroke="#ffe0a6" stroke-width="2"/>`
const metal=`<path d="M9 33Q31 54 54 31L51 19 14 17Z" fill="#a2aaa3" stroke="#464d4b"/>
  <path d="M10 28L53 28M14 33H51M18 37H46" stroke="#3b5350" stroke-width="2.5"/>
  <rect x="6" y="18" width="52" height="9" rx="3" fill="#d2c8a9"/>
  <path d="M15 22Q32 5 49 22" fill="none" stroke="#41675a" stroke-width="7"/>`
const belt=`<path d="M20 6Q12 16 15 50L23 57 42 57 50 50Q50 19 44 6L20 6Z" fill="#452d26" stroke="#d19b66" stroke-width="1.7"/>
  <path d="M22 14L21 48 41 50 43 14Z" fill="#734231"/>
  <path d="M15 19L50 22M14 37L50 40" stroke="#281e1b" stroke-width="8"/>
  <path d="M41 19L51 20V25L41 24ZM40 37L50 38V43L40 42Z" fill="none" stroke="#e9c780" stroke-width="2"/>`
const halter=`<g fill="none" stroke="#77b3a5" stroke-width="5">
  <path d="M20 42L11 21C10 6 36 4 43 18L50 41M12 19L44 25 43 43M21 43L42 25"/>
  <ellipse cx="34" cy="45" rx="18" ry="8"/></g>
  <g stroke="#edc583" fill="#b88749" stroke-width="2"><circle cx="12" cy="20" r="3"/><circle cx="43" cy="24" r="3"/><circle cx="19" cy="42" r="3"/></g>`
const saddle=`<path d="M8 16Q21 27 54 17V41Q54 51 46 51H11Q7 51 7 46Z" stroke="#d7a85c" stroke-width="2" fill="#2b6253"/>
  <path d="M9 10Q25 23 48 12L55 19 51 23Q44 19 47 36T28 46Q21 43 25 25L12 23Q3 18 9 10Z" fill="#935235" stroke="#301f16" stroke-width="2"/>
  <path d="M12 14Q23 24 48 16M28 42Q22 34 31 25" stroke="#cf9260" fill="none" stroke-width="3"/>
  <path d="M35 21L36 42" stroke="#331e16" stroke-width="3.5"/>
  <path d="M36 40Q30 42 30 53H43Q43 42 36 40Z" fill="none" stroke="#e2dec8" stroke-width="2.5"/>`
const tools:Record<string,string>={
  brush,rub:brush.replaceAll('#debb81','#fbefdb')+'<path d="M16 28Q32 -1 48 28" stroke="#246355" stroke-width="7" fill="none"/>',
  mane:brush.replaceAll('#debb81','#e5dac9').replaceAll('#e7ae6d','#86b2a1'),
  pick:`<path d="M30 33L17 48Q13 53 7 42L1 32Q8 38 14 42L26 27Z" fill="#dad6ba" stroke="#8f8e7c"/>
    <path d="M20 30L42 7Q48 1 54 7T54 19L30 40Z" fill="#307566" stroke="#d1ceb0" stroke-width="2"/>
    <path d="M26 30L46 10M32 29L47 14" stroke="#8cc0af" stroke-width="2"/><circle cx="50" cy="12" r="3" fill="#16382e"/>`,
  clean:metal,boots:belt,halter,saddle,bridle:halter.replaceAll('#77b3a5','#996547')+
   '<g stroke="#e6d5aa" stroke-width="2.7" fill="none"><circle cx="16" cy="49" r="6"/><circle cx="52" cy="48" r="6"/><path d="M17 49Q32 62 52 48"/></g>',
  sponge:`<path d="M9 19L47 12Q58 13 58 22L57 43 15 52Q6 48 6 42Z" fill="#d49638"/>
    <path d="M6 22Q6 15 12 14L47 8Q55 8 57 14L58 29 14 37Q8 37 7 33Z" fill="#fadb85"/>
    <g fill="#c3913e">${Array.from({length:16},(_,i)=>`<circle cx="${11+i*23%42}" cy="${20+i*11%12-i*.48}" r="${.74+i%3*.45}"/>`).join('')}</g>`,
  rinse:`<path d="M8 19L15 51Q31 60 49 51L56 19Z" fill="#578f82" stroke="#19322a" stroke-width="2"/>
    <ellipse cx="32" cy="19" rx="24" ry="8.5" fill="#b2d8d6" stroke="#7ab5a8" stroke-width="3"/>
    <path d="M8 20Q32 -13 56 20" fill="none" stroke="#eee0bf" stroke-width="2.5"/>
    <path d="M15 30L19 47" stroke="#8bbcaf" stroke-width="3"/>`,
}
export function equipment(name:string) {
  return `<svg aria-hidden="true" class="equip" viewBox="0 0 64 64" stroke-linecap="round" stroke-linejoin="round">${tools[name]??brush}</svg>`
}

// Six separate pockets lie in the two collateral grooves. The dark V is
// the frog, which the pick must go around, not through.
export const pockets=[[65,73],[69,123],[89,170],[175,73],[171,123],[151,170]] as const
const shoeHole=[[-74,86],[-66,134],[-47,183],[-22,211],[22,211],[47,183],[66,134],[74,86]]
export function hoofPlate(name:string) {
  return `<svg id="hoof" viewBox="0 0 240 267" role="img" aria-label="${name}. Kratsa på båda sidor om strålen ned mot tån.">
    <defs>
      <radialGradient id="horn"><stop stop-color="#684632"/><stop offset=".7" stop-color="#a6825a"/><stop offset="1" stop-color="#4f3828"/></radialGradient>
      <linearGradient id="rim" x2=".28" y2="1"><stop stop-color="#625344"/><stop offset=".32" stop-color="#c1b698"/><stop offset=".57" stop-color="#746853"/><stop offset=".84" stop-color="#c2ad8a"/><stop offset="1" stop-color="#826e4d"/></linearGradient>
      <linearGradient id="frog" x2=".65" y2=".84"><stop stop-color="#856147"/><stop offset=".35" stop-color="#53382a"/><stop offset=".75" stop-color="#7e5b3c"/><stop offset="1" stop-color="#523526"/></linearGradient>
    </defs>
    <path d="M29 70Q32 19 79 21Q105 18 120 30Q135 18 161 21Q208 19 211 70C227 152 195 231 120 235C45 231 13 152 29 70" fill="url(#horn)" stroke="#271e16" stroke-width="5"/>
    <path d="M42 54C13 164 62 225 120 225S226 164 198 54" fill="none" stroke="#37281f" stroke-width="22"/>
    <path d="M42 54C13 164 62 225 120 225S226 164 198 54" fill="none" stroke="url(#rim)" stroke-width="17"/>
    <path d="M52 62C22 159 75 213 120 213S218 159 188 62" fill="none" stroke="#dcc391" stroke-width="3"/>
    ${shoeHole.map(([dx,y])=>`<rect x="${dx+116}" y="${y-4}" width="8" height="9" rx="2" fill="#392f26" stroke="#b09b7b" transform="rotate(${-dx*(y-80)*.007},${dx+120},${y})"/>`).join('')}
    <path d="M70 45Q45 125 105 190L120 195 135 190Q195 125 170 45Q147 16 120 39Q93 16 70 45Z" fill="#362719"/>
    <path d="M73 40Q105 17 120 59Q135 17 167 40Q161 133 120 190Q79 133 73 40Z" fill="url(#frog)" stroke="#976c49" stroke-width="2"/>
    <path d="M104 44Q117 66 120 114Q123 66 136 44Q125 44 120 54Q115 44 104 44" fill="#2e2018"/>
    <path d="M81 42Q83 98 120 172Q157 98 159 42M99 62Q105 101 120 136Q135 101 141 62" stroke="#d8bb8d" stroke-width="2" opacity=".29" fill="none"/>
    <text class="sole-label" x="120" y="100">Stråle</text>
    <text class="sole-label" x="120" y="256">Tå</text>
    ${pockets.map(([x,y],i)=>`<g data-pocket="${i}" transform="translate(${x} ${y}) rotate(${(i%3)*17*(i<3?-1:1)})">
      <path d="M-12 -27L5 -25 10 -16 13 6 9 24 -7 25 -15 12 -16 -12Z" fill="#72502c" stroke="#3c291b" stroke-width="2"/>
      <path d="M-11 -22L2 -20 9 -10 3 -2 8 14 -3 20 -11 4 -14 -12Z" fill="#b1874b"/>
      <path d="M-14 -12L2 -17 11 -9 -7 -1 0 5 7 17" stroke="#dab064" stroke-width="2" fill="none"/>
      <path d="M-11 0L-3 -8 6 -6 9 3 2 11 -9 7Z" fill="#766859" stroke="#453930" stroke-width="1.6"/>
      <path d="M-9 0L-3 -6 4 -5 0 0Z" fill="#c6b7a3"/>
    </g>`).join('')}
    <g fill="none" stroke="#ffedbd" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <path data-groove="0" d="M59 55Q50 113 86 166M72 162L86 166 89 153"/>
      <path data-groove="1" d="M181 55Q190 113 154 166M168 162L154 166 151 153"/>
    </g>
  </svg>`
}
export function rinsePlate(polish:boolean) {
  return `<svg id="rinse-plate" viewBox="0 0 286 202" role="img" aria-label="${polish?'Puts av sidstyckena':'Bett och vattenhink'}">
    <defs><linearGradient id="bits" x2=".28" y2="1"><stop stop-color="#5a594f"/><stop offset=".38" stop-color="#f8f6e8"/><stop offset=".7" stop-color="#827b69"/><stop offset="1" stop-color="#e7dbb2"/></linearGradient></defs>
    ${polish?`<g transform="rotate(-16 143 100)">
    ${[68,118].map(y=>`<g transform="translate(0 ${y})">
      <rect x="35" y="-4" width="216" height="35" rx="13" fill="#5a3320" stroke="#23120c" stroke-width="3"/>
      <rect x="37" y="-2" width="212" height="31" rx="12" fill="none" stroke="#b2774a" stroke-width="1.7" stroke-dasharray="4 2"/>
      <rect x="51" y="-8" width="28" height="43" rx="6" stroke-width="6" stroke="url(#bits)" fill="none"/>
      <path d="M79 13H52" stroke="#bfac8a" stroke-width="4"/>
      <path d="M161 13h68" stroke="#1b110d" stroke-width="5" stroke-dasharray="5 13"/>
      <path class="grime" d="M86 10Q119 28 164 12T235 17" stroke="#b78a5b" stroke-width="17" opacity=".67" fill="none"/>
    </g>`).join('')}</g>`:`
    <path d="M41 116L52 179Q143 217 234 179L245 116" fill="#3c786d" stroke="#10291f" stroke-width="3"/>
    <ellipse cx="143" cy="116" rx="102" ry="22" stroke="#72b4a4" stroke-width="6" fill="#96c7c2"/>
    <g id="loose-bit" fill="none" stroke="url(#bits)" stroke-width="8">
      <circle cx="61" cy="40" r="25"/><circle cx="225" cy="40" r="25"/>
      <path d="M81 48L95 45 140 50L146 58 191 48Q210 39 207 49" stroke-linecap="round"/>
    </g><path d="M37 118Q135 161 247 118" stroke="#86c5b8" fill="none" stroke-width="6"/>
    <path d="M143 71V108M131 95L143 108 155 95" stroke="#fff1d2" fill="none" stroke-width="4" stroke-linejoin="round"/>`}
  </svg>`
}
