import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PlantSpecies } from '../../core/types';

// Procedural Maldivian tropical flora. Each species is merged into a single
// vertex-coloured geometry so a whole garden renders with one InstancedMesh per species.

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function prep(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, jitter = 0, r?: () => number): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  if (!ng.getAttribute('uv')) ng.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(ng.getAttribute('position').count * 2), 2));
  ng.deleteAttribute('color');
  const c = new THREE.Color(color);
  const n = ng.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    const k = jitter && r ? 1 + (r() - 0.5) * jitter : 1;
    for (let j = 0; j < 3 && i + j < n; j++) {
      arr[(i + j) * 3] = c.r * k;
      arr[(i + j) * 3 + 1] = c.g * k;
      arr[(i + j) * 3 + 2] = c.b * k;
    }
  }
  ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (g !== ng) g.dispose();
  return ng;
}

function trunkAlong(points: THREE.Vector3[], r0: number, r1: number, color: string, seg = 16): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const tube = new THREE.TubeGeometry(curve, seg, 1, 8, false);
  // taper the radius from r0 to r1 along the tube
  const pos = tube.getAttribute('position');
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    curve.getPointAt(t, center);
    const r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= 8; j++) {
      const idx = i * 9 + j;
      v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(r).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  tube.computeVertexNormals();
  return prep(tube, color);
}

/** A long leaf strip bending down under its weight. */
function frond(length: number, width: number, droop: number, color: string, r: () => number, taper = true): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, length, 2, 10);
  g.translate(0, length / 2, 0);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y / length;
    let x = pos.getX(i);
    if (taper) x *= Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.08));
    // fold the leaf slightly along its midrib
    const z = -droop * t * t * length - Math.abs(x) * 0.35;
    pos.setXYZ(i, x, y, z);
  }
  g.rotateX(-Math.PI / 2); // lie along +z… then droop is down (-y)
  g.computeVertexNormals();
  return prep(g, color, 0.25, r);
}

// Folded blades share a buffer so leaf detail doesn't multiply scene draw calls.
function foliage(radius:number,color:string,r:()=>number,squash=1,palm=false){
 const positions:number[]=[];
 const V=THREE.Vector3;
 function blade(root:THREE.Vector3,tip:THREE.Vector3,width:THREE.Vector3,bend:number){
   const mid=root.clone().lerp(tip,.48);
   mid.y+=bend;
   const l=mid.clone().add(width),right=mid.clone().sub(width);
   mid.y+=width.length()*.4;
   for(const p of [root,l,mid,mid,l,tip,root,mid,right,mid,tip,right])positions.push(p.x,p.y,p.z);
 }
 if(palm){
   const spine=(t:number)=>new V(0,radius*(.3*t-.77*t*t),-radius*t);
   for(let i=0;i<28;i++){
     const t=i/28;
     const a=spine(t),b=spine(t+1/28);
     blade(a,b,new V(radius*.009,0,0),0);
     if(i<2)continue;
     for(const side of [-1,1]){
       const len=radius*(.16+r()*.055)*Math.sin(t*2.95);
       const tip=a.clone().add(new V(side*len,-len*(.4+r()*.6),-radius*.094));
       blade(a,tip,new V(0,radius*.007,radius*.023),len*.24);
     }
   }
 }else{
   for(let i=0;i<190;i++){
     const theta=i*2.39996;
     const y=r()*2-1, radial=Math.sqrt(1-y*y);
     const dir=new V(Math.cos(theta)*radial,y*squash,Math.sin(theta)*radial);
     const base=dir.clone().multiplyScalar(radius*(.49+.32*r()));
     const end=dir.multiplyScalar(radius*(.9+.26*r()));
     end.y-=radius*.14*squash;
     blade(base,end,new V(-Math.sin(theta),r()*.6,Math.cos(theta)).multiplyScalar(radius*.098),radius*.09*squash);
   }
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geo.computeVertexNormals();
 return prep(geo,color,.55,r);
}

function blob(radius: number, color: string, r: () => number, detail = 1, squash = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const k = 0.82 + r() * 0.3;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k * squash, pos.getZ(i) * k);
  }
  g.computeVertexNormals();
  return prep(g, color, 0.25, r);
}

