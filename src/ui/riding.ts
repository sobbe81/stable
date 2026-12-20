import type { Ride } from '../sim/ride'
import type { Gait } from '../sim/motion'
import { gaits } from '../sim/motion'
import { canterMask, cornerMask, leg, legs, rein, reins, sideOf } from '../sim/signals'
import { opposite,sideName,type Direction } from '../sim/stable'
import type { Response } from '../sim/riding'
import { aidDiagram } from './diagram'
import { icon } from './icons'

export const responseName:Record<Response,string>={
  '':'Mjuk kontakt', flex:'Lätt ställning', turn:'Sväng', move:'Sidvärts', guard:'Vakta bakdelen',
  halt:'Halt', slow:'Sakta av', drive:'Rid framåt', extend:'Förläng steget', balance:'Halvhalt',
  gallop:'Galoppfattning',jump:'Avsprång',bend:'Forma svängen',wrong:'Prova igen',
}

export function ridingButtons() {
  return `<div class="aid-center" role="group" aria-label="Gemensamma hjälper">
    <span>Båda</span>
    <button data-hold="aid-3" aria-label="Båda tyglarna. Sakta av, håll för halt">
      <small>Båda tyglar</small><b>Sakta av</b>
    </button>
    <button data-hold="aid-12" aria-label="Båda skänklarna vid gjorden. Driv framåt">
      <small>Båda skänklar</small><b>Driv</b>
    </button>
    <button data-hold="action" class="live-action">Hoppa</button>
  </div>`
}
export const capital=(side:Direction)=>side===1?'Vänster':'Höger'
export const gaitTitle=(gait:Gait,side:number)=>gait===3?(side===1?'Vänster':'Höger')+' galopp':gaits[gait]

/** First aim for the requested movement, then for a pending pair.
 * Never skip a gait on the way out of halt. */
export function suggestion(r:Ride) {
  const {hands:h,figure,school,target}=r
  let want:Gait=target
  if(r.atHaltCue) want=0
  else if(figure) want=figure.gait
  else if(school?.following) want=school.target
  else if(r.course.trail && target>1 && r.landmark?.kind==='bridge' && r.landmark.s-r.state.progress<14) want=1
  else if(r.course.mode==='jump' || r.approach?.aligned) want=3
  else if(!target) want=1
  const side=h.recommendedLead
  const wrong=want===3 && target===3 && figure?.lead && h.lead && h.lead!==side
  const pending=h.pending
  let mask=wrong || want<target?reins:target<want?target===2?canterMask(side):legs:0
  const corner=!mask && h.cornerTip
  if(corner && (!pending || (cornerMask(corner)&pending))) return cornerMask(corner)
  if(pending) {
    if(pending&reins) mask=reins
    else if(pending&48) mask=canterMask(opposite(sideOf(pending)))
    else if(target===2 && !figure?.lead && want===3) mask=canterMask(sideOf(pending))
    else if(!(mask&pending)) mask=legs
  }
  return mask
}

export function pairTitle(mask:number,first:number) {
  const other=mask&~first
  if(!other) return ''
  const side=capital(sideOf(other))
  return side+(other&reins?' tygel':other&legs?' vid gjorden':' lite bak')
}

export const moves=['drive','slow','gallop','turn','corner','move','balance'] as const
export type Move=typeof moves[number]
const names:Record<Move,string>={drive:'Framåt',slow:'Sakta av',gallop:'Galopp',turn:'Sväng',corner:'Hörn',move:'Sidvärts',balance:'Halvhalt'}
export function currentMove(r?:Ride):[Move,Direction] {
  if(!r) return ['drive',1]
  const mask=suggestion(r)
  if(mask===reins) return ['slow',1]
  if(mask===legs) return ['drive',1]
  if(mask&legs && mask&reins) return ['corner',sideOf(mask&legs)]
  if(mask&48) return ['gallop',mask===canterMask(1)?1:-1]
  if(Math.abs(r.state.lateral)>.08) return ['move',r.state.lateral>0?1:-1]
  if(r.hands.corner) return ['corner',r.hands.corner]
  return r.target===2?['gallop',r.hands.recommendedLead]:['turn',r.state.turnRate<0?-1:1]
}
export function liveGuide(move:Move,side:Direction,extraTime:boolean) {
  const inner=sideName(side),outer=sideName(opposite(side))
  const item:Record<Move,[number,string,string]>={
    drive:[legs,'Båda vid gjorden','Ge ett kort tryck med varje skänkel eller tryck på Driv. Första gången får du skritt, nästa gång trav. I trav och galopp förlänger hästen steget.'],
    slow:[reins,'Båda tyglarna','Slut händerna och ge efter. Ett tryck på båda tyglarna eller på Sakta av tar dig ned en gångart. Håll kvar för halt. Vid X gör hästen halt direkt på signalen.'],
    gallop:[canterMask(side),'Fatta '+inner+' galopp','Förbered i trav. Tryck på '+outer+' skänkel lite bak och sedan '+inner+' skänkel vid gjorden. Mjukna och följ med. Gå ned till trav innan du byter galopp.'],
    turn:[rein(side),'Sväng åt '+inner,'Ett kort tryck på '+inner+' tygel ställer hästen lätt. Håll kvar för att svänga. Släpp när du är på rätt väg. Spelet hjälper dig med sits, yttersida och böjning.'],
    corner:[cornerMask(side),'Hörn åt '+inner,'Följ bågen med styrhjälp eller börja svänga själv med '+inner+' tygel. Forma hästen runt '+inner+' skänkel vid gjorden och ge stöd med '+outer+' tygel. Mjukna på vägen ut.'],
    move:[leg(-side)|rein(side),'Flytta åt '+inner,'Rid i skritt eller trav. Ge '+outer+' skänkel vid gjorden och stöd med '+inner+' tygel. På rak väg korsar hästen benen. Du kan också hålla kvar bara skänkeln för att flytta flera steg.'],
    balance:[legs|reins,'Gör en halvhalt','I trav eller galopp, tryck kort på Sakta av och direkt därefter på Driv. Hästen balanserar sig och behåller sin gångart. Spelet hjälper till med sitsen.'],
  }
  const [mask,title,how]=item[move]
  const directions=move==='gallop'||move==='turn'||move==='corner'||move==='move'
  return `<div class="move-selector" role="group" aria-label="Hjälper">
    ${moves.map(k=>`<button data-do="move" data-value="${k}" aria-pressed="${move===k}">${names[k]}</button>`).join('')}
  </div><div class="move-picture">${aidDiagram(mask)}</div>
  <div class="move-detail">
    ${directions?`<div class="visit-choice" role="group" aria-label="Riktning">
    ${([1,-1] as const).map(s=>`<button data-do="move-side" data-value="${s}" aria-pressed="${s===side}">${capital(s)}</button>`).join('')}</div>`:''}
    <h3>${title}</h3><p class="note">${how}</p>
    <p class="note finger-note">${icon('hand',17)}<span>Tryck i följd ${extraTime?'inom 2,5 sekunder':'inom drygt en sekund'}, svep mellan sidorna eller använd två tummar. Välj Mer tid mellan tryck i Inställningar om du vill.</span></p>
  </div>`
}
