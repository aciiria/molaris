import * as T from 'three'
import {combineLoss} from './patch.mjs'
import {bindEruption} from './pose.mjs'

export function bindCore(model,plan,load,read){
 const poses=bindEruption(model,plan),records=new Map(),pool=new Map()
 const sphere=new T.SphereGeometry(1,18,12)
 const rules=Object.fromEntries(Object.values(plan.findings).map(r=>[r.code,r]))
 const matrix=a=>new T.Matrix4().fromArray(a)
 const vector=a=>new T.Vector3(...a)
 for(const [id,r] of poses.records){
  const base=['Enamel','Cementum'].map(n=>r.node.children.find(o=>o.material?.name.endsWith('_'+n)))
  if(base.some((o,i)=>o?.geometry.index.count!==3*r.d.triangles[i]))throw Error('Topology mismatch '+id)
  for(const o of base)o.material=o.material.clone()
  records.set(id,{...r,base,mode:'erupted',seq:0})
 }
 async function get(url){
  if(!pool.has(url))pool.set(url,Promise.resolve().then(()=>load(url)).catch(e=>{pool.delete(url);throw e}))
  return pool.get(url)
 }
 function release(group){
  if(!group)return
  group.removeFromParent()
  group.traverse(o=>{
   if(!o.isMesh)return
   if(o.userData.dynamic)o.geometry.dispose()
   for(const m of [o.material].flat())m.dispose()
  })
 }
 function check(id,entries){
  const rec=records.get(id)
  if(!rec)throw Error('Unknown FDI '+id)
  const list=entries.map(e=>{
   const r=plan.findings[e.finding]
   if(!r?.supportedFDI.includes(id))throw Error('Unsupported '+e.finding+' at '+id)
   if(r.scope==='surface'&&(!e.surfaces?.length||e.surfaces.some(x=>!rec.d.surfaces[r.code].includes(x))))throw Error('Unsupported surface at '+id)
   if(r.code==='apical'&&e.root&&!Object.hasOwn(rec.d.apices,e.root))throw Error('Unknown apex')
   return {...r,...{surfaces:e.surfaces,root:e.root}}
  })
  list.forEach((r,i)=>{if(list.slice(0,i).some(q=>!r.compatible.includes(q.code)))throw Error('Incompatible findings at '+id)})
  return list
 }
 async function surfaces(rec,list,group){
  const site=rec.d,items=[],masks=new Map(),requested=new Map()
  for(const r of list.filter(r=>r.scope==='surface')){
   if(!requested.has(r.code))requested.set(r.code,new Set())
   for(const t of r.surfaces)requested.get(r.code).add(t)
  }
  for(const [code,set] of requested){
   const fill=['amalgam','composite'].includes(code)
   if(set.has('occlusal')&&(set.has('mesial')||set.has('distal'))){
    const t=(set.has('mesial')?'M':'')+'O'+(set.has('distal')?'D':'')
    if(site.surfaces[code].includes(t)){
     for(const x of ['mesial','occlusal','distal'])set.delete(x)
     set.add(t)
    }
   }
   for(const surface of set){
    const meta=site.patches.find(p=>p.surface===surface&&p.condition===(fill?'caries':code))
    const data=await read(meta.url)
    if(!fill){items.push({meta,data});continue}
    for(const i of data.remove){
     if(i>=site.triangles[0])continue
     if(masks.has(i)&&masks.get(i)!==code)throw Error('Overlapping fillings')
     masks.set(i,code)
    }
   }
  }
  const removed=new Set(items.flatMap(x=>x.data.remove))
  for(const i of masks.keys())if(removed.has(i))throw Error('Filling overlaps a defect')
  const result=combineLoss(rec.node,rec.base,site,items.length?items:[{meta:site.patches[0],data:{remove:[],faces:[]}}])
  result.traverse(o=>{if(o.isMesh)o.userData.dynamic=true})
  group.add(result)
  if(!masks.size)return
  // Partition original triangles by material. No second shell or depth offset.
  const enamel=result.children[0],bins=new Map(),src=rec.base[0].geometry.index
  for(let i=0;i<site.triangles[0];i++){
   if(removed.has(i))continue
   const key=masks.get(i)||'base'
   if(!bins.has(key))bins.set(key,[])
   for(let j=0;j<3;j++)bins.get(key).push(src.getX(i*3+j))
  }
  const g=enamel.geometry,indices=[]
  g.clearGroups()
  for(const [key,idx] of bins){
   if(key==='base'){indices.push(...idx);continue}
   const m=rules[key].material,geom=g.clone()
   geom.setIndex(idx)
   const piece=new T.Mesh(geom,new T.MeshStandardMaterial({color:new T.Color(...m.linearRGB),roughness:m.roughness,metalness:m.metalness}))
   piece.name=key+'_'+site.fdi
   Object.assign(piece.userData,{dynamic:true,surfaceMaterial:'Filling_Enamel'})
   result.add(piece)
  }
  g.setIndex(indices)
 }
 async function set(id,entries){
  const rec=records.get(id),seq=rec?++rec.seq:0,list=check(id,entries),site=rec.d
  const has=c=>list.some(r=>r.code===c),mode=list.find(r=>r.pose)?.pose||'erupted'
  const group=new T.Group(),loss=list.some(r=>r.scope==='surface')
  try{
   if(loss)await surfaces(rec,list,group)
   for(const rule of list){
    for(const role of rule.assets){
     const d=site.components[role],scene=await get(d.url)
     const obj=scene.getObjectByName(d.node).clone(true)
     obj.matrixAutoUpdate=false;obj.matrix.fromArray(d.matrix)
     if(d.inverseModel)obj.matrix.multiply(matrix(d.inverseModel).invert())
     obj.traverse(o=>{
      if(!o.isMesh)return
      o.material=o.material.clone()
      o.userData.internal=role==='pulp'
      o.userData.surfaceMaterial=o.material.name.endsWith('Cementum')?'Root_Cementum':'Replacement_Enamel'
     })
     group.add(obj)
    }
    if(rule.code==='apical'){
     const lesion=new T.Mesh(sphere,new T.MeshStandardMaterial({color:new T.Color(...rule.material.linearRGB),transparent:true,opacity:rule.material.opacity,depthWrite:false}))
     lesion.name='Apical_'+id;lesion.userData.internal=true
     lesion.position.fromArray(site.apices[rule.root||site.defaultRoot])
     lesion.scale.fromArray(rule.radii);group.add(lesion)
    }
   }
   if(seq!==rec.seq){release(group);return false}
   const states=new Map([...records].map(([n,r])=>[n,n===id?mode:r.mode]))
   poses.apply(states)
  }catch(e){release(group);throw e}
  release(rec.group)
  const natural=!loss&&!has('implant')&&!has('retained')&&!has('missing')
  rec.node.visible=!has('missing')
  rec.base[0].visible=natural&&!has('crown');rec.base[1].visible=natural
  rec.node.add(group);rec.group=group;rec.mode=mode
  rec.motion=list.find(r=>r.motion)?.motion
  rec.pose=rec.rest.clone()
  if(mode!=='erupted')rec.pose.multiply(matrix(site.states[mode].matrix))
  rec.node.matrixAutoUpdate=false;rec.node.matrix.copy(rec.pose);rec.node.matrixWorldNeedsUpdate=true
  return true
 }
 function tick(seconds){
  for(const rec of records.values()){
   const m=rec.motion
   if(!m)continue
   const {frame,pivot}=rec.d,t=seconds*m.hz*2*Math.PI
   const p=vector(pivot),arm=vector(frame.origin).sub(p).addScaledVector(vector(frame.coronal),frame.height)
   const axis=vector(frame.coronal).cross(vector(frame.facial)).normalize()
   const a=m.facial*Math.sin(t)/arm.length()
   const shift=vector(frame.coronal).multiplyScalar(m.coronal*Math.sin(t*2))
   rec.node.matrix.copy(rec.pose).multiply(new T.Matrix4().makeTranslation(...p.clone().add(shift).toArray())).multiply(new T.Matrix4().makeRotationAxis(axis,a)).multiply(new T.Matrix4().makeTranslation(...p.negate().toArray()))
   rec.node.matrixWorldNeedsUpdate=true
  }
 }
 return {set,tick,records}
}