function place(g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
  g.applyMatrix4(m);
  return g;
}

function flowers(parts: THREE.BufferGeometry[], center: THREE.Vector3, spread: number, count: number, color: string, r: () => number, size = 0.07) {
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const e = (r() - 0.3) * Math.PI;
    const d = spread * (0.85 + r() * 0.2);
    const g = prep(new THREE.IcosahedronGeometry(size * (0.7 + r() * 0.6), 0), color);
    parts.push(place(g, center.x + Math.cos(a) * Math.cos(e) * d, center.y + Math.sin(e) * d * 0.8, center.z + Math.sin(a) * Math.cos(e) * d));
  }
}

export function buildPlantGeometry(species: PlantSpecies): THREE.BufferGeometry {
  const r = rng(species.length * 7919 + species.charCodeAt(0));
  const parts: THREE.BufferGeometry[] = [];
  switch (species) {
    case 'mango':
    case 'lime':
    case 'guava': {
      const h=species==='mango'?6:species==='lime'?2.6:3.6;
      const fruit=species==='mango'?'#eda439':species==='lime'?'#adca29':'#e4dc78';
      const V=THREE.Vector3;
      parts.push(trunkAlong([new V(),new V(.04,h*.25,0),new V(0,h*.63,0)],h*.028,h*.011,'#80604b'));
      for(let i=0;i<12;i++){
        const a=i*2.4, reach=h*(.28-i*.016);
        const x=Math.cos(a)*reach,z=Math.sin(a)*reach,y=h*(.49+i*.034);
        parts.push(trunkAlong([new V(0,h*(.25+i*.025),0),new V(x*.7,y*.77,z*.7),new V(x,y,z)],h*.012,.012,'#785638',7));
        parts.push(place(foliage(h*.17,i%3?'#367636':'#518c32',r,.86),x,y,z));
        for(let j=0;j<15;j++){
          const theta=a+j*2.4,dx=x+Math.sin(theta)*h*.116,dz=z+Math.cos(theta)*h*.116;
          parts.push(place(frond(h*.071,h*.03,.7,j%2?'#5c983e':'#2f6930',r),dx,y+(r()-.5)*h*.19,dz,theta,.38));
          if(j<3) parts.push(place(prep(new THREE.SphereGeometry(.055,7,5).scale(1,1.35,1),fruit),dx,y-h*.115,dz));
        }
      }
      break;
    }
    case 'areca':
    case 'fern':
    case 'aloe':
    case 'calathea': {
      const palm=species==='areca', fern=species==='fern',aloe=species==='aloe';
      for(let stem=0;stem<(palm?5:1);stem++){
        const a=stem*2.4, x=palm?.42*Math.cos(a):0,z=palm?.42*Math.sin(a):0,y=palm?2.2+r()*1.24:0;
        if(palm)parts.push(trunkAlong([new THREE.Vector3(x*.4,0,z*.4),new THREE.Vector3(x,y,z)],.046,.028,'#9d994a',8));
        for(let i=0;i<16;i++){
          const len=(palm?1.12:aloe?.49:fern?.65:.94)*(.74+r()*.26);
          const leaf=palm?foliage(len,i%2?"#518039":"#77a94a",r,1,true):frond(len,palm?.18:fern?.14:aloe?.09:.27,aloe?.05:.46,aloe?'#66978a':i%2?'#448634':'#78ab4d',r);
          parts.push(place(leaf,x,y,z,i*2.4+a,.44+i*.06));
        }
      }
      break;
    }
    case 'ixora':
    case 'periwinkle':
    case 'marigold': {
      const h=species==='ixora'?1.1:species==='marigold'?.48:.35;
      const col=species==='ixora'?'#ff5337':species==='marigold'?'#ffae12':'#eb92dc';
      for(let i=0;i<21;i++){
        const a=i*2.4,d=h*Math.sqrt(i/21)*.48,x=Math.cos(a)*d,z=Math.sin(a)*d,y=h*(1-d/h*.65-r()*.12);
        parts.push(trunkAlong([new THREE.Vector3(),new THREE.Vector3(x*.85,y*.5,z*.85),new THREE.Vector3(x,y,z)],.009,.004,'#347733',5));
        for(let j=0;j<5;j++){
          const angle=j*Math.PI*.4;
          parts.push(place(frond(h*.28,h*.13,.29,j%2?'#44842e':'#1b6937',r),x*.85,y*(.37+.09*j),z*.85,a+angle,.46));
          const radius=h*.043;
          const petal=prep(new THREE.SphereGeometry(radius,6,4).scale(.8,.48,1.26),col);
          parts.push(place(petal,x+radius*Math.sin(angle),y,z+radius*Math.cos(angle),angle,-.33));
        }
        parts.push(place(prep(new THREE.SphereGeometry(h*.026,6,4),'#ffe58b'),x,y+.008,z));
      }
      break;
    }
    case 'coconut': {
      const h = 9;
      const lean = 1.4;
      const top = new THREE.Vector3(lean, h, 0.2);
      parts.push(trunkAlong([new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.1, h * 0.35, 0), new THREE.Vector3(lean * 0.45, h * 0.7, 0.1), top], 0.2, 0.13, '#8b7357', 20));
      // trunk rings
      for (let i = 1; i < 12; i++) {
        const t = i / 12;
        const ring = prep(new THREE.TorusGeometry(0.2 - 0.07 * t, 0.018, 4, 10), '#6d5a43');
        parts.push(place(ring, lean * t * t * 0.95, h * t, 0.2 * t * t, 0, Math.PI / 2));
      }
      const nf = 14;
      for (let i = 0; i < nf; i++) {
        const a = (i / nf) * Math.PI * 2 + r() * 0.3;
        const up = i % 2 ? 0.15 : -0.25;
        const f = foliage(3.1+r()*.87,i%4===0?'#84933a':'#397237',r,1,true);
        parts.push(place(f, top.x, top.y, top.z, a, up));
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        parts.push(place(prep(new THREE.SphereGeometry(0.14, 8, 6), i % 2 ? '#7a8f2a' : '#6b5a1e'), top.x + Math.cos(a) * 0.22, top.y - 0.25, top.z + Math.sin(a) * 0.22));
      }
      break;
    }
    case 'pandanus': {
      // prop roots
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        parts.push(trunkAlong([new THREE.Vector3(Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7), new THREE.Vector3(Math.cos(a) * 0.3, 0.6, Math.sin(a) * 0.3), new THREE.Vector3(0, 1.1, 0)], 0.04, 0.05, '#9c8a6a', 6));
      }
      parts.push(trunkAlong([new THREE.Vector3(0, 0.9, 0), new THREE.Vector3(0.1, 2.2, 0), new THREE.Vector3(0.2, 3.0, 0)], 0.13, 0.1, '#8f7b5d', 8));
      const branches = [
        new THREE.Vector3(-1.2, 4.0, 0.3),
        new THREE.Vector3(1.3, 4.3, -0.2),
        new THREE.Vector3(0.2, 4.6, 1.1),
        new THREE.Vector3(0.3, 4.2, -1.2),
      ];
      for (const b of branches) {
        parts.push(trunkAlong([new THREE.Vector3(0.2, 3.0, 0), new THREE.Vector3(b.x * 0.5, b.y - 0.6, b.z * 0.5), b], 0.09, 0.06, '#8f7b5d', 8));
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const f = frond(1.6 + r() * 0.6, 0.12, 0.25, '#5a9a47', r);
          parts.push(place(f, b.x, b.y, b.z, a, -0.9 + r() * 0.8));
        }
        parts.push(place(blob(0.22, '#d9862b', r, 1), b.x, b.y - 0.25, b.z));
      }
      break;
    }
    case 'breadfruit': {
      parts.push(trunkAlong([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.1, 2.5, 0), new THREE.Vector3(0, 4, 0.1)], 0.28, 0.18, '#6a5540', 8));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        parts.push(trunkAlong([new THREE.Vector3(0, 3.2, 0), new THREE.Vector3(Math.cos(a) * 1.4, 4.6, Math.sin(a) * 1.4)], 0.1, 0.06, '#6a5540', 4));
      }
      for (let i = 0; i < 11; i++) {
        const a = r() * Math.PI * 2;
        const d = r() * 2.0;
        const y=5.2+r()*2;
        parts.push(trunkAlong([new THREE.Vector3(0,3.5,0),new THREE.Vector3(Math.cos(a)*d*.65,y*.8,Math.sin(a)*d*.65),new THREE.Vector3(Math.cos(a)*d,y,Math.sin(a)*d)],.1,.024,'#6a5540',7));
        parts.push(place(foliage(1.3 + r() * 0.6, i % 3 ? '#2f7034' : '#508a39', r), Math.cos(a) * d, y, Math.sin(a) * d));
      }
      flowers(parts, new THREE.Vector3(0, 5.6, 0), 2.6, 12, '#a3c34a', r, 0.18);
      break;
    }
    case 'banana': {
      for (let s = 0; s < 3; s++) {
        const ox = s === 0 ? 0 : (r() - 0.5) * 0.9;
        const oz = s === 0 ? 0 : (r() - 0.5) * 0.9;
        const hh = s === 0 ? 2.4 : 1.4 + r() * 0.6;
        parts.push(trunkAlong([new THREE.Vector3(ox, 0, oz), new THREE.Vector3(ox, hh, oz)], 0.14, 0.1, '#7c9a46', 4));
        const nl = s === 0 ? 8 : 5;
        for (let i = 0; i < nl; i++) {
          const a = (i / nl) * Math.PI * 2 + r();
          const f = frond(1.8 + r() * 0.6, 0.55, 0.45, i % 3 === 0 ? '#86b84a' : '#6fae3d', r, false);
          parts.push(place(f, ox, hh, oz, a, 0.55));
        }
      }
      parts.push(place(prep(new THREE.ConeGeometry(0.1, 0.35, 8), '#7a2e3a'), 0.3, 2.0, 0, 0, Math.PI));
      for (let i = 0; i < 5; i++) parts.push(place(prep(new THREE.CapsuleGeometry(0.03, 0.14, 3, 6), '#b7c63a'), 0.22 + (i % 2) * 0.06, 2.15 + i * 0.06, (i - 2) * 0.05, 0, 0, 0.6));
      break;
    }
    case 'papaya': {
      parts.push(trunkAlong([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 2, 0), new THREE.Vector3(0.1, 3.6, 0)], 0.11, 0.07, '#a39a7a', 8));
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        parts.push(trunkAlong([new THREE.Vector3(0.1, 3.6, 0), new THREE.Vector3(0.1 + Math.cos(a) * 0.9, 3.9, Math.sin(a) * 0.9)], 0.015, 0.01, '#8aa64a', 3));
        const leaf = blob(0.38, '#4f9a3a', r, 0, 0.25);
        parts.push(place(leaf, 0.1 + Math.cos(a) * 1.1, 3.95, Math.sin(a) * 1.1));
      }
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        parts.push(place(prep(new THREE.SphereGeometry(0.1, 8, 6), i % 3 ? '#8ab43a' : '#e0a12a'), 0.1 + Math.cos(a) * 0.14, 3.3 - (i % 2) * 0.15, Math.sin(a) * 0.14, 0, 0, 0, 1));
      }
      break;
    }
    case 'bougainvillea':
    case 'hibiscus':
    case 'coastal-shrub': {
      const h = species === 'bougainvillea' ? 2 : species === 'hibiscus' ? 1.8 : 1.2;
      const w = species === 'coastal-shrub' ? 0.8 : 0.65;
      const leaf = species === 'coastal-shrub' ? '#4b8f45' : species === 'hibiscus' ? '#2f6f2a' : '#3b7a32';
      for (let i = 0; i < 4; i++) parts.push(trunkAlong([new THREE.Vector3(0, 0, 0), new THREE.Vector3((r() - 0.5) * w, h * 0.6, (r() - 0.5) * w)], 0.04, 0.02, '#6b5136', 3));
      for (let i = 0; i < 9; i++) {
        const a = r() * Math.PI * 2;
        const d = r() * w;
        parts.push(place(blob(w * (0.55 + r() * 0.3), leaf, r, 1), Math.cos(a) * d, h * (0.35 + r() * 0.55), Math.sin(a) * d));
      }
      if (species === 'bougainvillea') {
        for (let i = 0; i < 7; i++) {
          const a = r() * Math.PI * 2;
          parts.push(place(blob(w * 0.45, i % 2 ? '#d9348a' : '#e0569e', r, 1), Math.cos(a) * w * 0.7, h * (0.5 + r() * 0.45), Math.sin(a) * w * 0.7));
        }
      } else if (species === 'hibiscus') flowers(parts, new THREE.Vector3(0, h * 0.62, 0), w * 1.05, 22, '#e2263d', r, 0.08);
      else flowers(parts, new THREE.Vector3(0, h * 0.55, 0), w * 1.05, 16, '#f8f4ea', r, 0.04);
      break;
    }
    case 'frangipani': {
      parts.push(trunkAlong([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.4, 0)], 0.14, 0.11, '#9b8b7a', 4));
      const tips: THREE.Vector3[] = [];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + r() * 0.4;
        const mid = new THREE.Vector3(Math.cos(a) * 0.6, 2.3, Math.sin(a) * 0.6);
        const tip = new THREE.Vector3(Math.cos(a) * 1.2, 3.3 + r() * 0.4, Math.sin(a) * 1.2);
        parts.push(trunkAlong([new THREE.Vector3(0, 1.4, 0), mid, tip], 0.08, 0.05, '#9b8b7a', 6));
        tips.push(tip);
      }
      for (const t of tips) {
        for (let i = 0; i < 7; i++) {
          const f = frond(0.45, 0.16, 0.1, '#3f7d32', r);
          parts.push(place(f, t.x, t.y, t.z, (i / 7) * Math.PI * 2, 0.45));
        }
        flowers(parts, new THREE.Vector3(t.x, t.y + 0.1, t.z), 0.14, 8, i2c(r), r, 0.06);
      }
      break;
    }
    case 'sea-almond': {
      parts.push(trunkAlong([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.1, 4, 0), new THREE.Vector3(0, 9, 0.1)], 0.32, 0.1, '#5e4a38', 8));
      const tiers = [3.2, 4.9, 6.5, 8.0, 9.2];
      tiers.forEach((y, ti) => {
        const spread = 4.6 - ti * 0.85;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + ti;
          parts.push(trunkAlong([new THREE.Vector3(0, y - 0.2, 0), new THREE.Vector3(Math.cos(a) * spread * 0.5, y, Math.sin(a) * spread * 0.5)], 0.07, 0.04, '#5e4a38', 3));
        }
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + ti * 0.7;
          const d = spread * (0.3 + r() * 0.25);
          const col = r() < 0.15 ? '#b5532a' : r() < 0.5 ? '#3a7d2e' : '#2f6f28';
          parts.push(place(foliage(spread * 0.32, col, r, 0.35), Math.cos(a) * d, y + 0.2, Math.sin(a) * d));
        }
      });
      break;
    }
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeBoundingSphere();
  return merged;
}

function i2c(r: () => number) {
  return r() < 0.5 ? '#fff6dc' : '#ffe9a8';
}

const geoCache = new Map<PlantSpecies, THREE.BufferGeometry>();
export function plantGeometry(species: PlantSpecies): THREE.BufferGeometry {
  let g = geoCache.get(species);
  if (!g) {
    g = buildPlantGeometry(species);
    geoCache.set(species, g);
  }
  return g;
}

let plantMat: THREE.MeshStandardMaterial | null = null;
export function plantMaterial(): THREE.MeshStandardMaterial {
  if (!plantMat) plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, flatShading: false });
  return plantMat;
}
