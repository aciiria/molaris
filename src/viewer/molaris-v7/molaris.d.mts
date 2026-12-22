import type { Object3D, Group, Intersection, Raycaster } from 'three'
export type Arch = 'Upper' | 'Lower'
export type ToothId = `Tooth_${1|2|3|4}${1|2|3|4|5|6|7|8}`
type Triple = [number,number,number]
type Side = 'mesial'|'distal'|'labial'|'buccal'|'palatal'|'lingual'
export interface SurfaceHit {
  toothId:ToothId
  fdi:number
  patientSide:'left'|'right'
  localPoint:Triple
  coordinates:Triple
  side:Side
  region:Side|'root'|'cervical'|'incisal'|'occlusal'
  material:'enamel'|'cementum'
  level:number
}
export interface Molaris {
  scene:Group
  teeth:Map<ToothId,Object3D>
  arches:Record<Arch,Object3D>
  gums:Record<Arch,Object3D>
  setGingiva(arch:Arch,opacity:number):void
  pick(raycaster:Raycaster):SurfaceHit|null
}
export function bindMolaris(scene:Group):Molaris
export function loadMolaris(url:string,fallbackURL?:string):Promise<Molaris>
export function resolveHit(hit?:Intersection|null):SurfaceHit|null
export function frameFor(node:Object3D):{version:1;space:'gltf-node-local';origin:Triple;mesial:Triple;facial:Triple;coronal:Triple;center:[number,number];radius:[number,number];height:number;cej:number[];patientSide:'left'|'right';edge:'incisal'|'occlusal';face:'buccal'|'labial';oral:'palatal'|'lingual'}

