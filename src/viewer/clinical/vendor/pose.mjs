import * as T from 'three'
// Bind at the rest pose, before animating either arch.
export function bindEruption(model,plan){
 const records=new Map(),bases={}
 model.updateMatrixWorld(true)
 for(const [key,d] of Object.entries(plan.sites)){
  const node=model.getObjectByName(key)
  if(node.userData.fdiNumber!==d.fdi)throw Error(key)
  records.set(d.fdi,{node,rest:node.matrix.clone(),d,mode:'erupted'})
 }
 for(const arch of ['upper','lower']){
  const gum=model.getObjectByName((arch==='upper'?'Upper':'Lower')+'_Gingiva')
  const base=gum.geometry,world=gum.matrixWorld.clone(),inv=world.clone().invert(),v=new T.Vector3()
  const direction=arch==='upper'?1:-1,delta=new Float32Array(base.attributes.position.count*3)
  for(let i=0;i<base.attributes.position.count;i++){
   v.fromBufferAttribute(base.attributes.position,i).applyMatrix4(world)
   const t=T.MathUtils.clamp((direction*v.y-plan.support[arch])/plan.support.ramp,0,1)
   v.y+=direction*plan.support.depth*t*t*(3-2*t)
   v.applyMatrix4(inv).sub(new T.Vector3().fromBufferAttribute(base.attributes.position,i)).toArray(delta,3*i)
  }
  bases[arch]={gum,base,delta,depth:0}
 }
 function apply(states){
  const depths={upper:0,lower:0}
  for(const [id,mode] of states){
   if(mode==='erupted')continue
   const site=records.get(id)?.d,pose=site?.states[mode]
   if(!pose)throw Error('Unsupported eruption state for FDI '+id)
   for(const key of pose.conflicts){
    const [num,value]=key.split('_')
    if(states.get(+num)===value)throw Error('FDI '+id+' and '+num+' would overlap. Change one position first.')
   }
   depths[site.arch]=Math.max(depths[site.arch],pose.supportDepth)
  }
  for(const [id,r] of records){
   const mode=states.get(id)||'erupted'
   if(r.mode===mode)continue
   r.mode=mode;r.node.matrixAutoUpdate=false;r.node.matrix.copy(r.rest)
   if(mode!=='erupted')r.node.matrix.multiply(new T.Matrix4().fromArray(r.d.states[mode].matrix))
   r.node.matrixWorldNeedsUpdate=true
  }
  for(const arch of ['upper','lower']){
   const b=bases[arch],depth=depths[arch]
   if(depth===b.depth)continue
   b.depth=depth
   if(b.gum.geometry!==b.base)b.gum.geometry.dispose()
   b.gum.geometry=b.base
   if(!depth)continue
   const g=b.gum.geometry=b.base.clone(),a=g.attributes.position.array
   for(let i=0;i<a.length;i++)a[i]+=b.delta[i]*depth/plan.support.depth
   g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere()
  }
  model.updateMatrixWorld(true)
 }
 return {apply,records}
}
