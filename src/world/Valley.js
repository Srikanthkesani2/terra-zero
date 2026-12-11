import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { locations, litter } from '../systems/MissionSystem.js';
import { makeCollision } from '../systems/CollisionSystem.js';
import { crops } from '../systems/CommunitySystem.js';
import { bridges, isRoad, lanes, LIMIT, points, roads, river, terrainHeight } from './Layout.js';
import { cells as soilCells, plotGrid } from '../systems/FieldSystem.js';
import { surface } from './SurfaceMaterials.js';
import { season } from '../systems/SeasonSystem.js';

const boxGeometry = new THREE.BoxGeometry();
const sphereGeometry = new THREE.SphereGeometry(1, 12, 8);
const coneGeometry = new THREE.ConeGeometry(1, 1, 7);
const materials = new Map();
function material(color) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({color, roughness: .78}));
  return materials.get(color);
}
function shape(parent, geometry, color, x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(geometry, material(color));
  mesh.position.set(x,y,z);
  mesh.scale.set(width,height,depth);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const box = (p,c,x,y,z,w,h,d) => shape(p,boxGeometry,c,x,y,z,w,h,d);
const ball = (p,c,x,y,z,w,h,d) => shape(p,sphereGeometry,c,x,y,z,w,h,d);
const roof = (p,c,x,y,z,w,h,d) => shape(p,coneGeometry,c,x,y,z,w,h,d);
function group(parent,x=0,y=0,z=0) {
  const g = new THREE.Group();
  g.position.set(x,y,z);
  parent.add(g);
  return g;
}
function sign(parent, title, x, z) {
  const ground=terrainHeight(x,z);
  const board = document.createElement('canvas');
  board.width = 512;
  board.height = 100;
  const ctx = board.getContext('2d');
  ctx.fillStyle = '#172c29';
  ctx.fillRect(0,0,512,100);
  ctx.strokeStyle = '#d5b973';
  ctx.lineWidth = 6;
  ctx.strokeRect(8,8,496,84);
  ctx.fillStyle = '#f6e7b6';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title,256,64,470);
  const texture = new THREE.CanvasTexture(board);
  texture.colorSpace = THREE.SRGBColorSpace;
  const boardGeometry=new THREE.PlaneGeometry(4,.78);
  const boardMaterial=new THREE.MeshBasicMaterial({map:texture});
  for(const side of [-1,1]){
    const panel=new THREE.Mesh(boardGeometry,boardMaterial);
    panel.position.set(x,ground+1.7,z+side*.07);
    panel.rotation.y=side===1?0:Math.PI;
    parent.add(panel);
  }
  for (const side of [-1,1]) box(parent,0x674b33,x+side*1.7,ground+.85,z,.13,1.7,.13);
}
function batchScenery(scene, dynamic) {
  const batches = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse(obj=>{
    if(!obj.isMesh||obj.isInstancedMesh||dynamic.has(obj)||dynamic.has(obj.parent))return;
    const attributes=Object.keys(obj.geometry.attributes).sort().join(',');
    const key=`${obj.material.id}/${obj.castShadow}/${obj.receiveShadow}/${Boolean(obj.geometry.index)}/${attributes}`;
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(obj);
  });
  for(const meshes of batches.values()){
    if(meshes.length<2)continue;
    const geometries=meshes.map(mesh=>mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
    const combined=mergeGeometries(geometries);
    geometries.forEach(geometry=>geometry.dispose());
    if(!combined)continue;
    const batch=new THREE.Mesh(combined,meshes[0].material);
    batch.castShadow=meshes[0].castShadow;
    batch.receiveShadow=meshes[0].receiveShadow;
    meshes.forEach(mesh=>mesh.removeFromParent());
    scene.add(batch);
  }
}
export function buildValley(scene) {
  let seed = 181;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const collision = makeCollision();
  const road=surface('asphalt',0xc9cdd1,.84);
  const dirt=surface('loam',0xc7b599,.94);
  const terrain=surface('meadow',0xe0e6d1,.97);
  const plaster=surface('clay',0xf2debd);
  const roofing=surface('roof',0xbf9b84);
  const snowRoofs=[];
  function groundPatch(x,z,w,d,offset,paint,textureSize) {
    const geometry=new THREE.PlaneGeometry(w,d,Math.ceil(w/3),Math.ceil(d/3));
    geometry.rotateX(-Math.PI/2);
    const position=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
    for(let i=0;i<position.count;i++){
      const gx=x+position.getX(i),gz=z+position.getZ(i);
      position.setY(i,terrainHeight(gx,gz)+offset);
      uv.setXY(i,gx/textureSize,-gz/textureSize);
    }
    geometry.computeVertexNormals();
    const patch=new THREE.Mesh(geometry,paint);
    patch.position.set(x,0,z);
    patch.receiveShadow=true;
    scene.add(patch);
    return patch;
  }
  const tile=(LIMIT*2+8)/8;
  for(let ix=0;ix<8;ix++)for(let iz=0;iz<8;iz++){
    groundPatch((ix-3.5)*tile,(iz-3.5)*tile,tile,tile,-.026,terrain,5);
  }
  const groundMeshes=new Set([...scene.children].filter(obj=>obj.isMesh&&obj.material===terrain));
  for(const [x,z,w,d] of roads)groundPatch(x,z,w,d,.025,road,3.1);
  for(const [x,z,w,d] of lanes)groundPatch(x,z,w,d,.034,dirt,3.3);
  for(let n=-97;n<99;n+=5){
    box(scene,0xdfc58b,0,.042+terrainHeight(0,n),n,.12,.014,2).castShadow=false;
    if(n<30&&n>-71)box(scene,0xdfc58b,n,.042,0,2,.014,.12).castShadow=false;
  }
  for(const edge of [-4.65,4.65])box(scene,0xb4a98a,edge,.035,0,1.25,.07,160).castShadow=false;
  for(const side of [-1,1])box(scene,0xc1b089,river.x+side*3.8,.01,0,.58,.035,212).castShadow=false;
  const water = new THREE.MeshStandardMaterial({color:0x417f86,roughness:.28,metalness:.23});
  function waterStrip(x,z,w,d) {
    const strip=box(scene,0x417f86,x,.018,z,w,.046,d);
    strip.material=water;
    strip.castShadow=false;
    return strip;
  }
  const riverWater=waterStrip(35,0,7,212);
  const ripples=new THREE.InstancedMesh(boxGeometry,material(0x7ab1b5),68);
  scene.add(ripples);
  const waterDummy=new THREE.Object3D();
  const irrigation = waterStrip(22,23,.85,15);
  const windows=[];
  const warm=new THREE.MeshBasicMaterial({color:0xf4c989,transparent:true,opacity:.22,depthWrite:false,
    blending:THREE.AdditiveBlending,toneMapped:false});
  const puddles=[];
  const wetPaint=new THREE.MeshStandardMaterial({color:0x5d7070,roughness:.19,metalness:.18,transparent:true,opacity:0,depthWrite:false});
  const radial=document.createElement('canvas');
  radial.width=64;radial.height=64;
  const ctx=radial.getContext('2d'),gradient=ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'rgba(255,235,177,.90)');
  gradient.addColorStop(.4,'rgba(252,200,130,.57)');
  gradient.addColorStop(1,'rgba(240,181,107,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,64,64);
  warm.map=new THREE.CanvasTexture(radial);
  for(const [x,z] of [[-8,20],[.9,7],[5.3,-2],[0,-15],[20,-47],[28,-49],[-82,28],[-77,39],[46,3]]){
    const mesh=shape(scene,sphereGeometry,0x607072,x,terrainHeight(x,z)+.045,z,1.15,.007,.47);
    mesh.castShadow=false;
    mesh.material=wetPaint;
    puddles.push(mesh);
  }
  let frontDoor;
  function cottage(x,z,color,store=false) {
    const home = group(scene,x,terrainHeight(x,z),z);
    const width = store ? 7 : 6;
    const isHome=x===-14&&z===14;
    box(home,0x58594a,0,.17,0,width+.35,.34,5.35);
    const finish=plaster.clone();
    finish.color.setHex(color).multiplyScalar(1.28);
    const wall=(x,y,z,w,h,d)=>{const mesh=box(home,color,x,y,z,w,h,d);mesh.material=finish;return mesh;};
    if(isHome){
      for(const side of [-1,1]){
        wall(side*2.92,1.57,0,.18,2.9,5);
        wall(side*1.775,1.57,2.48,2.45,2.9,.15);
        collision.add(x+side*2.92,z,.10,2.56);
        collision.add(x+side*1.775,z+2.48,1.22,.11);
      }
      wall(0,1.57,-2.47,6,2.9,.15);
      wall(0,2.65,2.48,1.19,.74,.16);
      collision.add(x,z-2.47,3,.11);
      collision.add(x,z+2.53,.57,.16,w=>!w.homeOpen);
      box(home,0x988262,0,.28,0,5.82,.17,4.82);
      box(home,0xa89978,-1.42,.45,-1.35,1.27,.21,.9);
      box(home,0x788f82,-1.42,.58,-1.35,1.19,.12,.77);
      box(home,0xc9bfa6,-1.70,.66,-1.32,.31,.065,.56);
      box(home,0x735a48,1.67,.65,-1.24,1.30,.75,.42);
      box(home,0xb29773,1.67,1.06,-1.24,1.42,.09,.52);
      collision.add(x-1.42,z-1.35,.64,.48);
      collision.add(x+1.67,z-1.24,.66,.29);
    }else wall(0,1.57,0,width,2.9,5);
    for(const edge of [-1,1]){
      box(home,0xaba38b,edge*(width*.5-.11),1.51,2.56,.23,2.85,.12);
      box(home,0x75634f,edge*(width*.5+.05),.35,0,.11,.30,5.2);
    }
    for(const side of [-1,1]){
      const shutter=box(home,0x8c775d,side*(width*.5+.024),1.71,1.04,.065,.94,1.25);
      shutter.castShadow=false;
      box(home,0x556f72,side*(width*.5+.063),1.71,1.04,.055,.76,1.04);
    }
    for(const side of [-1,1]){
      const slope=box(home,store?0x386b60:0x704d3e,side*1.63,3.58,0,3.75,.22,5.85);
      slope.rotation.z=-side*.36;
      if(!store)slope.material=roofing;
      const frost=box(home,0xe1edf0,side*1.63,3.701,0,3.56,.023,5.55);
      frost.rotation.z=slope.rotation.z;
      frost.castShadow=false;
      frost.visible=false;
      snowRoofs.push(frost);
    }
    const gable = new THREE.Shape();
    gable.moveTo(-width/2,3);
    gable.lineTo(width/2,3);
    gable.lineTo(0,4.19);
    gable.closePath();
    const front = new THREE.ShapeGeometry(gable);
    for(const side of [-1,1]){
      const end = new THREE.Mesh(front,material(color));
      end.position.z=side*2.51;
      end.rotation.y=side===1?0:Math.PI;
      end.castShadow=true;
      home.add(end);
    }
    const doorPivot=isHome?group(home,-.52,.16,2.58):group(home,-.52,.16,2.535);
    box(doorPivot,0x624d39,.52,1,0,1.04,2,.105);
    for(const y of [.52,1.49])box(doorPivot,0x81694e,.52,y,.059,.81,.66,.026);
    box(doorPivot,0xd3bb8a,.86,.94,.07,.061,.08,.06);
    if(isHome)frontDoor=doorPivot;
    for(const side of [-1,1]){
      box(home,0xe8d6a7,side*1.95,1.75,2.55,1.44,1.22,.13);
      windows.push(box(home,0x456e76,side*1.95,1.75,2.63,1.22,.98,.08));
      box(home,0xc8b98e,side*1.95,1.75,2.69,.085,.96,.04);
      box(home,0x5f6740,side*1.95,1.02,2.62,1.36,.23,.38);
    }
    box(home,0x7c5640,2.2,4,-1,.6,1.8,.6);
    box(home,0xaaa087,0,.15,3.18,1.8,.27,1.3);
    if(!isHome)collision.add(x,z,width/2+.17,2.65);
  }
  cottage(-14,14,0xe1c398);
  cottage(-24,20,0xcdbd98);
  cottage(11,-17,0xd3ae84,true);
  cottage(23,-18,0xb58f6b,true);
  cottage(-18,-17,0xd6b291);
  cottage(-6,-26,0xb6b29a);
  const garage = group(scene,-11,0,9);
  box(garage,0xab9270,0,1.32,0,4.2,2.64,4.5);
  box(garage,0x545c4d,0,2.72,0,4.65,.24,4.9);
  box(garage,0x514d40,0,1.05,2.3,3.45,2.1,.15);
  for(let y=.3;y<2;y+=.3) box(garage,0x817c69,0,y,2.4,3.45,.035,.04);
  collision.add(-11,9,2.26,2.35);
  sign(scene,'ELDER CREEK',-22,22);
  sign(scene,'SUPPLY DEPOT',-6,10);
  sign(scene,'RECYCLING',-15,31);
  sign(scene,'CREEKSIDE FARM',18,29);
  sign(scene,'LOCAL MARKET',18,-13.8);
  sign(scene,'FUTURE DISTRICT',46,20);
  for (const [name,color] of [['depot',0x9d7145],['recycle',0x326e53]]) {
    const [x,z]=locations[name];
    box(scene,color,x,.55,z,1.4,1.1,1.05);
    box(scene,0xe0c586,x,1.14,z,1.53,.12,1.16);
  }
  cottage(20,-52,0xd9b486,true);
  cottage(-20,-51,0xbcba9a,true);
  cottage(14,36,0xe1c598,true);
  cottage(-34,38,0xb29c82);
  cottage(-41,38,0xd3b788);
  cottage(59,-63,0xb3b99f);
  cottage(-19,54,0xd1b89d);
  cottage(-88,9,0xd6ba97,true);
  cottage(-91,23,0xbbac85);
  cottage(-94,32,0xc8ad8c);
  cottage(-80,25,0xc0ba94);
  cottage(-74,45,0x997a60,true);
  cottage(-81,44,0xd1be9d,true);
  cottage(-32,-12,0xc8b392,true);
  cottage(-40,-13,0xd3c6ab,true);
  cottage(-51,9,0xc39b76,true);
  cottage(59,-60,0xbaae92,true);
  cottage(86,78,0xbdb19c);
  const fieldPaint=surface('loam',0xbba788,.91);
  groundPatch(-73,42,16,5,.034,fieldPaint,2);
  groundPatch(-72,47,17,5,.034,fieldPaint,2);
  const pitchPaint=surface('meadow',0xc8d2aa,.94);
  groundPatch(-74,20,10,13,.041,pitchPaint,4);
  groundPatch(-74,20,2.7,8,.053,fieldPaint,2);
  for(const z of [16.6,23.4]){
    box(scene,0xf1e5b7,-74,terrainHeight(-74,z)+.066,z,2.75,.022,.065).castShadow=false;
    for(const x of [-74.22,-74,-73.78]){
      box(scene,0xe5dcaf,x,terrainHeight(x,z)+.28,z,.055,.55,.055);
    }
  }
  const rows=new THREE.InstancedMesh(coneGeometry,material(0x8f954c),408);
  const stalk=new THREE.Object3D();
  for(let i=0;i<408;i++){
    const x=-80+Math.floor(i/24)*.89,z=40.2+(i%24)*.381;
    const h=.29+Math.sin(i*22.3)*.09;
    stalk.position.set(x,terrainHeight(x,z)+h*.6,z);
    stalk.scale.set(h*.33,h,h*.29);
    stalk.updateMatrix();
    rows.setMatrixAt(i,stalk.matrix);
  }
  scene.add(rows);
  cottage(23,60,0xc6a774);
  for(const [x,z,w,d,h] of [[-35,-22,9,6,7],[-47,-12,8,6,6],[-51,9,9,7,8]]){
    box(scene,0xc5bba0,x,h/2,z,w,h,d);
    box(scene,0x47554d,x,h+.18,z,w+.45,.36,d+.45);
    collision.add(x,z,w/2,d/2);
    for(let y=1.5;y<h;y+=1.8)for(let dx=-w/2+1;dx<w/2;dx+=1.7){
      box(scene,0x547a7a,x+dx,y,z+d/2+.04,1.05,.9,.09);
      box(scene,0xd0b994,x+dx,y-.51,z+d/2+.24,1.3,.13,.52);
    }
  }
  for(const id of ['outfitters','grocer','fuel','seeds','common','overlook','fishing','drift','trail']){
    const {name,position:[x,z]}=points[id];
    sign(scene,name.toUpperCase(),x,z-2);
  }
  for(const id of ['hamlet','barns','tavern','clinic','tools','ranger','station','canteen']){
    const [x,z]=points[id].position;
    sign(scene,points[id].name.toUpperCase(),x,z-1.7);
  }
  sign(scene,'MARKET GARDEN',17,40);
  sign(scene,'WILLOW FOOTBRIDGE · WALK ONLY',29.2,51.8);
  const fencing=(x,z,length)=>{
    box(scene,0xac8961,x,.59,z,length,.17,.14);
    box(scene,0xc7a37a,x,.92,z,length,.13,.16);
    for(let n=-length/2;n<=length/2;n+=1.8)box(scene,0x735840,x+n,.55,z,.15,1.1,.17);
    collision.add(x,z,length/2,.12);
  };
  fencing(-29,46,14);
  fencing(26,43.4,7);
  fencing(-20,16,6);
  const bench=(x,z)=>{
    box(scene,0xa37b51,x,.51,z,1.8,.13,.51);
    box(scene,0x986949,x,.83,z-.21,1.8,.37,.12);
    for(const side of [-1,1])box(scene,0x454c48,x+side*.64,.25,z,.13,.5,.35);
    collision.add(x,z,.92,.27);
  };
  bench(-24,41);
  bench(-34,44);
  bench(57,-70);
  box(scene,0x739164,-28,.045,40,12,.075,8);
  for(const x of [-32,-24]){
    box(scene,0xe1cc94,x,.09,40,.08,.03,7);
    for(const z of [38.7,41.3])box(scene,0xdedbc0,x,.71,z,.10,1.4,.10);
    box(scene,0xdedbc0,x,1.41,40,.1,.1,2.6);
  }

  for(const x of [-57,-45])for(const z of [-29,-19]){
    roof(scene,0xe7a750,x,.34,z,.29,.66,.29);
    collision.add(x,z,.18,.18);
  }
  for(const [x,z] of [[-71,-40],[-62,32],[62,66],[67,-59],[54,22]]){
    const rock=ball(scene,0x908d7c,x,.65,z,1.3,1.1,1.1);
    rock.rotation.z=.5;
    collision.add(x,z,1.1,.95);
  }
  for(const b of bridges.filter(b=>!b.unlock)){
    const built=group(scene,river.x,0,b.z);
    bridgeSurface(built,b.width,b.walking||b.id==='wood'?surface('roof',0xcdb490,.87):road);
    for(const side of [-1,1]){
      box(built,0x665640,0,.68,side*b.width/2,9,.18,.13);
      for(const x of [-4.1,-2,0,2,4.1])box(built,0x665640,x,.37,side*b.width/2,.14,.74,.14);
      collision.add(river.x,b.z+side*b.width/2,4.5,.10);
    }
  }
  const gate=group(scene,39,0,0);
  box(gate,0xa27541,0,.65,0,.2,.22,5.4);
  box(gate,0xe4c07e,0,.90,0,.2,.15,5.4);
  for(const z of [-2.6,2.6])box(gate,0x735943,0,.5,z,.2,1,.2);
  const scraps=litter.map(([x,z],i)=>{
    const item=group(scene,x,0,z);
    box(item,[0xa47855,0xb8aa9c,0x699292,0xa36b57][i],0,.21,0,.52,.37,.43).rotation.y=i;
    box(item,0xdcc58e,0,.42,0,.43,.06,.32).rotation.y=i;
    return item;
  });
  const lightPoles=[],lampPools=[];
  const lightCache=[0,1].map(()=>{
    const lamp=new THREE.PointLight(0xffcc89,0,10,2);
    scene.add(lamp);
    return lamp;
  });
  for(const [x,z] of [[-5,5],[-5,22],[6,-8],[14,-9],[29,4],[43,4],[43,16],[-19,-48],[20,-45],[29,-49],[53,-49],[-27,39],[17,33],[-85,19],[-84,34],[-76,40]]) {
    const y=terrainHeight(x,z);
    box(scene,0x424840,x,y+1.7,z,.13,3.4,.13);
    box(scene,0x424840,x+.38,y+3.4,z,.85,.12,.12);
    collision.add(x,z,.1,.1);
    lightPoles.push(box(scene,0x92917a,x+.75,y+3.33,z,.32,.09,.22));
    const spill=new THREE.Mesh(new THREE.PlaneGeometry(9,9),warm);
    spill.rotation.x=-Math.PI/2;
    spill.position.set(x+.98,y+.058,z);
    spill.visible=false;
    scene.add(spill);
    lampPools.push(spill);
  }
  const lit = new THREE.MeshStandardMaterial({color:0xffdca0,emissive:0xf3ae42,emissiveIntensity:1.5});
  const windowLight=new THREE.MeshStandardMaterial({color:0xffdb9e,emissive:0xc08952,emissiveIntensity:.74});
  const trees=[];
  for(let i=0;i<580;i++){
    const x=(random()-.5)*203,z=(random()-.5)*203;
    if(isRoad(x,z,2.5)||Math.abs(x-35)<6||(x>-65&&x<65&&z>-72&&z<73))continue;
    trees.push([x,z,.7+random()*1.5]);
  }
  trees.push([-20,18,1.15],[-24,11,1.25],[-12,35,1.3],[10,19,.95],[24,14,1.1],[8,-12,1.05]);
  const trunk = new THREE.InstancedMesh(boxGeometry,material(0x725941),trees.length);
  const crown = new THREE.InstancedMesh(coneGeometry,material(0x4d7447),trees.length*2);
  const dummy = new THREE.Object3D();
  for(const [i,[x,z,s]] of trees.entries()){
    const y=terrainHeight(x,z);
    dummy.position.set(x,y+s*.95,z);
    dummy.scale.set(s*.29,s*1.9,s*.29);
    dummy.updateMatrix();
    trunk.setMatrixAt(i,dummy.matrix);
    for(let j=0;j<2;j++){
      dummy.position.set(x,y+s*(2.25+j*.95),z);
      dummy.scale.set(s*(1.35-j*.39),s*2.55,s*(1.35-j*.39));
      dummy.updateMatrix();
      crown.setMatrixAt(i*2+j,dummy.matrix);
      crown.setColorAt(i*2+j,new THREE.Color().setHSL(.22+random()*.075,.22,.48+random()*.24));
    }
  }
  for(const [x,z,scale] of trees)collision.add(x,z,scale*.17,scale*.17);
  trunk.castShadow=crown.castShadow=true;
  scene.add(trunk,crown);
  const grass=new THREE.InstancedMesh(coneGeometry,material(0x829840),1250);
  let grassCount=0;
  for(let i=0;i<2000&&grassCount<1250;i++){
    const x=(random()-.5)*204,z=(random()-.5)*204;
    if(isRoad(x,z,.6)||Math.abs(x-35)<4)continue;
    dummy.position.set(x,terrainHeight(x,z)+.15,z);
    dummy.scale.set(.10,.35+random()*.28,.11);
    dummy.updateMatrix();
    grass.setMatrixAt(grassCount++,dummy.matrix);
  }
  grass.count=grassCount;
  scene.add(grass);
  const flowers=new THREE.InstancedMesh(sphereGeometry,material(0xffda99),48);
  for(let i=0;i<48;i++){
    const y=.18+random()*.11;
    dummy.position.set(-18.5+random()*6,y,22+random()*9);
    dummy.scale.set(.071,.046,.069);
    dummy.updateMatrix();
    flowers.setMatrixAt(i,dummy.matrix);
    flowers.setColorAt(i,new THREE.Color(i%3===0?0xffd38e:i%3===1?0xe2c9e3:0xf1f0db));
  }
  scene.add(flowers);
  for(let i=0;i<19;i++){
    const a=i/19*Math.PI*2;
    const hill=ball(scene,0x6c8666,Math.cos(a)*130,-9,Math.sin(a)*130,12+random()*21,12+random()*22,12+random()*15);
    hill.castShadow=false;
  }

  batchScenery(scene,new Set([frontDoor,...groundMeshes,...snowRoofs,...puddles,...lampPools,...lightPoles,...windows,...scraps,irrigation,riverWater,gate]));

  const [gx,gz]=locations.garden;
  const [fx,fz]=locations.farm;
  const garden=group(scene,gx,0,gz);
  const farm=group(scene,fx+3,0,fz);
  const plants=[];
  function plots(parent,count,rows,color) {
    const result=[];
    for(let row=0;row<rows;row++){
      const x=(row-(rows-1)/2)*1.65;
      box(parent,0x765e41,x,.065,0,1.32,.16,count*.73+.45);
      for(let i=0;i<count;i++){
        const plant=group(parent,x,.14,(i-(count-1)/2)*.73);
        for(const side of [-1,1]) ball(plant,color,side*.13,.26,0,.28,.12,.17).rotation.z=side*.58;
        roof(plant,0xbbc45d,0,.4,0,.17,.6,.17);
        result.push(plant);
      }
    }
    return result;
  }
  plants.push(plots(garden,5,3,0x638942),plots(farm,12,5,0x85a342));
  const pump=group(scene,12,0,13);
  box(pump,0x82765e,0,.2,1,2.3,.4,2);
  box(pump,0x477f83,0,.8,1,1.6,.8,1.1);
  const pipe=box(pump,0xb1bfb3,1.05,.65,1,1.1,.25,.28);
  const market=group(scene,18,0,-10);
  const foundation=box(market,0xc6ab80,0,.18,-2,7,.36,4.5);
  const posts=group(market);
  for(const x of [-3,3])for(const z of [-3.8,-.3])box(posts,0x705341,x,1.64,z,.19,3.28,.19);
  const awning=group(market);
  for(let n=0;n<12;n++)box(awning,n%2?0xe6cc99:0xa95137,-3.43+n*.62,3.23,-2,.64,.2,4.65);
  for(let n=0;n<4;n++)box(awning,0x83974d,-2.4+n*1.6,.86,-2.55,1.1,.5,.72);
  box(market,0x886d48,2, .5,.4,1,1,.75);
  const bridge=group(scene,35,0,0);
  const bridgeBase=group(bridge);
  for(const x of [-3,0,3])box(bridgeBase,0x605646,x,-.205,0,.62,.62,6);
  function bridgeSurface(parent,width,paint){
    const geo=new THREE.PlaneGeometry(10,width,10,1);
    geo.rotateX(-Math.PI/2);
    const position=geo.getAttribute('position');
    for(let i=0;i<position.count;i++)position.setY(i,.024+.140*Math.max(0,Math.min(1,5-Math.abs(position.getX(i)))));
    geo.computeVertexNormals();
    const deck=new THREE.Mesh(geo,paint);
    deck.receiveShadow=true;
    parent.add(deck);
    return deck;
  }
  const deck=bridgeSurface(bridge,6,surface('roof',0xd1c0a8,.82));
  const rails=group(bridge);
  for(const side of [-1,1]){
    box(rails,0x634e37,0,.72,side*3,8.5,.16,.15);
    for(const x of [-4,-2,0,2,4])box(rails,0x634e37,x,.42,side*3,.15,.84,.15);
  }

  const power=group(scene,41,0,-18);
  const panels=group(power);
  for(const x of [-2.3,0,2.3]){
    box(panels,0x596658,x,.5,0,.21,1,.21);
    const panel=box(panels,0x254d65,x,1.07,0,2.05,.1,1.7);
    panel.rotation.x=-.37;
    for(const z of [-.47,0,.47]) box(panels,0x719391,x,1.14+z*.39,z,2.02,.033,.035);
  }
  const turbine=group(power);
  box(turbine,0xdbd6bd,0,3.65,0,.24,7.3,.24);
  const rotor=group(turbine,0,7.2,.33);
  ball(rotor,0xc8c7ae,0,0,0,.28,.28,.28);
  for(let i=0;i<3;i++){
    const arm=group(rotor);
    arm.rotation.z=i*Math.PI*2/3;
    box(arm,0xe8e1c8,0,1.42,0,.21,2.85,.09);
  }
  const park=group(scene,46,0,15);
  const reserve=group(park);
  box(reserve,0x799c52,1,.04,0,10,.08,8);
  box(reserve,0xd7c58f,0,.07,0,1.4,.1,8);
  for(const x of [-3,3,5])for(const z of [-3,3]){
    box(reserve,0x675641,x,1,z,.28,2,.28);
    roof(reserve,0x518253,x,2.5,z,1.28,2.75,1.28);
  }
  const plaza=group(park);
  box(plaza,0xa49d8c,1,.07,0,10,.14,8);
  for(const x of [-2,3]){
    box(plaza,0x718d82,x,1.9,-2,2.7,3.8,2.1);
    for(let i=1;i<4;i++)box(plaza,0xb6d1ba,x,i,-.91,2.45,.43,.12);
    box(plaza,0x71904a,x,3.9,-2,2.75,.2,2.15);
  }
  const allotment=group(scene);
  const rawSoil=surface('loam',0x999a74,.96);
  const drySoil=surface('loam',0x926747,.93);
  const wetSoil=surface('loam',0x604a35,.85);
  const seedSoil=surface('loam',0xa98b61,.92);
  const seedBeds=soilCells.map(cell=>{
    const patch=box(allotment,0x8e825b,cell.x,.059,cell.z,plotGrid.width*.83,.12,plotGrid.length*.98);
    patch.material=rawSoil;
    return patch;
  });
  const plotMaterials=new THREE.MeshStandardMaterial({color:0x9ca14d,roughness:.84});
  const cropRows=new THREE.InstancedMesh(coneGeometry,plotMaterials,soilCells.length*4);
  allotment.add(cropRows);
  cropRows.frustumCulled=false;
  collision.add(12,14,1.04,1.0);
  collision.add(20,-9.6,.55,.48);
  for(const x of [15,21])for(const z of [-13.8,-10.3])collision.add(x,z,.14,.14,w=>w.market);
  for(const side of [-1,1])collision.add(35,side*3,4.5,.12,w=>w.road);
  for(const x of [44,49])collision.add(x,13,1.36,1.08,w=>w.park&&!w.conservation);
  const homes=group(scene,57,0,12);
  for(const z of [-4,4]){
    box(homes,0xd4cbb1,0,1.62,z,5.1,3.24,4.2);
    box(homes,0x506e58,0,3.32,z,5.45,.34,4.55);
    box(homes,0x476d71,0,1.96,z+2.11,2.5,1.3,.12);
    box(homes,0x718b57,0,3.51,z,4.7,.10,3.88);
    const solar=box(homes,0x2d5264,-.85,3.64,z,1.66,.11,1.5);
    solar.rotation.x=-.18;
    collision.add(57,z+12,2.62,2.16,w=>w.park&&Boolean(w.power));
  }
  const marker = new THREE.Mesh(new THREE.TorusGeometry(.82,.07,8,32),new THREE.MeshBasicMaterial({color:0xffdb79}));
  marker.rotation.x=-Math.PI/2;
  scene.add(marker);
  const coldTint=new THREE.Color();
  const tintTarget=new THREE.Color();
  let elapsed=0, previousWorld;
  function update(state, world, time, conditions, night, community=state.community, focus=[0,0]) {
    const progress=(mission,step)=>state.mission>mission||(state.mission===mission&&state.step>=step);
    scraps.forEach((obj,i)=>{obj.visible=!state.recycled.includes(i)&&state.litterIndex!==i;});
    frontDoor.rotation.y=THREE.MathUtils.lerp(frontDoor.rotation.y,world.homeOpen?1.32:0,.21);
    pipe.visible=world.irrigation||progress(2,5);
    irrigation.visible=world.irrigation && world.fieldIrrigation;
    foundation.visible=world.market||progress(4,5);
    posts.visible=world.market||progress(4,6);
    awning.visible=world.market;
    bridgeBase.visible=world.road||progress(5,5);
    deck.visible=world.road||progress(5,6);
    rails.visible=world.road;
    panels.visible=world.power==='solar'||(state.mission===6&&state.choice==='solar');
    turbine.visible=world.power==='wind'||(state.mission===6&&state.choice==='wind');
    rotor.rotation.z=time*(1+conditions.wind*2);
    reserve.visible=world.park&&world.conservation;
    plaza.visible=world.park&&!world.conservation;
    homes.visible=world.park&&Boolean(world.power);
    gate.visible=!world.road;
    const lightFade=night?Math.min(1,.29+(world.time%600-300)/17):0;
    warm.opacity=.36*lightFade;
    lightPoles.forEach((obj,i)=>{
      const broken=community.event&&Math.abs(obj.position.x+26.25)<.1&&obj.position.z===39;
      const on=night&&!broken&&(obj.position.x<38||world.power);
      obj.material=on?lit:material(0x92917a);
      lampPools[i].visible=on&&Math.hypot(focus[0]-obj.position.x,focus[1]-obj.position.z)<46;
    });
    windows.forEach((obj,index)=>{obj.material=night&&index%4!==0?windowLight:material(0x456e76);});
    const activeLamps=lampPools.map((lamp,i)=>({lamp,i,d:Math.hypot(focus[0]-lamp.position.x,focus[1]-lamp.position.z)}))
      .filter(entry=>entry.lamp.visible).sort((a,b)=>a.d-b.d);
    lightCache.forEach((lamp,i)=>{
      const selected=activeLamps[i];
      lamp.intensity=selected&&selected.d<17?26*lightFade:0;
      if(selected)lamp.position.copy(lightPoles[selected.i].position).addScalar(.015);
    });
    const currentSeason=season(world);
    flowers.visible=currentSeason.name==='Spring'||currentSeason.name==='Summer';
    const next=season(world,10);
    const fade=next!==currentSeason?1-((300-(world.seasonTime??world.time)%300)/10):0;
    const winter=currentSeason.name==='Winter'?1-fade:next.name==='Winter'?fade:0;
    const rain=conditions.rain>.5;
    road.roughness=rain?.30:winter>.3?.41:.84;
    road.color.setHex(rain?0x9fa7ae:winter>.3?0xc3cbd1:0xc9cdd1);
    wetPaint.opacity=THREE.MathUtils.lerp(wetPaint.opacity,rain?.67:0,.065);
    for(const puddle of puddles)puddle.visible=wetPaint.opacity>.06;
    for(const frost of snowRoofs)frost.visible=winter>.35;
    material(0x4d7447).color.setHex(0x4d7447).lerp(tintTarget.setHex(0xc9d7d2),winter*.79);
    grass.material.color.setHex(0x829840).lerp(tintTarget.setHex(0xc7d5c9),winter*.74);
    riverWater.scale.y=.046*(1+conditions.rain*.12);
    water.color.setHSL(.52,.39,.40+Math.sin(time*.62)*.045);
    tintTarget.setHex({Spring:0xcfe0b0,Summer:0xe1cda3,Monsoon:0xb5c8a5,Winter:0xf3f7ec}[currentSeason.name]);
    if(winter>.16)tintTarget.lerp(coldTint.setHex(0xf9fbff),winter*.25);
    if(world!==previousWorld){terrain.color.copy(tintTarget);previousWorld=world;}
    else terrain.color.lerp(tintTarget,.018);
    terrain.normalScale.setScalar(winter>.4?.24:.46);
    riverWater.position.y=.018+Math.sin(time*.55)*.003+conditions.rain*.004;
    if(time-elapsed<.19)return;
    elapsed=time;
    for(let i=0;i<68;i++){
      const z=((i*19+time*(1.5+conditions.rain*.8))%207)-103;
      waterDummy.position.set(35+Math.sin(i*3.21)*3,.052,z);
      waterDummy.scale.set(.055,.008,.56+(i%7)*.22);
      waterDummy.updateMatrix();
      ripples.setMatrixAt(i,waterDummy.matrix);
    }
    ripples.instanceMatrix.needsUpdate=true;
    const plot=community.plot;
    cropRows.visible=Boolean(plot.crop);
    let cropCount=0;
    for(const cell of soilCells){
      const sown=plot.sown.includes(cell.index)&&!plot.harvested.includes(cell.index);
      const tilled=plot.tilled.includes(cell.index);
      seedBeds[cell.index].material=sown&&plot.moisture>56?wetSoil:tilled?drySoil:sown?seedSoil:rawSoil;
      if(!plot.crop||!sown)continue;
      plotMaterials.color.setHex(crops[plot.crop].color);
      for(let i=0;i<4;i++){
        dummy.position.set(cell.x,.12+plot.growth*.005,cell.z+(i-1.5)*.46);
        dummy.scale.set(.13+plot.growth*.001,.13+plot.growth*.010,.13+plot.growth*.001);
        dummy.rotation.z=Math.sin(time*2+i)*.19*conditions.wind;
        dummy.updateMatrix();
        cropRows.setMatrixAt(cropCount++,dummy.matrix);
      }
    }
    cropRows.count=cropCount;
    cropRows.instanceMatrix.needsUpdate=true;
    plants.forEach((bed,index)=>{
      const growth=(index===0?world.garden:world.crop)/100;
      bed.forEach((plant,i)=>{
        plant.visible=growth>.01;
        plant.scale.setScalar(.12+growth*(index===0?1.35:1.07));
        plant.rotation.z=Math.sin(time*2+i*.4)*conditions.wind*.1;
      });
    });
  }
  const surfaceMaps=[road,dirt,terrain,plaster,roofing].map(mat=>[mat,mat.normalMap]);
  return {update,collision:collision.blocks,marker,
    get lampsLit(){return lampPools.filter(lamp=>lamp.visible).length;},
    setQuality(preset){
      const scale=preset==='low'?.23:preset==='medium'?.31:.43;
      for(const [mat,map] of surfaceMaps){
        mat.normalScale.setScalar(scale);
        const normal=preset==='low'?null:map;
        if(mat.normalMap!==normal){mat.normalMap=normal;mat.needsUpdate=true;}
      }
    }
  };
}

export function makeTruck(scene,yellow=0xe6ad3f) {
  const root=group(scene), body=group(root), dark=0x313b3a, glass=0x3a6672;
  box(body,dark,0,.54,0,1.84,.24,3.5);
  box(body,yellow,0,.87,0,2.02,.5,3.72);
  box(body,0x414745,0,1.045,.32,1.74,.11,1.38);
  box(body,yellow,0,1.15,1.43,1.95,.28,.87);
  box(body,yellow,0,1.83,.37,1.93,.11,1.48);
  const windows=new THREE.MeshStandardMaterial({color:0x91b0b4,transparent:true,opacity:.28,roughness:.19,depthWrite:false});
  const windshield=box(body,glass,0,1.50,1.10,1.70,.57,.035);
  windshield.material=windows;
  windshield.rotation.x=.14;
  windshield.castShadow=false;
  const rearWindow=box(body,glass,0,1.52,-.384,1.72,.52,.04);
  rearWindow.material=windows;
  rearWindow.castShadow=false;
  const door=group(body,-.963,.98,1.09);
  box(body,0x514d44,-.4,1.077,.27,.43,.14,.58);
  const seatBack=box(body,0x514d44,-.4,1.295,-.037,.45,.55,.11);
  seatBack.rotation.x=-.15;
  box(body,0x53504a,.37,1.13,.30,.44,.26,.63);
  box(body,0x343831,0,1.24,.913,1.71,.17,.26);
  const wheelPivot=group(body,-.39,1.439,.625), ring=new THREE.TorusGeometry(.144,.018,8,24);
  shape(wheelPivot,ring,0x302f2c,0,0,0,1,1,1);
  box(wheelPivot,0x555650,0,0,0,.243,.031,.033);
  let steeringAngle=0;
  const hands=[new THREE.Vector3(),new THREE.Vector3()];
  const feet=[new THREE.Vector3(-.27,1.004,.65),new THREE.Vector3(-.50,1.004,.65)];
  const hip=new THREE.Vector3(-.40,1.187,.235);
  box(body,dark,0,1.16,-.98,1.67,.13,1.18);
  for(const side of [-1,1]){
    for(const z of [-.36,1.04])box(body,yellow,side*.948,1.50,z,.058,.60,.053);
    if(side===1){
      box(body,yellow,.953,1.159,.36,.075,.32,1.34);
      const glassSide=box(body,glass,.951,1.49,.34,.030,.355,1.22);
      glassSide.material=windows;
      glassSide.castShadow=false;
    }else{
      box(door,yellow,0,.16,-.73,.08,.36,1.43);
      box(door,dark,-.045,.25,-.91,.035,.053,.22);
    }
    box(body,dark,side*1.03,1.29,.66,.23,.13,.12);
    if(side===1)box(body,0x735828,.993,1.23,.23,.035,.07,.22);
    box(body,yellow,side*.93,1.27,-1.1,.17,.42,1.45);
  }
  box(body,yellow,0,1.25,-1.79,1.97,.4,.14);
  box(body,dark,0,.68,1.9,2.11,.25,.14);
  box(body,dark,0,.67,-1.91,2.11,.24,.14);
  box(body,dark,0,1.01,1.886,.9,.19,.06);
  for(let i=0;i<5;i++)box(body,0x9c9c81,0,.945+i*.033,1.922,.89,.012,.022);
  const headlights=[-1,1].map(side=>box(body,0xefe3bd,side*.7,1.06,1.9,.36,.19,.065));
  const lampMaterial=new THREE.MeshStandardMaterial({color:0xffe3ac,emissive:0xffd397,emissiveIntensity:1.8});
  const beam=new THREE.SpotLight(0xffe0a3,38,19,.53,.75,1.2);
  beam.position.set(0,1.05,1.93);
  beam.target.position.set(0,.08,11);
  body.add(beam,beam.target);
  beam.visible=false;
  const brakes=[-1,1].map(side=>box(body,0x863735,side*.75,1.01,-1.877,.28,.23,.074));
  const brakeMaterial=new THREE.MeshStandardMaterial({color:0xff5144,emissive:0xd02b16,emissiveIntensity:1.5});
  const cargo=box(body,0xbc8c59,0,1.45,-1,1.24,.48,.92);
  const tires=[];
  const round=new THREE.CylinderGeometry(.44,.44,.32,20);
  round.rotateZ(Math.PI/2);
  for(const x of [-1.04,1.04])for(const z of [-1.22,1.22]){
    const steering=group(root,x,.45,z);
    const wheel=group(steering);
    shape(wheel,round,0x282d2c,0,0,0,1,1,1);
    shape(wheel,round,0x888777,Math.sign(x)*.05,0,0,1,.49,.49);
    box(wheel,0xc5be9f,Math.sign(x)*.24,0,0,.03,.12,.12);
    tires.push({steering,wheel,front:z>0});
  }
  return {root,chassis:body,pose:{hip,pitch:.16,hands,feet,driverSide:-1},
    get wheels(){return tires.map(({wheel})=>wheel.rotation.x);},
    animate(dt,speed,steer,braking,loaded,time,headlightsOn=false,{occupied=false,doorOpen=0,grade=0}={}){
    door.rotation.y=THREE.MathUtils.lerp(door.rotation.y,-doorOpen*1.09,Math.min(dt*9,1));
    body.rotation.x=THREE.MathUtils.lerp(body.rotation.x,-grade+(braking&&occupied?.019:0),Math.min(dt*6,1));
    steeringAngle=THREE.MathUtils.lerp(steeringAngle,-steer*1.23,Math.min(1,dt*9));
    wheelPivot.rotation.z=steeringAngle;
    for(let i=0;i<2;i++){
      const angle=(i===0?.51:Math.PI-.51)+steeringAngle;
      hands[i].set(wheelPivot.position.x+Math.cos(angle)*.145,wheelPivot.position.y+Math.sin(angle)*.145,.610);
    }
    cargo.visible=loaded;
    beam.visible=headlightsOn&&occupied;
    headlights.forEach(light=>{light.material=headlightsOn&&occupied?lampMaterial:material(0xefe3bd);});
    body.rotation.z=THREE.MathUtils.lerp(body.rotation.z,-steer*speed*.005,Math.min(1,dt*7));
    body.position.y=Math.sin(time*23)*Math.abs(speed)*.0017;
    tires.forEach(({steering,wheel,front})=>{
      steering.rotation.y=front?steer*.42:0;
      wheel.rotation.x+=speed*dt/.44;
    });
    brakes.forEach(light=>{light.material=braking?brakeMaterial:material(0x863735);});
  }};
}

export function makeTractor(scene) {
  const root=group(scene), body=group(root);
  box(body,0x3e5f49,0,.66,0,1.29,.36,2.68);
  box(body,0x788e61,0,1.05,.53,1.16,.64,1.38);
  box(body,0x353b36,0,1.31,-.42,.52,.19,.53);
  box(body,0x4e634e,0,2.36,-.37,1.53,.15,1.5);
  const back=box(body,0x353b36,0,1.52,-.68,.49,.41,.115);
  back.rotation.x=-.23;
  box(body,0x658355,0,1.22,.22,.48,.36,.49);
  const steering=group(body,0,1.707,.245);
  const ring=new THREE.TorusGeometry(.17,.018,8,26);
  const handWheel=shape(steering,ring,0x2a322e,0,0,0,1,1,1);
  handWheel.rotation.x=.45;
  box(steering,0x535c50,0,0,0,.281,.024,.045);
  const hands=[new THREE.Vector3(),new THREE.Vector3()];
  const feet=[new THREE.Vector3(.23,1.00,-.018),new THREE.Vector3(-.23,1.00,-.018)];
  const hip=new THREE.Vector3(0,1.465,-.413);
  const gradeArm=group(body,0,.46,-1.27);
  const plough=group(gradeArm,0,-.28,-.49);
  box(plough,0x725d42,0,.1,0,1.65,.093,.14);
  for(const x of [-.53,0,.53]){
    const blade=shape(plough,new THREE.DodecahedronGeometry(.19,0),0x6b7771,x,-.13,-.1,1,.62,1.18);
    blade.rotation.y=-.43;
    box(plough,0xab864b,x,.007,0,.045,.27,.09).rotation.x=-.18;
  }
  for(const x of [-.27,.27])box(gradeArm,0x40494a,x,0,-.27,.068,.087,.56).rotation.x=.35;
  box(gradeArm,0x946a41,0,.13,-.26,.079,.082,.65).rotation.x=.59;
  const planter=group(gradeArm,0,-.12,-.48);
  box(planter,0xb59054,0,.18,0,1.40,.28,.39);
  for(const x of [-.54,0,.54]){
    box(planter,0x54534b,x,-.06,0,.10,.31,.13);
    for(const z of [-.16,.16])ball(planter,0x4d514b,x,-.17,z,.10,.12,.067);
  }
  const harvest=group(gradeArm,0,-.22,-.53);
  box(harvest,0xaf7b48,0,.08,0,1.51,.22,.37);
  const reel=group(harvest,0,-.02,-.23);
  for(let i=0;i<5;i++){
    const section=group(reel);
    section.rotation.x=i*Math.PI*2/5;
    box(section,0x998365,0,.104,0,1.51,.046,.041);
  }
  const cargo=box(body,0xb88a57,0,1.18,-1.03,.60,.26,.37);
  const beam=new THREE.SpotLight(0xffe8b7,48,23,.53,.75,1.2);
  beam.position.set(0,1.14,1.25);
  beam.target.position.set(0,.09,12);
  body.add(beam,beam.target);
  beam.visible=false;
  for(const side of [-1,1]){
    box(body,0xbac0a5,side*.66,1.67,-.73,.09,1.33,.09);
    box(body,0xeee4ac,side*.40,1.1,1.23,.24,.17,.08);
  }
  const hubs=[];
  for(const x of [-.76,.76])for(const z of [-.90,.90]){
    const rear=z<0, size=rear?.60:.38;
    const shaft=group(body,x,size,z), wheel=group(shaft);
    const geometry=new THREE.CylinderGeometry(size,size,rear?.37:.25,14);
    geometry.rotateZ(Math.PI/2);
    shape(wheel,geometry,0x272f2a,0,0,0,1,1,1);
    shape(wheel,geometry,0xcfba77,Math.sign(x)*.05,0,0,1,.55,.55);
    hubs.push({shaft,wheel,size,rear});
  }
  return {root,chassis:body,pose:{hip,pitch:.40,hands,feet},
    get wheels(){return hubs.map(({wheel})=>wheel.rotation.x);},
    animate(dt,speed,steer,braking,loaded,time,night,{occupied=false,implement=false,implementKind='plough',grade=0}={}){
    beam.visible=Boolean(night&&occupied);
    cargo.visible=loaded;
    body.rotation.x=THREE.MathUtils.lerp(body.rotation.x,-grade,Math.min(1,dt*5));
    steering.rotation.z=THREE.MathUtils.lerp(steering.rotation.z,-steer*1.38,Math.min(1,dt*8));
    for(let i=0;i<2;i++){
      const angle=(i===0?.52:Math.PI-.52)+steering.rotation.z;
      hands[i].set(Math.cos(angle)*.158,1.707+Math.sin(angle)*.145,.245+Math.sin(angle)*.055);
    }
    gradeArm.rotation.x=THREE.MathUtils.lerp(gradeArm.rotation.x,implement?-.08:.49,Math.min(1,dt*7));
    plough.visible=implementKind==='plough';
    planter.visible=implementKind==='seeder';
    harvest.visible=implementKind==='harvester';
    if(implement&&harvest.visible)reel.rotation.x+=speed*dt*5;
    body.position.y=Math.sin(time*18)*Math.abs(speed)*.0022;
    hubs.forEach(({shaft,wheel,size,rear})=>{
      shaft.rotation.y=rear?0:steer*.35;
      wheel.rotation.x+=speed*dt/size;
    });
  }};
}

export function makeAnimal(scene,color,scale=1,kind='dog') {
  const root=group(scene);
  root.scale.setScalar(scale);
  const body=group(root);
  const hen=kind==='chicken',cow=kind==='cow',horse=kind==='horse',goat=kind==='goat',cat=kind==='cat';
  const long=horse||cow;
  const chest=long?.78:hen?.32:.44;
  const depth=long?.58:hen?.29:.39;
  const legs=hen?.23:long?.57:cat?.26:.35;
  const tall=horse?1.10:cow?.91:hen?.51:goat?.72:.54;
  ball(body,color,0,chest,0,hen?.23:long?.34:.20,hen?.24:long?.29:.19,depth);
  if(cow){
    for(const [x,y,z,w] of [[.23,.82,.12,.15],[-.27,.78,-.18,.17],[.09,1.015,-.21,.17]]){
      const patch=ball(body,0x514d46,x,y,z,w,.12,.20);
      patch.rotation.z=x>0?.36:-.34;
    }
  }
  if(horse)ball(body,color,0,.93,.31,.19,.38,.19).rotation.x=.37;
  const head=group(body,0,tall,depth*.82);
  ball(head,color,0,0,.11,hen?.14:long?.18:.13,hen?.13:.13,horse?.25:.17);
  ball(head,cow?0xb89c87:hen?0xd7a057:0x473d36,0,-.046,.246,hen?.055:long?.15:.099,.068,hen?.095:.074);
  for(const side of [-1,1]){
    ball(head,0x322b23,side*(long?.143:.103),.041,.162,.021,.022,.025);
    if(!hen)roof(head,color,side*(long?.13:.095),.15,.015,.063,horse?.23:.15,.048).rotation.z=side*.36;
    if(goat||cow)roof(head,0xb5ab92,side*.16,.18,.06,.034,.25,.034).rotation.z=-side*.37;
  }
  if(hen){
    for(let i=0;i<3;i++)ball(head,0x9b453b,0,.114+i*.014,.041+i*.047,.035,.054,.040);
  }
  const tail=group(body,0,chest,-depth);
  ball(tail,hen?0x897963:horse?0x544038:color,0,-.03,-.16,.054,.075,long?.36:.24).rotation.x=long?.77:.24;
  const paws=[];
  for(const x of [-1,1])for(const z of (hen?[.01]:[-.83,.83])){
    const leg=group(body,x*(long?.22:.117),legs,z*depth*.66);
    ball(leg,hen?0xdca44d:color,0,-legs*.45,0,hen?.026:.075,legs*.49,hen?.03:.075);
    ball(leg,hen?0xcb943f:0x514840,0,-legs*.93,.03,hen?.044:.073,.045,.083);
    paws.push(leg);
  }
  return {root,animate(time,moving,dt=.13,rest=false){
    body.position.y=moving?Math.sin(time*15)*.017:0;
    tail.rotation.y=Math.sin(time*(cat?2.1:4))* (rest?.14:.46);
    head.rotation.x=THREE.MathUtils.lerp(head.rotation.x,rest&&long?.66:hen?.22+Math.sin(time*5)*.22:moving?.06:Math.sin(time*2)*.07,Math.min(1,dt*5));
    paws.forEach((leg,i)=>{leg.rotation.x=THREE.MathUtils.lerp(leg.rotation.x,moving?Math.sin(time*10+(i%2?Math.PI:0)+(i>=2?Math.PI:0))*.48:0,Math.min(1,dt*7));});
  }};
}
