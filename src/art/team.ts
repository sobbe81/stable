import { Group, type Mesh } from 'three'
import { Horse } from './horse'
import { Rider } from './rider'
import { Tack } from './tack'
import { loadMesh } from './rig'
import { horseSize } from '../sim/stable'
import { copyModel, paintPony, schoolKit } from './coat'
import { restMotion, type Motion } from '../sim/motion'
import grey from '../../assets/models/dimma.glb?url'
import person from '../../assets/models/rider.glb?url'

export class Team {
  readonly root = new Group()
  readonly person = new Group()
  readonly horse: Horse
  readonly rider: Rider
  readonly tack: Tack
  private appearance=0
  private constructor(private model: ReturnType<typeof copyModel>, rider: Mesh, private source: Awaited<ReturnType<typeof loadMesh>>[]) {
    this.root.scale.set(1.055, 1, 1.085)
    this.horse = new Horse(this.root, this.model)
    this.horse.body.add(this.person)
    this.rider = new Rider(this.person, rider)
    this.tack = new Tack(this.root,this.horse)
    this.update(restMotion())
  }
  static async create() {
    const source = await Promise.all([loadMesh(grey),loadMesh(person)])
    return new Team(copyModel(source[0]),copyModel(source[1]),source)
  }
  ride(bareback:boolean) {
    this.person.visible=true
    this.rider.bareback=bareback
    this.tack.dress(undefined,bareback)
  }
  mount(index:number) {
    if(this.appearance!==index) {
      paintPony(this.model,index)
      // Slightly broader through the chest on the cob and the two
      // smallest ponies. Keep the longitudinal stride scale independent.
      const build=[1,1.068,1.021,1.043,1.09,1.042,1.028,1.074][index]??1
      this.root.scale.set(1.055*build,1,1.085).multiplyScalar(horseSize(index))
      this.appearance=index
    }
  }
  companion(index:number) {
    const [horse,rider]=this.source.map(copyModel)
    const pad=schoolKit(rider,index)
    const other=new Team(horse,rider,this.source)
    other.tack.pad.color.set(pad)
    return other
  }
  update(m: Motion) {
    const pose = this.horse.pose(m)
    if(this.person.visible) this.rider.update(m, pose)
    this.tack.update(this.horse,this.rider,m)
  }
}
