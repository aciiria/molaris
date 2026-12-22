// Molaris surface contract v1. Coordinates are glTF tooth-node local.
const cache=new WeakMap()
export function frameFor(node){
 if(!cache.has(node))cache.set(node,JSON.parse(node.userData.surfaceFrame))
 return cache.get(node)
}
export function classify(f,p,root){
 const x=p.x-f.origin[0],y=p.y-f.origin[1],z=p.z-f.origin[2]
 const dot=a=>a[0]*x+a[1]*y+a[2]*z
 const m=dot(f.mesial),b=dot(f.facial),c=dot(f.coronal)
 const u=(m-f.center[0])/f.radius[0],v=(b-f.center[1])/f.radius[1]
 const angle=Math.atan2(b/f.radius[1],m/f.radius[0])
 const t=(1+angle/(2*Math.PI))*f.cej.length,i=Math.floor(t),r=t-i
 const line=f.cej[i%f.cej.length]*(1-r)+f.cej[(i+1)%f.cej.length]*r
 const level=(c-line)/Math.max(.35*f.height,f.height-line)
 const side=Math.abs(u)>=Math.abs(v)?(u>=0?'mesial':'distal'):(v>=0?f.face:f.oral)
 const edge=f.edge==='incisal'? .84 : .56+.26*Math.min(1,Math.max(Math.abs(u),Math.abs(v))**2)
 const region=root?'root':level<.18?'cervical':c/f.height>=edge?f.edge:side
 return {region,side,material:root?'cementum':'enamel',level,coordinates:[m,b,c]}
}
export function resolveHit(hit){
 if(!hit)return null
 let node=hit.object
 while(node&&!node.userData.toothId)node=node.parent
 if(!node)return null
 const f=frameFor(node),p=node.worldToLocal(hit.point.clone())
 const name=hit.object.userData.surfaceMaterial||hit.object.material.name
 if(!/_(Enamel|Cementum)$/i.test(name))throw Error('Unknown tooth material '+name)
 return {toothId:node.userData.toothId,fdi:node.userData.fdiNumber,patientSide:f.patientSide,
  localPoint:p.toArray(),...classify(f,p,/_Cementum$/i.test(name))}
}
