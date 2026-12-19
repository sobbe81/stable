import { courses, modeName, type Course, type Discipline } from '../sim/course'
import { elapsedText, type Ride } from '../sim/ride'
import { gaits } from '../sim/motion'
import { cameras } from '../view/camera'
import { icon, circle, key, must, type Icon } from './icons'
import { bestText, decimal, distance, pads, percent, type BoolOption, type Player } from './player'
import { drawPlan } from './map'
import licenses from '../../docs/licenser.txt?raw'

export type Panel='pause'|'help'|'settings'|'plan'|'course'|'records'|'profile'|'results'|'error'|'leave'
const levelTitle={jump:'Välj hoppbana',dressage:'Välj program',free:'Välj träning'}
const nextLabel={jump:'Nästa bana',dressage:'Nästa program',free:'Nästa träning'}
const introduction:Record<Discipline,string>={
  jump:'Rid hindren i nummerordning. Varje vägran, rivning eller fel väg ger fyra fel. Vid lika antal fel vinner kortast tid.',
  dressage:'Rid i den visade gångarten och följ vägen mellan bokstäverna. Vid X ska Dimma stå stilla i tre sekunder.',
  free:'Här bestämmer du väg och tempo själv. Träna på övergångar, ridvägar och språng i din egen takt.',
}
const note=(body:string)=>`<p class="note">${body}</p>`
const textButton=(title:string,action:string,ico?:Icon)=>`<button class="plain" data-do="${action}">${ico?icon(ico,17):''}${title}</button>`
const button=(title:string,action:string,ico:Icon,primary=false)=>`<button class="${primary?'primary':'secondary'}" data-do="${action}">${icon(ico,18)}${title}</button>`
const stat=(title:string,value:string)=>`<span><b>${value}</b><small>${title}</small></span>`
const section=(label:string)=>`<h3 class="label">${label}</h3>`
const picture=`<div class="horse-pic" role="img" aria-label="Skimmeln Dimma med sin ryttare"></div>`
function choose(player:Player) {
  const {mode,selected}=player.options
  return `<div class="choices">${courses[mode].map((item,i)=>`
    <button class="choice" data-do="pick" data-value="${i}" aria-pressed="${i===selected[mode]}">
      <span class="rank">0${i+1}</span><span class="choice-text">
        <b>${item.name}</b><small>${item.detail}</small>
      </span>${i===selected[mode]? icon('check'):icon('next',17)}
    </button>`).join('')}</div>
    ${note(introduction[mode])}`
}
function preferences(player:Player) {
  const {options:opt}=player
  const toggle=(id:BoolOption,name:string,hint='')=>`<button class="option" data-do="toggle" data-value="${id}" role="switch" aria-checked="${opt[id]}">
    <span>${name}${hint?`<small>${hint}</small>`:''}</span><i class="toggle"></i>
  </button>`
  const select=(title:string,code:string,names:readonly string[],values:readonly string[],value:string)=>`
    <label class="option"><span>${title}</span><span class="select"><select data-set="${code}" aria-label="${title}">
      ${names.map((name,i)=>`<option value="${values[i]}" ${values[i]===value?'selected':''}>${name}</option>`).join('')}
    </select>${icon('drop',15)}</span></label>`
  return `<div class="options">
    ${toggle('assist','Styrhjälp','Följ banan automatiskt i hoppning och dressyr.')}
    ${toggle('line','Visa ridväg','Pilar på marken och nästa mål.')}
    ${toggle('hints','Ridtips','Visa hjälp med tempo, halt och avsprång.')}
    ${toggle('map','Banskiss')}
    ${toggle('touch','Pekkontroller')}
    ${toggle('sound','Ljud')}
    ${toggle('evening','Kvällsbelysning')}
    ${select('Kamera','camera',cameras,['0','1','2','3'],String(opt.camera))}
    ${select('Grafik','quality',['Automatisk','Hög','Mellan','Låg'],['auto','high','medium','low'],opt.quality)}
  </div>
  ${!player.storage?note('Webbläsaren tillåter inte att inställningar sparas mellan besöken.'):''}
  <div class="actions">${button('Klar','close','check',true)}</div>
    <details class="credits"><summary>Om Lindängen och licenser</summary>
    ${note('Lindängens ridklubb · Version 1.0. Ett fristående ridspel med egna träningsprogram och förenklad bedömning.')}
    ${note('Hästmodell från Grab3D och ryttare från Mint. Material från Poly Haven. Ljud från BigSoundBank av Joseph SARDIN och DenisChardonnet. Modeller, material och ljud är publicerade under CC0. Menybilderna är AI-genererade.')}
    <pre></pre></details>`
}
function controls(player:Player,mode:Discipline) {
  const row=(title:string,...keys:string[])=>`<div class="bind"><span>${title}</span><span>${keys.map(key).join(' ')}</span></div>`
  return `${note(introduction[mode])}
    ${player.options.touch?`${section('På pekskärm')}${note('Styr med vänster och höger. Tryck på 1 för skritt, 2 för trav, 3 för galopp och 0 för halt. Du kan också växla med upp och ner. Håll upp för att gå till galopp.')}
      ${note('Håll inne en gångartssiffra för att förlänga steget. Tryck direkt på ridtipset för att följa en uppmaning. Du kan komma tillbaka till ridvägen via pausmenyn.')}
      ${note('Dra i bilden för att se dig omkring. För två fingrar isär för att zooma in och nyp ihop för att zooma ut.')}
      <details class="credits"><summary>Tangentbord och mus</summary>`:section('Tangentbord och mus')}
    <div class="bindings">
      ${row('Öka eller minska gångart','↑','↓','W','S')}
      ${row('Styr vänster eller höger','←','→','A','D')}
      ${row('Skritt, trav och galopp','1','2','3')}
      ${row('Halt','0','X')}
      ${row(mode==='dressage'?'Gör halt vid X':'Hoppa','Mellanslag')}
      ${row('Förläng steget','Shift')}
      ${row('Tillbaka till ridvägen','G')}
      ${mode==='free'?row('Följ spåret på grupplektion','F'):''}
      ${row('Byt kamera','C')}
      ${row('Visa eller dölj information','H')}
      ${row('Pausa','Esc','P')}
    </div>
    ${note('Dra i bilden för att se dig omkring. Zooma med mushjulet. Dimma behåller gångarten när du släpper tangenten.')}
    ${player.options.touch?'</details>':''}
    ${section('Ridtips')}
    ${note(mode==='dressage'?'Följ gångarten som visas. Gör halt på X när ridtipset blir grönt och stå kvar i tre sekunder.':
      mode==='jump'?'Fatta galopp och vänta på den gröna markeringen. Ge hopptecknet en gång under sista galoppsprånget. Dimma tar själv av vid hindret.':
      'Rid i trav eller galopp för att hoppa. Gör större svängar i högre tempo. Du kan avsluta ditt ridpass i pausmenyn.')}
    ${mode!=='free'?note('Med styrhjälp följer Dimma ridvägen när du släpper styrningen. Du sköter tempo, språng och halt.'):''}
    <div class="actions">${button('Klar','close','check',true)}</div>`
}
function history(player:Player) {
  const s=player.stats
  return `<div class="statbar">${stat('Ridpass',String(s.sessions))}${stat('Ridsträcka',distance(s.distance))}${stat('Felfria språng',String(s.clean))}</div>
    ${(['jump','dressage'] as const).map(mode=>`${section(modeName[mode])}
      ${courses[mode].map(item=>{
        const r=s.records[item.id]
        return `<div class="bind"><span>${item.name}</span><span class="value">${r?bestText(item,r):'–'}</span></div>`
      }).join('')}`).join('')}
    ${note(player.storage?'Här visas dina bästa resultat på den här enheten. Slutför banan eller avsluta fri ridning i pausmenyn för att spara ett ridpass.':'Resultaten finns kvar tills du stänger sidan. Den här webbläsaren blockerar lokal lagring.')}`
}
function profile(player:Player) {
  const {options,stats}=player
  return `${picture}
    <div class="bio">Skimmel <i>·</i> Arabiskt fullblod <i>·</i> Sto</div>
    <div class="statbar">${stat('Ridsträcka',distance(stats.distance))}${stat('Högsta felfria hinder',Math.round(stats.highest*100)+' cm')}</div>
    ${section('Välj schabrak')}
    <div class="swatches">
      ${pads.map((p,i)=>`<button class="swatch" style="--pad:${p.color}" aria-pressed="${i===options.pad}" data-do="pad" aria-label="${p.name}" title="${p.name}" data-value="${i}">${icon('check',17)}</button>`).join('')}
      <span>${pads[options.pad].name}</span>
    </div>
    ${note('Schabraket syns under sadeln när du rider.')}
    <div class="actions">${button('Klar','close','check',true)}</div>`
}
function plan(course:Course,ride:Ride) {
  const {mode,figures,fences}=course
  const items=mode==='dressage' ? figures.map(f=>[f.letter,gaits[f.gait],f.name]) :
    fences.map(f=>[String(f.number),f.oxer?'Oxer':'Räcke',Math.round(f.height*100)+' cm'])
  const info=course.lesson?'Tryck på Följ gruppen vid start eller välj det i pausmenyn. Växla mellan skritt och trav med gruppen. Styr in från spåret för att öva på de låga hindren.':introduction[mode]
  return `${note(info)}<div class="overview"><canvas id="overview" width="396" height="660"></canvas>
    <div class="stages">${items.map(([a,b,c],i)=>`<div class="stage ${mode==='free'?'':ride.state.stage===i?'current':ride.state.stage>i?'done':''}"><span>${a}</span><span>${b}<small>${c}</small></span></div>`).join('') || note('Du kan använda ridhusets bokstäver som riktmärken.')}</div></div>
    <div class="actions">${button('Tillbaka','close','left',true)}</div>`
}
function paused(ride:Ride) {
  const free=ride.course.mode==='free'
  return `<div class="pause-rows">
    ${button('Fortsätt rida','close','play',true)}
    ${button('Banskiss','plan','map')}
    ${ride.school && !ride.overJump && !ride.recovering ? button(ride.school.following?'Lämna spåret':'Följ gruppen','follow','route'):''}
    ${!ride.overJump && !ride.finishing && !ride.recovering && (ride.state.distance>.5 || ride.deviated>0) ?
      button(ride.school?'Ställ dig sist i gruppen':free?'Till startplatsen':'Tillbaka till ridvägen','recover','pin'):''}
    ${button('Börja om','restart','reset')}
    ${button('Kontroller','help','keyboard')}
    ${button('Inställningar','settings','settings')}
    ${button(free?'Avsluta ridpass':'Till huvudmenyn',free?'finish':'leave',free?'flag':'home')}
    </div>`
}
function result(player:Player,ride:Ride,isRecord:boolean) {
  const {mode}=ride.course
  const free=mode==='free'
  const jump=mode==='jump'
  const next=player.options.selected[mode]+1<courses[mode].length
  const main=free?distance(ride.state.distance):jump?ride.state.faults+' fel':percent(ride.score)
  const rows=jump?[...ride.results,...ride.refusals].sort((a,b)=>a.at-b.at):ride.results
  const chapters=rows.map((r,i)=>{
    const start=jump?Math.max(0,r.at-1.24):(rows[i-1]?.at??0)
    const info=`<b>${r.name}</b><span>${r.result}</span><strong>${jump ? r.faults?'4 fel':'✓' : decimal(r.score)}</strong>`
    if(start>=(ride.recording.length-1)/30) return `<div class="review">${info}</div>`
    return `<button class="review" data-do="segment" data-value="${start}" title="Se ${r.name} i repris"
      aria-label="${r.name}, ${r.result}. Se i repris">${info}${icon('play',14)}</button>`
  }).join('')
  return `<div class="scoreline">
    <div class="final-score">${main}</div>
    <div class="medal">${icon(isRecord?'award':'flag',18)}
      ${isRecord?'Personbästa':free?'Ridpass avslutat':jump&&ride.state.faults===0?'Felfri runda':'Genomfört'}
    </div>
    </div>
    <div class="statbar">
      ${stat('Tid',elapsedText(ride.time))}
      ${jump?stat('Felfria hinder',String(ride.clean)+' / '+ride.course.fences.length):free?stat('Språng',String(ride.jumpCount)):stat('Medelbetyg',decimal(ride.score)+' / 10')}
      ${free?stat('Högsta hinder',Math.round(ride.bestJump*100)+' cm'):stat('Sträcka',distance(ride.state.distance))}
    </div>
    ${!free?`<div class="judging">${chapters}</div>
      ${ride.recording.length>1?textButton('Se hela reprisen','replay','play'):''}`:''}
    <div class="actions">
      ${button('Rid igen','restart','reset',!next)}
      ${next?button(nextLabel[mode],'next','right',true):''}
    </div>
    ${textButton('Till huvudmenyn','home','home')}`
}

