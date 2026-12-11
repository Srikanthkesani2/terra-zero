import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { locations, litter } from '../systems/MissionSystem.js';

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
    panel.position.set(x,1.7,z+side*.07);
    panel.rotation.y=side===1?0:Math.PI;
    parent.add(panel);
  }
  for (const side of [-1,1]) box(parent,0x674b33,x+side*1.7,.85,z,.13,1.7,.13);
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
  const obstacles = [];
  const road = new THREE.MeshStandardMaterial({ color:0x66665c, roughness:.84 });
  const lane = (x,z,w,d) => {
    const mesh = box(scene,0x66665c,x,.013,z,w,.035,d);
    mesh.material = road;
    mesh.castShadow = false;
  };
  const terrainTexture = document.createElement('canvas');
  terrainTexture.width = terrainTexture.height = 256;
  const textureContext = terrainTexture.getContext('2d');
  textureContext.fillStyle = '#b7bd88';
  textureContext.fillRect(0,0,256,256);
  for(let i=0;i<2100;i++){
    const tint=Math.floor(95+random()*130);
    textureContext.fillStyle=`rgba(${tint},${tint+6},${Math.floor(tint*.73)},.15)`;
    textureContext.fillRect(random()*256,random()*256,1+random()*7,1+random()*7);
  }
  const terrainMap = new THREE.CanvasTexture(terrainTexture);
  terrainMap.colorSpace = THREE.SRGBColorSpace;
  terrainMap.wrapS=terrainMap.wrapT=THREE.RepeatWrapping;
  terrainMap.repeat.set(13,13);
  terrainMap.anisotropy=4;
  const terrain = box(scene,0x829757,0,-.22,0,132,.42,132);
  terrain.material = new THREE.MeshStandardMaterial({color:0x9da87a,map:terrainMap,roughness:1});
  terrain.castShadow=false;
  lane(0,0,8,112);
  lane(-12,0,80,7);
  lane(-8,16,6,34);
  lane(14,14,5,24);
  lane(18,-5,5,14);
  for (let n=-50;n<55;n+=5) {
    box(scene,0xdfc58b,0,.042,n,.12,.014,2).castShadow=false;
    if(n<30) box(scene,0xdfc58b,n,.042,0,2,.014,.12).castShadow=false;
  }
  const water = new THREE.MeshStandardMaterial({color:0x417f86,roughness:.28,metalness:.23});
  function waterStrip(x,z,w,d) {
    const strip=box(scene,0x417f86,x,.018,z,w,.046,d);
    strip.material=water;
    strip.castShadow=false;
    return strip;
  }
  waterStrip(35,0,7,128);
  const irrigation = waterStrip(22,23,.85,15);
  for(let i=0;i<42;i++){
    const z= (random()-.5)*126;
    const x=35+(random()-.5)*6;
    const streak=box(scene,0x649b9b,x,.045,z,.06,.008,.6+random()*1.2);
    streak.castShadow=false;
  }
  function cottage(x,z,color,store=false) {
    const home = group(scene,x,0,z);
    const width = store ? 7 : 6;
    box(home,0x58594a,0,.17,0,width+.35,.34,5.35);
    box(home,color,0,1.57,0,width,2.9,5);
    for(const side of [-1,1]){
      const slope=box(home,store?0x386b60:0x704d3e,side*1.63,3.58,0,3.75,.22,5.85);
      slope.rotation.z=-side*.36;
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
    box(home,0x593c2a,0,1.15,2.53,1,2,.12);
    box(home,0xe0c57c,.32,1.13,2.62,.08,.08,.06);
    for(const side of [-1,1]){
      box(home,0xe8d6a7,side*1.95,1.75,2.55,1.44,1.22,.13);
      box(home,0x456e76,side*1.95,1.75,2.63,1.22,.98,.08);
      box(home,0xc8b98e,side*1.95,1.75,2.69,.085,.96,.04);
      box(home,0x5f6740,side*1.95,1.02,2.62,1.36,.23,.38);
    }
    box(home,0x7c5640,2.2,4,-1,.6,1.8,.6);
    box(home,0xaaa087,0,.15,3.18,1.8,.27,1.3);
    obstacles.push([x,z,width/2,2.55]);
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
  obstacles.push([-11,9,2.1,2.25]);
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
  const scraps=litter.map(([x,z],i)=>{
    const item=group(scene,x,0,z);
    box(item,[0xa47855,0xb8aa9c,0x699292,0xa36b57][i],0,.21,0,.52,.37,.43).rotation.y=i;
    box(item,0xdcc58e,0,.42,0,.43,.06,.32).rotation.y=i;
    return item;
  });
  const lightPoles=[];
  for(const [x,z] of [[-5,5],[-5,22],[6,-8],[14,-9],[29,4],[43,4],[43,16]]) {
    box(scene,0x424840,x,1.7,z,.13,3.4,.13);
    box(scene,0x424840,x+.38,3.4,z,.85,.12,.12);
    lightPoles.push(box(scene,0x92917a,x+.75,3.33,z,.32,.09,.22));
  }
  const lit = new THREE.MeshStandardMaterial({color:0xffdca0,emissive:0xf3ae42,emissiveIntensity:1.5});
  const trees=[];
  for(let i=0;i<390;i++){
    const x=(random()-.5)*129,z=(random()-.5)*129;
    if(Math.abs(x)<6 || Math.abs(z)<6 || Math.abs(x-35)<6 || (x>-27 && x<53 && z>-32 && z<38)) continue;
    trees.push([x,z,.7+random()*1.5]);
  }
  trees.push([-20,18,1.15],[-24,11,1.25],[-12,35,1.3],[10,19,.95],[24,14,1.1],[8,-12,1.05]);
  const trunk = new THREE.InstancedMesh(boxGeometry,material(0x725941),trees.length);
  const crown = new THREE.InstancedMesh(coneGeometry,material(0x4d7447),trees.length*2);
  const dummy = new THREE.Object3D();
  for(const [i,[x,z,s]] of trees.entries()){
    dummy.position.set(x,s*.95,z);
    dummy.scale.set(s*.29,s*1.9,s*.29);
    dummy.updateMatrix();
    trunk.setMatrixAt(i,dummy.matrix);
    for(let j=0;j<2;j++){
      dummy.position.set(x,s*(2.25+j*.95),z);
      dummy.scale.set(s*(1.35-j*.39),s*2.55,s*(1.35-j*.39));
      dummy.updateMatrix();
      crown.setMatrixAt(i*2+j,dummy.matrix);
      crown.setColorAt(i*2+j,new THREE.Color().setHSL(.22+random()*.075,.22,.48+random()*.24));
    }
  }
  trunk.castShadow=crown.castShadow=true;
  scene.add(trunk,crown);
  const grass=new THREE.InstancedMesh(coneGeometry,material(0x829840),1250);
  let grassCount=0;
  for(let i=0;i<2000&&grassCount<1250;i++){
    const x=(random()-.5)*126,z=(random()-.5)*126;
    if(Math.abs(x)<4.2 || Math.abs(z)<3.9 || Math.abs(x-35)<4 || (Math.abs(x+8)<3.3&&z>0&&z<33)
      || (Math.abs(x-14)<2.7&&z>1&&z<27) || (Math.abs(x-18)<2.7&&z<2&&z>-12))continue;
    dummy.position.set(x,.15,z);
    dummy.scale.set(.10,.35+random()*.28,.11);
    dummy.updateMatrix();
    grass.setMatrixAt(grassCount++,dummy.matrix);
  }
  grass.count=grassCount;
  scene.add(grass);
  for(let i=0;i<19;i++){
    const a=i/19*Math.PI*2;
    const hill=ball(scene,0x6c8666,Math.cos(a)*101,-8,Math.sin(a)*101,12+random()*21,12+random()*22,12+random()*15);
    hill.castShadow=false;
  }

  batchScenery(scene,new Set([...lightPoles,...scraps,irrigation]));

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
  for(const x of [-3,0,3])box(bridgeBase,0x605646,x,.14,0,.62,.65,6);
  const deck=box(bridge,0xbaa17c,0,.07,0,8.5,.15,6);
  const rails=group(bridge);
  for(const side of [-1,1]){
    box(rails,0x634e37,0,.72,side*3,8.5,.16,.15);
    for(const x of [-4,-2,0,2,4])box(rails,0x634e37,x,.42,side*3,.15,.84,.15);
  }
  lane(46,0,15,5.8);
  lane(45,8,4.8,17);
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
  const marker = new THREE.Mesh(new THREE.TorusGeometry(.82,.07,8,32),new THREE.MeshBasicMaterial({color:0xffdb79}));
  marker.rotation.x=-Math.PI/2;
  scene.add(marker);
  function update(state, world, time, conditions, night) {
    const progress=(mission,step)=>state.mission>mission||(state.mission===mission&&state.step>=step);
    scraps.forEach((obj,i)=>{obj.visible=!state.recycled.includes(i)&&state.litterIndex!==i;});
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
    lightPoles.forEach(obj=>{obj.material=world.power&&night?lit:material(0x92917a);});
    road.roughness=conditions.rain>.5?.27:.84;
    water.color.setHSL(.52,.33,.40+Math.sin(time*.62)*.028);
    plants.forEach((bed,index)=>{
      const growth=(index===0?world.garden:world.crop)/100;
      bed.forEach((plant,i)=>{
        plant.visible=growth>.01;
        plant.scale.setScalar(.12+growth*(index===0?1.35:1.07));
        plant.rotation.z=Math.sin(time*2+i*.4)*conditions.wind*.1;
      });
    });
  }
  function collision(x,z,radius,world){
    if(Math.abs(x)>60-radius||Math.abs(z)>60-radius)return true;
    if(x>31.5-radius&&x<38.5+radius&&(!world.road||Math.abs(z)>2.8-radius))return true;
    return obstacles.some(([a,b,w,d])=>Math.abs(a-x)<w+radius&&Math.abs(b-z)<d+radius);
  }
  return {update,collision,marker};
}

export function makePlayer(scene) {
  const root=group(scene);
  const model=group(root);
  const blue=0x467c82, skin=0xc78f62, pants=0x374649, boots=0x39372f;
  ball(model,blue,0,1.35,0,.31,.47,.19);
  ball(model,0x8d7354,0,1.4,-.17,.25,.28,.12);
  box(model,0x605441,0,1.04,0,.52,.11,.29);
  ball(model,skin,0,1.94,.02,.185,.22,.17);
  ball(model,0x604c3a,0,2.04,.005,.192,.135,.174);
  box(model,0xe6bf66,0,2.02,.14,.36,.07,.25);
  for(const x of [-.068,.068])ball(model,0x43372c,x,1.96,.164,.018,.018,.013);
  const arms=[],legs=[];
  for(const side of [-1,1]){
    const arm=group(model,side*.31,1.58,0);
    ball(arm,blue,0,-.145,0,.115,.23,.11);
    ball(arm,skin,0,-.39,.022,.078,.18,.08);
    arms.push(arm);
    const leg=group(model,side*.142,1,0);
    ball(leg,pants,0,-.33,0,.126,.43,.122);
    ball(leg,boots,0,-.79,.075,.122,.12,.203);
    legs.push(leg);
  }
  const carried=box(model,0xb28755,0,1.16,.49,.53,.36,.36);
  return {root,animate(time,moving,running,holding,working) {
    const stride=moving?Math.sin(time*(running?14:10))*(running?.8:.55):0;
    model.position.y=moving ? Math.abs(stride)*.075 : Math.sin(time*2)*.015;
    legs[0].rotation.x=stride;
    legs[1].rotation.x=-stride;
    arms.forEach((arm,i)=>{
      arm.rotation.x=holding?-1.08:working?-1.4+Math.sin(time*19)*.5:stride*(i===0?-.7:.7);
      arm.rotation.z=holding?(i===0?.26:-.26):0;
    });
    carried.visible=holding;
  }};
}

export function makeTruck(scene) {
  const root=group(scene), body=group(root), yellow=0xe6ad3f, dark=0x313b3a, glass=0x3a6672;
  box(body,dark,0,.54,0,1.84,.24,3.5);
  box(body,yellow,0,.87,0,2.02,.5,3.72);
  box(body,yellow,0,1.38,.37,1.88,.86,1.48);
  box(body,yellow,0,1.15,1.43,1.95,.28,.87);
  box(body,yellow,0,1.83,.37,1.93,.11,1.48);
  box(body,glass,0,1.55,1.131,1.62,.43,.03);
  box(body,glass,0,1.55,-.384,1.6,.42,.03);
  box(body,dark,0,1.16,-.98,1.67,.13,1.18);
  for(const side of [-1,1]){
    box(body,glass,side*.95,1.55,.37,.04,.43,1.14);
    box(body,dark,side*.975,1.55,.41,.04,.45,.064);
    box(body,dark,side*1.03,1.29,.66,.23,.13,.12);
    box(body,0x735828,side*.972,1.23,.23,.035,.07,.22);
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
  return {root,animate(dt,speed,steer,braking,loaded,time,headlightsOn=false){
    cargo.visible=loaded;
    beam.visible=headlightsOn;
    headlights.forEach(light=>{light.material=headlightsOn?lampMaterial:material(0xefe3bd);});
    body.rotation.z=THREE.MathUtils.lerp(body.rotation.z,-steer*speed*.005,Math.min(1,dt*7));
    body.position.y=Math.sin(time*23)*Math.abs(speed)*.0017;
    tires.forEach(({steering,wheel,front})=>{
      steering.rotation.y=front?steer*.42:0;
      wheel.rotation.x+=speed*dt/.44;
    });
    brakes.forEach(light=>{light.material=braking?brakeMaterial:material(0x863735);});
  }};
}
