import * as T from 'three'
// The two source primitives are always ordered enamel, cementum.
const finishes={fracture:[.81,.614,.366,.57],cervical:[.752,.56,.334,.42],caries:[.105,.035,.012,.71],deep:[.068,.021,.009,.8],rim:[.438,.23,.084,.6]}
export function combineLoss(tooth,baseParts,site,items){
 if(tooth.userData.fdiNumber!==site.fdi||!items.length)throw Error('FDI mismatch')
 const src=baseParts.map(m=>m.geometry),skip=new Set(),group=new T.Group()
 if(src.some((g,i)=>g.index.count!==site.triangles[i]*3))throw Error('Phase 7 topology required')
 for(const {meta,data} of items){
  if(!site.patches.some(p=>p.id===meta.id))throw Error('Wrong site')
  for(const i of data.remove){
   if(skip.has(i))throw Error('Areas overlap. Select a connected variant or replace the current lesion.')
   skip.add(i)
  }
 }
 group.name='SurfaceLoss_'+site.fdi
 function add(g,m,key,root=false){
  const part=new T.Mesh(g,m)
  part.name=key;part.userData.surfaceMaterial=root?'Source_Cementum':'Source_Enamel';group.add(part)
  return part
 }
 src.forEach((g,i)=>{
  const out=g.clone(),idx=[],offset=i?site.triangles[0]:0
  for(let f=0;f<g.index.count;f+=3)if(!skip.has(f/3+offset))idx.push(g.index.getX(f),g.index.getX(f+1),g.index.getX(f+2))
  out.setIndex(idx)
  const mat=baseParts[i].material.clone()
  mat.emissive.setHex(0)
  add(out,mat,group.name+'_'+i,!!i)
 })
 for(const {meta,data} of items){
  const bins=new Map(),n=src[0].attributes.position.count
  for(let f=0;f<data.faces.length;f+=4){
   const tag=data.faces[f],bin=tag<2?tag:2
   if(!bins.has(bin))bins.set(bin,{pos:[],idx:[],colors:[],map:new Map()})
   const {pos,idx,colors,map}=bins.get(bin)
   for(let j=1;j<=3;j++){
    const ref=data.faces[f+j],key=ref
    if(!map.has(key)){
     map.set(key,pos.length/3)
     let geom,vertex
     if(ref<0){
      const a=-ref-1;geom=src[+(a>=n)];vertex=a>=n?a-n:a
      const v=geom.attributes.position
      pos.push(v.getX(vertex),v.getY(vertex),v.getZ(vertex))
     }else pos.push(...data.xyz.slice(3*ref,3*ref+3))
     if(tag>=2)colors.push(...finishes[tag===4?'rim':tag===3?'deep':meta.condition].slice(0,3))
     else{
      const c=geom?.attributes.color
      colors.push(...(c?[c.getX(vertex),c.getY(vertex),c.getZ(vertex)]:[1,1,1]))
     }
    }
    const ix=map.get(key)
    if(tag>=2){
     const rgb=finishes[tag===4?'rim':tag===3?'deep':meta.condition]
     for(let h=0;h<3;h++)colors[3*ix+h]=(colors[3*ix+h]+rgb[h])*.5
    }
    idx.push(ix)
   }
  }
  for(const [bin,b] of bins){
   let g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(b.pos,3))
   g.setAttribute('color',new T.Float32BufferAttribute(b.colors,3))
   g.setIndex(b.idx)
   if(bin===2&&meta.condition==='fracture')g=g.toNonIndexed()
   g.computeVertexNormals()
   if(bin<2){
    // Transfer the boundary normals and cervical tint from the original triangle.
    const source=src[bin],attr=source.attributes,tri=new T.Triangle(),p=new T.Vector3(),q=new T.Vector3(),w=new T.Vector3(),tmp=new T.Vector3()
    const offset=bin?site.triangles[0]:0
    const list=data.remove.map(i=>i-offset).filter(i=>i>=0&&i<site.triangles[bin]).map(i=>[0,1,2].map(j=>source.index.getX(3*i+j)))
    for(let i=0;i<g.attributes.position.count;i++){
     p.fromBufferAttribute(g.attributes.position,i)
     let min=Infinity,best
     for(const ids of list){
      tri.setFromAttributeAndIndices(attr.position,...ids)
      const d=tri.closestPointToPoint(p,q).distanceToSquared(p)
      if(d<min){min=d;best=ids;tri.getBarycoord(q,w)}
      if(d<1e-16)break
     }
     if(!best)continue
     for(const name of ['normal','color']){
      if(!attr[name])continue
      tmp.set(0,0,0)
      best.forEach((j,jj)=>tmp.addScaledVector(q.fromBufferAttribute(attr[name],j),w.getComponent(jj)))
      if(name==='normal')tmp.normalize()
      g.attributes[name].setXYZ(i,tmp.x,tmp.y,tmp.z)
     }
    }
   }
   const m=bin===2?new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:finishes[meta.condition][3]}):baseParts[bin].material.clone()
   m.emissive.setHex(0)
   const part=add(g,m,meta.id+'_'+bin,bin===1||meta.surface==='root')
   part.userData.lesionId=meta.id;part.userData.surface=meta.surface
  }
 }
 return group
}
export function disposeLoss(group){
 group.removeFromParent()
 group.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose()}})
}