export function paintPanel(dialog:HTMLDialogElement,panel:Panel,player:Player,ride:Ride|undefined,isRecord=false) {
  const course=ride?.course??player.course
  const {mode}=course
  const [cap,title,body]=(()=>{
    switch(panel) {
      case 'course': return [modeName[mode],levelTitle[mode],choose(player)]
      case 'settings': return ['Lindängen','Inställningar',preferences(player)]
      case 'help': return [modeName[mode],'Kontroller',controls(player,mode)]
      case 'records': return ['Lindängen','Mina resultat',history(player)]
      case 'profile': return ['Din häst','Dimma',profile(player)]
      case 'plan': return [modeName[mode],course.name,plan(course,ride!)]
      case 'pause': return [modeName[mode]+' · '+course.name,'Paus',paused(ride!)]
      case 'results': return [modeName[mode]+' · Resultat',course.name,result(player,ride!,isRecord)]
      case 'leave': return ['Pågående ridpass','Lämna banan?',note('Om du lämnar nu sparas inget resultat för det här försöket.')+
        `<div class="actions">${button('Tillbaka','close','left')}${button('Lämna','home','home',true)}</div>`]
      case 'error': return ['Ridhuset','Kunde inte starta',note('Spelet behöver WebGL 2 och grafikacceleration. Prova att öppna spelet i en aktuell version av Chrome eller Safari, eller ladda om sidan.')+
        `<div class="actions">${button('Till menyn','home','home')}${button('Ladda om','reload','reset',true)}</div>`]
    }
  })()
  dialog.dataset.panel=panel
  dialog.innerHTML=`<div class="modal">
    <header class="panel-top"><div class="label">${cap}</div>
    ${circle(panel==='results'?'home':'close',panel==='results'?'Till menyn':'Stäng','close',18)}</header>
    <h2 id="modal-title">${title}</h2>
    <div class="panel-body">${body}</div>
  </div>`
  if(!dialog.open) dialog.showModal()
  if(panel==='settings') must('pre',dialog).textContent=licenses
  if(panel==='plan') {
    drawPlan(must<HTMLCanvasElement>('#overview'),course,ride?.state,true,ride?.school?.group)
    const current=dialog.querySelector<HTMLElement>('.stage.current')
    if(current) current.parentElement!.scrollTop=Math.max(0,current.offsetTop-46)
  }
}
