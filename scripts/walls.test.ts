import {makeWall,emptyProject,makeOpening} from '../src/core/factory';
import {buildWallGeometry} from '../src/view3d/builders/walls';
for(const bulge of [0,.5,-.5]){
 for(const heightEnd of [3,3.8]){
 const p=emptyProject();
 const w=makeWall(p.levels[0].id,{x:0,y:0},{x:5,y:0},{height:3,heightEnd,bulge,thickness:.18});
 p.walls.push(w);
 const op=makeOpening(w.id,'window',.5);
 p.openings.push(op);
 const g=buildWallGeometry(w,p);
 const pos=g.getAttribute('position'), normal=g.getAttribute('normal');
 let tops=0,heads=0;
 for(let i=0;i<pos.count;i+=3){
  const y=pos.getY(i), n=normal.getY(i);
  if(Math.abs(n)<.1)continue;
  if(y>=2.99){if(n<.9)throw Error('inward wall top');tops++}
  if(Math.abs(y-op.sill-op.height)<.001){if(n>-.9)throw Error('inward lintel');heads++}
 }
 if(!tops||!heads)throw Error('missing wall face');
 if(!bulge){
  g.computeBoundingBox();
  if(Math.abs(g.boundingBox!.max.z-g.boundingBox!.min.z-w.thickness)>1e-6)throw Error('wall thickness');
 }
}
}
console.log('Wall normals and thickness passed');
