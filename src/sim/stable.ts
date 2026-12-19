/** Published facts are kept separate from render settings. For two ponies
 * the public profile doesn't give a wither height. Never display a guess. */
export const horses=[
  {id:'dimma',name:'Dimma',coat:'Apelkastad skimmel',height:0,family:'Arabiskt fullblod',line:'Lindängens egen skimmel. Hon följer dig på alla ridpass.'},
  {id:'spot',name:'Spot',coat:'Skimmel',height:128,family:'Ponny',line:'Ljus päls, mörka ögon och en fläckig, rosa mule.'},
  {id:'buffalo',name:'Buffalo',coat:'Fux',height:142,family:'Svensk ridponny',line:'Från Gotland. Buffalo har tränat på skänkelvikning och vändningar.'},
  {id:'fred',name:'Fred',coat:'Brun',height:138,family:'Ponny',line:'Mörk man och svans, bruna sidor och vita tecken på benen.'},
  {id:'junior',name:'Junior',coat:'Isabell',height:134,family:'Welsh cob',line:'Gyllene päls och en ljus man. Junior tycker om att bli ompysslad.'},
  {id:'buddy',name:'Buddy',coat:'Brun',height:0,family:'Ponny',line:'Känn igen Buddy på den vita stjärnan i pannan.'},
  {id:'mille',name:'Mille',coat:'Brun i spelet',height:0,family:'Ponny',line:'Vi har gett Mille en varmbrun päls, mörka ben och en liten ljus fläck i pannan.'},
  {id:'ben',name:'Ben',coat:'Brun',height:139,family:'Benhill Ash',line:'Benhill Ash är hans fulla namn. Ben kommer från England och är utbildad i dressyr.'},
] as const
export function horseSize(index:number) {
  const horse=horses[index]
  return (horse?.height || (index===5?136:index===6?141:148))/148
}
export type Hall='club'|'small'|'large'
export const halls={
  club:{name:'Lindängen',width:22,length:42},
  small:{name:'Lilla ridhuset',width:20,length:40},
  large:{name:'Stora ridhuset',width:22,length:60},
} as const
export const hallText=(hall:Hall)=>halls[hall].name+' · '+halls[hall].width+' × '+halls[hall].length+' m'
export type Direction=1|-1
export const sideName=(side:Direction)=>side===1?'vänster':'höger'
export const opposite=(side:Direction):Direction=>side===1?-1:1
export type Visit={hall:'small'|'large',side:Direction,coach:boolean}
export const firstVisit:Visit={hall:'small',side:1,coach:true}
export const movements=['basic','corner','yield','canter'] as const
export type Exercise=typeof movements[number]
export const exerciseInfo={
  basic:['Grundhjälper','Skritt, trav och halt','Känn skillnaden mellan att driva framåt, ställa lätt och sakta av. Släpp trycket så snart hästen svarar.'],
  corner:['Hörnpassering','Forma hästen genom hörnet','Rid en mjuk båge. Innerskänkeln stödjer vid gjorden, yttertygeln håller ihop vägen och ytterskänkeln vaktar bakdelen.'],
  yield:['Skänkelvikning','Flytta i sidled i skritt','Rid framåt och åt sidan med nästan rak kropp. Hästen är lätt ställd från rörelseriktningen och korsar benen.'],
  canter:['Galoppfattning','Från trav till rätt galopp','Förbered i jämn trav. Samordna en lätt ställning, ytterskänkeln lite bak och ett kort tryck med innerskänkeln vid gjorden.'],
} as const
export const directionTitle=(exercise:Exercise,side:Direction)=>{
  const which=sideName(side)
  if(exercise==='basic') return 'Börja åt '+which
  if(exercise==='corner') return (side===1?'Vänster':'Höger')+' varv'
  if(exercise==='canter') return (side===1?'Vänster':'Höger')+' galopp'
  return 'Flytta åt '+which
}
