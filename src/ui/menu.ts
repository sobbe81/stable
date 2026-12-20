import { portraits } from './portraits'
import aids from '../../assets/menu/ridhjalper.webp'
import jump from '../../assets/menu/hoppning.webp'
import dressage from '../../assets/menu/dressyr.webp'
import trail from '../../assets/menu/uteritt.webp'
import free from '../../assets/menu/fri.webp'
import { modeName, modes, type Discipline } from '../sim/course'
import { mark } from './mark'
import { circle, emblem, icon, must, setText } from './icons'
import type { Player } from './player'

const pictures={jump,dressage,aids,free,trail}
export const branding=`<div class="brand">${mark}<div class="brand-text"><span>Lindängen</span><small>Ridklubb</small></div></div>`
export const soundButton=circle('sound','Stäng av ljud','sound')
export const fullButton=document.fullscreenEnabled?circle('full','Helskärm','full'):''
export function commonActions(player:Player) {
  function change(action:string,on:boolean,labels:[string,string],names:['sound','mute']|['small','full']) {
    document.querySelectorAll<HTMLButtonElement>(`.circle[data-do="${action}"]`).forEach(button=>{
      const i=on?0:1
      if(!button.querySelector('.icon-'+names[i])) button.innerHTML=icon(names[i])
      button.title=labels[i]
      button.setAttribute('aria-label',labels[i])
    })
  }
  change('sound',player.options.sound,['Stäng av ljud','Slå på ljud'],['sound','mute'])
  change('full',!!document.fullscreenElement,['Lämna helskärm','Helskärm'],['small','full'])
}
export function menu() {
  return `<section id="home" aria-label="Huvudmeny">
    <div class="scenes" aria-hidden="true">${modes.map(m=>`<img class="scene" data-picture="${m}" alt="" src="${pictures[m]}" draggable="false">`).join('')}</div>
    <div class="shade"></div>
    <header class="mast">${branding}
      <div class="tools">${soundButton}${circle('settings','Inställningar','settings',21)}${fullButton}</div>
    </header>
    <div class="menu-main">
      <div class="ride-options">
        <div class="label ruled" id="mode-label">Välj ridpass</div>
        <button class="seat-option" data-do="toggle" data-value="bareback" role="switch" aria-checked="false">
          Barbacka<i class="toggle"></i>
        </button>
      </div>
      <div class="disciplines" role="group" aria-labelledby="mode-label">
        ${modes.map(m=>`<button class="discipline" data-do="mode" data-mode="${m}" aria-pressed="false">
          ${emblem(m)}<span>${modeName[m]}</span><i class="selected-dot"></i>
        </button>`).join('')}
      </div>
      <button class="choose" data-do="course">
        <span><strong id="course-name"></strong><small id="course-detail"></small></span>${icon('drop',18)}
      </button>
      <button class="primary start" data-do="start"><span>Starta ridpass</span>${icon('right',22)}</button>
    </div>
    <footer class="home-bottom">
      <nav class="links" aria-label="Mer">
        <button data-do="help">${icon('keyboard',21)}Kontroller</button>
        <span></span><button data-do="records">${icon('award',20)}<b><i>Mina </i>resultat</b></button>
      </nav>
      <button class="horse-info" data-do="profile" aria-label="Stallet">
        <img class="portrait" alt="">
        <span class="horse-name"><b>Stallet</b><small></small></span>
        ${icon('next',16)}
      </button>
    </footer>
  </section>
  <div id="loading" hidden>${mark}<span class="label">Förbereder ridhuset</span><i></i></div>`
}

export function paintMenu(player:Player) {
  const {mode}=player.options
  const {course}=player
  const root=must('#home')
  root.dataset.mode=mode
  root.querySelectorAll<HTMLElement>('[data-picture]').forEach(img=>img.classList.toggle('chosen',img.dataset.picture===mode))
  root.querySelectorAll<HTMLButtonElement>('.discipline').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.mode===mode))
  })
  setText(must('#course-name'),course.name)
  setText(must('#course-detail'),course.detail)
  must('.seat-option',root).setAttribute('aria-checked',String(player.options.bareback))
  const h=player.horse
  const portrait=must<HTMLImageElement>('.horse-info .portrait')
  if(portrait.getAttribute('src')!==portraits[h.id]) portrait.src=portraits[h.id]
  setText(must('.horse-name small'),h.name+' · Sköt om')
  must('.horse-info').setAttribute('aria-label','Stallet. Sköt om '+h.name+' eller byt häst')
  setText(must('.start span'),mode==='aids'?'Förbered övning':mode==='trail'?'Rid ut':'Starta ridpass')
  const type: Record<Discipline,string>={jump:'bana',dressage:'program',free:'ridhus',trail:'slinga',aids:'övning'}
  must('.choose').setAttribute('aria-label',`Välj ${type[mode]}. ${course.name}, ${course.detail}`)
  commonActions(player)
}
