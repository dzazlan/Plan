import {plotHouse} from '../src/templates/templates';
import {roofModel,roofPlanTriangles,roofBase,uncoveredRoof} from '../src/structure/roof';
import {buildingOutline} from '../src/structure/graph';
import {polygonArea} from '../src/core/geometry';
for(let i=0;i<8;i++){
 const p=plotHouse(i,50,80);
 const roof=p.roofs[0];
 for(const kind of ['hip','gable','flat','shed'] as const){
 roof.type=kind;
 roof.pitch=kind==='flat'?0:25;
 const m=roofModel(roofBase(p,roof),roof);
 const tris=roofPlanTriangles(m);
 const gap=polygonArea(m.eave)-tris.reduce((a,t)=>a+Math.abs(polygonArea(t)),0);
 if(Math.abs(gap)>1e-7||uncoveredRoof(p,roof.levelId))throw Error(i+' '+kind+' gap '+gap);
 }
 roof.points.forEach(q=>q.y+=2);
 if(!uncoveredRoof(p,roof.levelId))throw Error('missed shifted roof');
 roof.points=buildingOutline(p,roof.levelId)!;
 if(uncoveredRoof(p,roof.levelId))throw Error('repair failed '+i);
}
