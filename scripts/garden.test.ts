import {buildPlantGeometry} from '../src/view3d/builders/plants';
import {PLANTS} from '../src/core/catalog';
import {ISLAND} from '../src/furniture/gen/island';
import {buildFurniture} from '../src/view3d/builders/furniture';
import {makeItem} from '../src/core/factory';
import {Box3} from 'three';
for(const p of PLANTS){
 const geo=buildPlantGeometry(p.id);
 if(!Number.isFinite(geo.boundingSphere?.radius))throw Error(p.id);
}
for(const g of ISLAND){
 const obj=buildFurniture(makeItem('ground',g.id,0,0));
 const bounds=new Box3().setFromObject(obj);
 if(bounds.isEmpty()||!Number.isFinite(bounds.max.y))throw Error(g.id);
}
console.log(PLANTS.length,'plants and',ISLAND.length,'objects built');
