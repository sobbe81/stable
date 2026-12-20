import type { Trail } from '../sim/trail'
import { careJobs, type Care, type CareMode } from '../sim/care'
import { equipment } from './tools'
import { directionTitle, exerciseInfo, hallText, horses, type Direction } from '../sim/stable'
import { liveGuide,type Move } from './riding'
import { aidDiagram } from './diagram'
import { portraits } from './portraits'
import { courses, modeName, type Course, type Discipline } from '../sim/course'
import { elapsedText, type Ride } from '../sim/ride'
import { gaits, speeds } from '../sim/motion'
import { viewNames } from '../view/camera'
import { icon, circle, key, must, type Icon } from './icons'
import { bestText, decimal, distance, pads, percent, recordKey, type BoolOption, type Player } from './player'
import { drawPlan } from './map'
import licenses from '../../docs/licenser.txt?raw'

export type Panel='live-guide'|'practice'|'practice-after'|'care-guide'|'setup'|'why'|'pause'|'help'|'settings'|'plan'|'course'|'records'|'profile'|'results'|'error'|'leave'
const levelTitle={jump:'Välj hoppbana',dressage:'Välj program',aids:'Välj övning',free:'Välj träning',trail:'Välj slinga'}
const nextLabel={jump:'Nästa bana',dressage:'Nästa program',aids:'Nästa övning',free:'Nästa träning',trail:'Nästa slinga'}
const introduction:Record<Discipline,string>={
  jump:'Rid hindren i nummerordning. Varje vägran, rivning eller fel väg ger fyra fel. Vid lika antal fel vinner kortast tid.',
  dressage:'Rid i den visade gångarten och följ vägen mellan bokstäverna. Vid X ska hästen stå stilla i tre sekunder.',
  aids:'Träna på att samordna tyglar och skänklar. Ge en kort hjälp och lätta när hästen svarar. Spelet hjälper dig med sits, balans och ridväg.',
  trail:'Rid i ditt eget tempo och besök platserna i tur och ordning. Alla slingor går tillbaka till stallet.',
  free:'Här bestämmer du väg och tempo själv. Träna på övergångar, ridvägar och språng i din egen takt.',
}
const note=(body:string)=>`<p class="note">${body}</p>`
const textButton=(title:string,action:string,ico?:Icon)=>`<button class="plain" data-do="${action}">${ico?icon(ico,17):''}${title}</button>`
const button=(title:string,action:string,ico:Icon,primary=false)=>`<button class="${primary?'primary':'secondary'}" data-do="${action}">${icon(ico,18)}${title}</button>`
const stat=(title:string,value:string)=>`<span><b>${value}</b><small>${title}</small></span>`
const section=(label:string)=>`<h3 class="label">${label}</h3>`
function followTrail(on:boolean) {
  return `<button class="option" data-do="toggle" data-value="trailAssist" role="switch" aria-checked="${on}">
    <span>Följ stigen<small>${on?'Hästen följer stigen när du släpper styrningen.':'Du styr själv i skogen.'}</small></span><i class="toggle"></i>
  </button>`
}
function routeShape(t:Trail) {
  const {left,right,top,bottom}=t.bounds
  const trail=t.track.points.filter((_,i)=>!(i%21)).map(p=>`${Math.round(-p.x)},${Math.round(-p.z)}`).join(' ')
  return `<svg class="route-shape" aria-hidden="true" viewBox="${-right-13} ${-top-13} ${right-left+26} ${top-bottom+26}">
    <ellipse cx="${-t.lake.x}" cy="${-t.lake.z}" rx="${t.lake.rx}" ry="${t.lake.rz}" fill="#48859b"/>
    <polygon points="${trail}" fill="none" stroke="${t.route.colour}" stroke-width="2.4" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    <circle cx="0" cy="0" r="${(top-bottom)/16}" fill="#f3f0e2"/>
  </svg>`
}
function choose(player:Player) {
  const {mode,selected}=player.options
  return `<div class="choices">${courses[mode].map((item,i)=>`
    <button class="choice" data-do="pick" data-value="${i}" aria-pressed="${i===selected[mode]}">
      ${item.trail?routeShape(item.trail):`<span class="rank">0${i+1}</span>`}<span class="choice-text">
        <b>${item.name}</b>${item.trail?`<small>${distance(item.track.length)} · ca ${Math.round(item.track.length/(speeds[1]*60))} min i skritt</small>
          <small>${item.trail.route.description}</small>`:`<small>${item.detail}</small>`}
      </span>${i===selected[mode]? icon('check'):icon('next',17)}
    </button>`).join('')}</div>
    ${mode==='trail'?followTrail(player.options.trailAssist):''}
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
    ${toggle('reins','Tyglar och skänklar','Styr som i Ridhjälper. Stäng av för pilar och gångartsknappar.')}
    ${toggle('extraTime','Mer tid mellan tryck','Förläng tiden för nästa hjälp från drygt 1 till 2,5 sekunder.')}
    ${opt.mode==='trail'?followTrail(opt.trailAssist):toggle('assist','Styrhjälp','Följ banan automatiskt i hoppning och dressyr.')}
    ${toggle('line','Visa ridväg',opt.mode==='trail'?'Färgmarkeringar i skogen och på kartan.':'Pilar på marken och nästa mål.')}
    ${toggle('hints','Ridtips','Visa hjälp med tempo, halt och avsprång.')}
    ${toggle('map',opt.mode==='trail'?'Karta':'Banskiss')}
    ${!opt.reins?toggle('touch','Pekkontroller'):''}
    ${toggle('sound','Ljud')}
    ${toggle('evening','Kvällsbelysning')}
    ${select('Kamera','camera',viewNames(opt.mode==='trail',opt.bareback),['0','1','2','3'],String(opt.camera))}
    ${select('Grafik','quality',['Automatisk','Hög','Mellan','Låg'],['auto','high','medium','low'],opt.quality)}
  </div>
  ${!player.storage?note('Webbläsaren tillåter inte att inställningar sparas mellan besöken.'):''}
  <div class="actions">${button('Klar','close','check',true)}</div>
    <details class="credits"><summary>Om Lindängen och licenser</summary>
    ${note('Lindängens ridklubb · Version 1.3. Ett fristående ridspel med egna träningsprogram och förenklad bedömning.')}
    ${note('Ponnyerna och ridhusen på Österäng är våra tolkningar av Vendelsö Ridskola och Österhaninge Ridsällskaps anläggning. Spelet är fristående från ridskolan och föreningen.')}
    ${note('Hjälper och stallrutiner är förenklade för spelet. Låt alltid en ridlärare visa hur du gör i verkligheten.')}
    ${note('Hästmodell från Grab3D och ryttare från Mint. Material från Poly Haven. Ljud från BigSoundBank av Joseph SARDIN och DenisChardonnet. Modeller, material och ljud är publicerade under CC0. Menybilderna är AI-genererade.')}
    <pre></pre></details>`
}
function controls(player:Player,mode:Discipline) {
  const row=(title:string,...keys:string[])=>`<div class="bind"><span>${title}</span><span>${keys.map(key).join(' ')}</span></div>`
  if(mode==='aids') return `${note(introduction.aids)}
    ${section('Så ger du en hjälp')}${note('Vänster och höger är alltid ryttarens sidor. Tryck på markeringarna en i taget, svep mellan sidorna eller använd två tummar. Släpp för att ge efter. Vill du hinna tänka längre, slå på Mer tid mellan tryck i Inställningar.')}
    <div class="bindings">
    ${row('Tyglar, vänster och höger','Q','E')}
    ${row('Skänklar vid gjorden','A','D')}
    ${row('Skänklar lite bak','Z','X')}
    ${row('Byt kamera','C')}
    ${row('Pausa','Esc','P')}</div>
    ${note('Tryck på frågetecknet för att se hur hjälperna hör ihop. Öva utan ledtrådar när du vill prova själv. Din ridlärare visar hur du gör i verkligheten.')}
    <div class="actions">${button('Klar','close','check',true)}</div>`
  if(player.options.reins) return `${note(introduction[mode])}
    ${section('Tyglar och skänklar')}
    ${note('Följ de ljusa knapparna. Tryck på en i taget, svep över till andra sidan eller använd två tummar. Strecket under första knappen visar hur länge du kan lägga till nästa hjälp.')}
    ${note('Driv ger båda skänklarna. Sakta av ger båda tyglarna. Håll en tygel för att svänga och en skänkel vid gjorden för att flytta åt sidan i skritt eller trav. Släpp för att ge efter.')}
    ${textButton('Visa hjälperna uppifrån','live-guide','help')}
    ${section('På banan')}
    ${note(mode==='jump'?'Börja i skritt, gå fram i trav och fatta galopp. Tryck på Hoppa när knappen blir grön. Med styrhjälp landar hästen i galopp för nästa sväng.':
      mode==='dressage'?'Följ bokstäverna. Vid X kan du använda båda tyglarna eller Halt. Stå kvar i tre sekunder. Byt galopp via trav om du fattar fel.':
      mode==='trail'?'Välj din egen gångart. Kartan visar nästa plats. Kom tillbaka till stigen med G eller i pausmenyn.':
      'Styr själv. Håll en skänkel vid gjorden för att flytta undan för den. På grupplektionen kan du välja Följ gruppen och själv sköta tempot.')}
    ${note('Frågetecknet pausar ritten och visar hur du kan ge hjälpen. Du kan också trycka direkt på ett upplyst ridtips. Välj Inställningar för mer tid mellan tryck eller för att byta till pilar.')}
    <div class="bindings">
    ${row('Tyglar, vänster och höger','Q','E')}
    ${row('Skänklar vid gjorden','A','D')}
    ${row('Skänklar lite bak','Z','X')}
    ${row('Hoppa på hinderbana, annars halt','Mellanslag')}
    ${row('Halt','0')}
    ${row('Kamera, paus','C','Esc')}
    ${row('Tillbaka till ridvägen','G')}
    ${mode==='free'?row('Följ eller lämna gruppen','F'):''}
    </div>
    ${note('Dra i bilden för att se dig omkring. Zooma med två fingrar eller med mushjulet. Tangentbordets pilar och siffrorna 0 till 3 fungerar också som genvägar.')}
    ${note('Spelet hjälper till med sits och balans. Din ridlärare visar hur du gör i verkligheten.')}
    <div class="actions">${button('Klar','close','check',true)}</div>`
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
      ${row(mode==='dressage'?'Gör halt vid X':mode==='trail'?'Halt':'Hoppa','Mellanslag')}
      ${row('Förläng steget','Shift')}
      ${row('Tillbaka till ridvägen','G')}
      ${mode==='free'?row('Följ spåret på grupplektion','F'):''}
      ${row('Byt kamera','C')}
      ${row('Visa eller dölj information','H')}
      ${row('Pausa','Esc','P')}
    </div>
    ${note('Dra i bilden för att se dig omkring. Zooma med mushjulet. Hästen behåller gångarten när du släpper tangenten.')}
    ${player.options.touch?'</details>':''}
    ${section('Ridtips')}
    ${note(mode==='dressage'?'Följ gångarten som visas. Gör halt på X när ridtipset blir grönt och stå kvar i tre sekunder.':
      mode==='jump'?'Fatta galopp och vänta på den gröna markeringen. Ge hopptecknet en gång under sista galoppsprånget. Hästen tar själv av vid hindret.':
      mode==='trail'?'Se nästa plats på kartan. Du kan återvända till stigen eller avsluta uteritten från pausmenyn.':
      'Rid i trav eller galopp för att hoppa. Gör större svängar i högre tempo. Du kan avsluta ditt ridpass i pausmenyn.')}
    ${mode!=='free'&&mode!=='trail'?note('Med styrhjälp följer hästen ridvägen när du släpper styrningen. Du sköter tempo, språng och halt.'):''}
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
    ${section('Ridhjälper')}
    ${courses.aids.map(c=>{
      const side=(side:1|-1)=>[true,false].map(coach=>{
        const r=s.records[recordKey({...c,drill:{...c.drill!,side,coach}})]
        return r?percent(r.score):'–'
      }).join(' / ')
      return `<div class="bind lesson-record"><span>${c.name}</span><span class="value">V · ${side(1)}<br>H · ${side(-1)}</span></div>`
    }).join('')}
    ${note('Vänster och höger visas var för sig. Första resultatet är med stöd, det andra utan ledtrådar.')}
    ${section('Uteritter')}
    ${courses.trail.map(c=>`<div class="bind"><span>${c.name}</span><span class="value">${s.outings[c.id]??0} varv</span></div>`).join('')}
    ${section('Stallet')}
    <div class="bind"><span>Avslutade skötselpass</span><span class="value">${Object.values(s.care).reduce((sum,r)=>sum+r.count,0)}</span></div>
    <div class="bind"><span>Högsta felfria hinder</span><span class="value">${Math.round(s.highest*100)} cm</span></div>
    ${note(player.storage?'Här visas dina bästa resultat på den här enheten. Avsluta fri ridning och uteritter i pausmenyn för att spara sträckan. Ett helt varv räknas när du är tillbaka vid stallet.':'Resultaten finns kvar tills du stänger sidan. Den här webbläsaren blockerar lokal lagring.')}`
}
function profile(player:Player) {
  const {options,horse}=player
  const before=player.careRecord('before'),after=player.careRecord('after')
  const count=before.count+after.count+player.careRecord('before',options.mount,!options.bareback).count+player.careRecord('after',options.mount,!options.bareback).count
  return `<div class="herd" role="group" aria-label="Välj häst">
    ${[1,2,3,4,5,6,7,0].map(i=>{
      const h=horses[i]
      return `<button data-do="mount" data-value="${i}" aria-pressed="${i===options.mount}">
        <img src="${portraits[h.id]}" alt="">${h.name}<i>${icon('check',13)}</i></button>`
    }).join('')}</div>
    <div class="pony-facts"><img src="${portraits[horse.id]}" alt="">
      <div><h3>${horse.name}</h3>
      <b>${[horse.coat,horse.height?horse.height+' cm':'',horse.family].filter(Boolean).join(' · ')}</b>
      <p>${horse.line}</p>${count?`<small>${count} skötselpass ${count===1?'klart':'klara'}</small>`:''}</div>
    </div>
    <button class="option" data-do="toggle" data-value="bareback" role="switch" aria-checked="${options.bareback}">
      <span>Barbacka<small>${options.bareback?'Utan schabrak, sadel och stigbyglar.':'Med sadel och stigbyglar.'}</small></span><i class="toggle"></i>
    </button>
    <div class="care-choices">
      <button class="primary" data-do="before">${icon('brush')}${before.pending?'Fortsätt sköta':'Sköt om'} ${horse.name}</button>
      <button class="secondary" data-do="after">${after.pending?'Fortsätt efteråt':'Efter ridning'}</button>
      ${textButton('Öva ett moment','practice','book')}
    </div>
    ${options.bareback?'':`${section('Välj schabrak')}
    <div class="swatches">
      ${pads.map((p,i)=>`<button class="swatch" style="--pad:${p.color}" aria-pressed="${i===options.pad}" data-do="pad" aria-label="${p.name}" title="${p.name}" data-value="${i}">${icon('check',17)}</button>`).join('')}
      <span>${pads[options.pad].name}</span>
    </div>`}
    <div class="actions">${button('Välj ridpass med '+horse.name,'close','right')}</div>
    <details class="credits"><summary>Om hästarna och stallet</summary>
      ${note('Spot, Buffalo, Fred, Junior, Buddy, Mille och Ben är inspirerade av Vendelsö Ridskolas ponnyer. Dimma är Lindängens egen häst. Vi har tolkat färger och tecken för spelet.')}
      ${note('Skötseln följer ridskolans rutiner i förenklad form. Utrustningen är vald för spelet. Kontrollera alltid den riktiga hästens lista tillsammans med stallpersonalen.')}
      ${note(player.storage?'Spelet sparar skötseln för varje häst på den här enheten.':'Webbläsaren kan bara spara under det här besöket.')}
    </details>`
}
function practice(player:Player,mode:CareMode) {
  return `<div class="visit-choice" role="group" aria-label="Öva i stallet">
      <button data-do="practice-mode" data-value="before" aria-pressed="${mode==='before'}">Före ridning</button>
      <button data-do="practice-mode" data-value="after" aria-pressed="${mode==='after'}">Efter ridning</button>
    </div>
    <div class="practice-list">
      ${careJobs(mode,player.options.bareback).map((j,i)=>`<button data-do="practice-start" data-value="${i}">
        ${equipment(j.tool)}<span>${j.title}</span></button>`).join('')}
    </div>
    ${note('Stallpersonalen förbereder '+player.horse.name+' för det du väljer. Ditt vanliga stallpass ligger kvar där du slutade.')}
    ${textButton('Tillbaka till stallet','close','left')}`
}
function setup(player:Player,course:Course) {
  const {horse}=player
  const {exercise,hall,side,coach}=course.drill!
  const best=player.stats.records[recordKey(course)]
  const pick=(key:string,name:string,on:boolean,detail='')=>`<button data-do="visit" data-value="${key}" aria-pressed="${on}">
    ${name}${detail?`<small>${detail}</small>`:''}</button>`
  return `<div class="lesson-overview">
      ${note(exerciseInfo[exercise][2])}
      <button class="plain" data-do="course">Byt övning ${icon('drop',15)}</button>
    </div>
    <div class="lesson-pony">
      <button data-do="mount-step" data-value="-1" aria-label="Föregående häst">${icon('prev')}</button>
      <button data-do="profile"><img src="${portraits[horse.id]}" alt="">
        <span>${horse.name}<small>Stallet · Byt eller sköt om</small></span></button>
      <button data-do="mount-step" data-value="1" aria-label="Nästa häst">${icon('next')}</button>
    </div>
    <div class="visit-choice" role="group" aria-label="Ridhus">
      ${pick('small','Lilla ridhuset',hall==='small','20 × 40 m')}${pick('large','Stora ridhuset',hall==='large','22 × 60 m')}
    </div>
    <div class="visit-choice" role="group" aria-label="Riktning">
      ${pick('left',directionTitle(exercise,1),side===1)}${pick('right',directionTitle(exercise,-1),side===-1)}
    </div>
    <div class="visit-choice" role="group" aria-label="Ridstöd">
      ${pick('coach','Öva med stöd',coach)}${pick('solo','Rid själv',!coach)}
    </div>
    ${note(coach?'Tryck kort på de markerade knapparna och släpp. Två hjälper kan ges samtidigt eller tätt efter varandra.':'Du får veta vilket moment du ska göra. Välj hjälperna själv när det står ”Nu”. Även tajmingen räknas.')}
    ${best?`<p class="best-lesson">${icon('award',16)} Personbästa ${percent(best.score)}</p>`:''}
    <div class="actions">${button('Starta med '+horse.name,'begin','play',true)}</div>`
}
function why(ride:Ride) {
  const t=ride.training!,step=t.current
  return `${step?aidDiagram(step.mask):''}${note(step?.why??'Följ med i rörelsen och låt hästen stanna lugnt.')}
    ${step?`<div class="lesson-step">${icon('hand',21)}<b>${step.how}</b></div>`:''}
    ${note('Ge ett kort tryck och släpp. Spelet sköter sitsen och hjälper dig hålla vägen. Be ridläraren visa hur det känns till häst.')}
    <div class="actions">${button('Övningens steg','plan','map')}${button('Fortsätt','close','play',true)}</div>`
}
function plan(course:Course,ride:Ride) {
  const {mode,figures,fences}=course
  const items=course.trail?course.trail.marks.map((m,i)=>[String(i+1),m.name,distance(m.s)]):ride.training ? ride.training.steps.map((t,i)=>[String(i+1),t.title,t.how]) :
    mode==='dressage' ? figures.map(f=>[f.letter,gaits[f.gait],f.name]) :
    fences.map(f=>[String(f.number),f.oxer?'Oxer':'Räcke',Math.round(f.height*100)+' cm'])
  const friends=ride.school?.ponies.map(i=>horses[i].name)
  const info=course.drill?hallText(course.drill.hall)+' · '+directionTitle(course.drill.exercise,course.drill.side)+'. '+exerciseInfo[course.drill.exercise][2]:friends?`I lilla ridhuset rider du med ${friends[0]}, ${friends[1]} och ${friends[2]}. Tryck på Följ gruppen. Växla mellan skritt och trav med gruppen. Styr in från spåret för att öva på de låga hindren.`:introduction[mode]
  return `${note(info)}<div class="overview${course.trail?' trail-plan':''}"><canvas id="overview" width="396" height="660"></canvas>
    <div class="stages">${items.map(([a,b,c],i)=>`<div class="stage ${mode==='free'?'':ride.state.stage===i?'current':ride.state.stage>i?'done':''}"><span>${a}</span><span>${b}<small>${c}</small></span></div>`).join('') || note('Du kan använda ridhusets bokstäver som riktmärken.')}</div></div>
    ${course.trail?followTrail(ride.assist):''}
    <div class="actions">${course.trail && ride.deviated>2.95?button('Till stigen','recover','pin'):''}${button('Tillbaka','close','left',true)}</div>`
}
function paused(ride:Ride) {
  const free=ride.course.mode==='free',trail=!!ride.course.trail,canFinish=free||trail
  return `<div class="pause-rows">
    ${button('Fortsätt rida','close','play',true)}
    ${button(ride.training?'Övningens steg':trail?'Karta över slingan':'Banskiss','plan','map')}
    ${ride.training?button('Förklara hjälpen','why','help'):ride.useReins?button('Så rider du','live-guide','help'):''}
    ${ride.school && !ride.overJump && !ride.recovering ? button(ride.school.following?'Lämna spåret':'Följ gruppen','follow','route'):''}
    ${!ride.training && !ride.overJump && !ride.finishing && !ride.recovering && (ride.state.distance>.5 || ride.deviated>0) ?
      button(trail?'Tillbaka till stigen':ride.school?'Ställ dig sist i gruppen':free?'Till startplatsen':'Tillbaka till ridvägen','recover','pin'):''}
    ${button('Börja om','restart','reset')}
    ${button('Kontroller','help','keyboard')}
    ${button('Inställningar','settings','settings')}
    ${button(trail?'Avsluta uteritt':free?'Avsluta ridpass':'Till huvudmenyn',canFinish?'finish':'leave',canFinish?'flag':'home')}
    </div>`
}
function result(player:Player,ride:Ride,isRecord:boolean) {
  const {mode}=ride.course
  const free=mode==='free',trail=ride.course.trail
  const jump=mode==='jump'
  const next=player.options.selected[mode]+1<courses[mode].length
  const main=free||trail?distance(ride.state.distance):jump?ride.state.faults+' fel':percent(ride.score)
  const rows=jump?[...ride.results,...ride.refusals].sort((a,b)=>a.at-b.at):ride.results
  const chapters=rows.map((r,i)=>{
    const start=trail?Math.max(0,r.at-4):ride.training?Math.max(0,r.at-.78):jump?Math.max(0,r.at-1.24):(rows[i-1]?.at??0)
    const info=`<b>${r.name}</b><span>${r.result}</span><strong>${trail?'✓':jump ? r.faults?'4 fel':'✓' : decimal(r.score)}</strong>`
    if(start>=(ride.recording.length-1)/30) return `<div class="review">${info}</div>`
    return `<button class="review" data-do="segment" data-value="${start}" title="Se ${r.name} i repris"
      aria-label="${r.name}, ${r.result}. Se i repris">${info}${icon('play',14)}</button>`
  }).join('')
  return `<div class="scoreline">
    <div class="final-score">${main}</div>
    <div class="medal">${icon(isRecord?'award':'flag',18)}
      ${isRecord?'Personbästa':trail?ride.completed?'Hemma igen':'Uteritt avslutad':free?'Ridpass avslutat':jump&&ride.state.faults===0?'Felfri runda':'Genomfört'}
    </div>
    </div>
    <div class="statbar">
      ${stat('Tid',elapsedText(ride.time))}
      ${trail?stat('Platser',ride.state.stage+' / '+trail.marks.length):jump?stat('Felfria hinder',String(ride.clean)+' / '+ride.course.fences.length):free?stat('Språng',String(ride.jumpCount)):stat('Medelbetyg',decimal(ride.score)+' / 10')}
      ${trail?stat('Ridsätt',ride.bareback?'Barbacka':'Med sadel'):free?stat('Högsta hinder',Math.round(ride.bestJump*100)+' cm'):stat('Sträcka',distance(ride.state.distance))}
    </div>
    ${ride.training?`<div class="lesson-result">${directionTitle(ride.training.plan.exercise,ride.training.plan.side)} · ${ride.training.coach?'Med stöd':'Rid själv'} · ${ride.training.errors} ${ride.training.errors===1?'korrigering':'korrigeringar'}</div>`:''}
    ${!free?`<div class="judging">${chapters}</div>
      ${ride.recording.length>1?textButton('Se hela reprisen','replay','play'):''}`:''}
    <div class="actions">
      ${button('Rid igen','restart','reset',!next)}
      ${next?button(nextLabel[mode],'next','right',true):''}
    </div>
    ${ride.training?textButton('Prova andra sidan','reverse','swap'):''}
    ${textButton('Sköt om '+player.horse.name+' efteråt','after-ride','brush')}
    ${textButton('Till huvudmenyn','home','home')}`
}

export function paintPanel(dialog:HTMLDialogElement,panel:Panel,player:Player,ride:Ride|undefined,isRecord=false,care?:Care,move:[Move,Direction]=['drive',1]) {
  const course=ride?.course??player.course
  const {mode}=course
  const [cap,title,body]=(()=>{
    switch(panel) {
      case 'course': return [modeName[mode],levelTitle[mode],choose(player)]
      case 'settings': return ['Lindängen','Inställningar',preferences(player)]
      case 'live-guide':return ['Tyglar och skänklar','Så rider du',liveGuide(move[0],move[1],player.options.extraTime)+
        `<div class="actions">${button(ride?'Fortsätt rida':'Tillbaka',ride?'to-ride':'close',ride?'play':'left',true)}</div>`]
      case 'help': return [modeName[mode],'Kontroller',controls(player,mode)]
      case 'records': return ['Lindängen','Mina resultat',history(player)]
      case 'care-guide': return [player.horse.name+' · Österäng',care!.mode==='before'?'Inför ridpasset':'Efter ridpasset',
        note(care!.job?.hint??'Allt är klart.')+
        `<div class="care-list">${care!.jobs.map((j,i)=>`<div class="bind ${i===care!.stage?'today':''}"><span>${i+1}. ${j.title}</span>${i<care!.stage?icon('check',16):i===care!.stage?icon('left',16):''}</div>`).join('')}</div>`+
        note('Följ pilarna med fingret eller musen. Du kan också trycka på en markering eller använda mellanslag för ett delmoment.')+
        note('Öva i spelet. Be alltid ridläraren om hjälp i det riktiga stallet.')+
        `<div class="actions">${button('Börja om','reset-care','reset')}${button('Fortsätt','close','play',true)}</div>`]
      case 'practice':case 'practice-after':return [player.horse.name+' · Stallet','Öva ett moment',practice(player,panel==='practice'?'before':'after')]
      case 'profile': return ['Lindängen · Österäng','Stallet',profile(player)]
      case 'setup': return ['Österäng · Vendelsö',course.name,setup(player,course)]
      case 'why': return ['Ridhjälper',ride!.training!.current?.title??'Halt',why(ride!)]
      case 'plan': return [modeName[mode],course.name,plan(course,ride!)]
      case 'pause': return [modeName[mode]+' · '+course.name+(ride!.bareback?' · Barbacka':''),'Paus',paused(ride!)]
      case 'results': return [modeName[mode]+(course.trail?' · '+player.horse.name:' · Resultat'),course.name,result(player,ride!,isRecord)]
      case 'leave': return ['Pågående ridpass','Lämna banan?',note('Om du lämnar nu sparas inget resultat för det här försöket.')+
        `<div class="actions">${button('Tillbaka','close','left')}${button('Lämna','home','home',true)}</div>`]
      case 'error': return ['Lindängen','Kunde inte starta',note('Spelet behöver WebGL 2 och grafikacceleration. Prova att öppna spelet i en aktuell version av Chrome eller Safari, eller ladda om sidan.')+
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
