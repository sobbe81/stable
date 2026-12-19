import { Group, type Mesh } from 'three'
import { Horse } from './horse'
import { Rider } from './rider'
import { Tack } from './tack'
import { loadMesh } from './rig'
import { copyModel, schoolCoat } from './coat'
import { restMotion, type Motion } from '../sim/motion'
import grey from '../../assets/models/dimma.glb?url'
import person from '../../assets/models/rider.glb?url'

export class Team {
  readonly root = new Group()
  readonly person = new Group()
  readonly horse: Horse
  readonly rider: Rider
  readonly tack: Tack
  private constructor(horse: Mesh, rider: Mesh, private source: Awaited<ReturnType<typeof loadMesh>>[]) {
    this.root.scale.set(1.055, 1, 1.085)
    this.horse = new Horse(this.root, horse)
    this.horse.body.add(this.person)
    this.rider = new Rider(this.person, rider)
    this.tack = new Tack(this.root,this.horse)
    this.update(restMotion())
  }
  static async create() {
    const source = await Promise.all([loadMesh(grey),loadMesh(person)])
    return new Team(copyModel(source[0]),copyModel(source[1]),source)
  }
  companion(index:number,size:number) {
    const [horse,rider]=this.source.map(copyModel)
    const pad=schoolCoat(horse,rider,index)
    const other=new Team(horse,rider,this.source)
    other.root.scale.multiplyScalar(size)
    other.tack.pad.color.set(pad)
    return other
  }
  update(m: Motion) {
    const pose = this.horse.pose(m)
    this.rider.update(m, pose)
    this.tack.update(this.horse,this.rider,m.speed)
  }
}
