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
        const rice=parent===farm;
        box(plant,rice?0x638644:color,0,.25,0,.055,.5,.055);
        for(const side of [-1,1]){
          const leaf=box(plant,rice?0x6f9845:color,side*.12,.31,0,.052,.38,.06);
          leaf.rotation.z=side*.48;
          const upper=box(plant,rice?0x88a94d:color,side*.1,.44,.025,.04,.31,.045);
          upper.rotation.z=-side*.62;
        }
        if(rice){
          const stem=box(plant,0xb3a85b,.035,.58,.015,.032,.35,.035);
          stem.rotation.z=.13;
          for(let grain=0;grain<4;grain++){
            ball(plant,0xd4c27a,.04+(grain%2)*.055,.57-grain*.055,.03,.055,.034,.04);
          }
        }else{
          for(const side of [-1,1]) ball(plant,color,side*.13,.26,0,.28,.12,.17).rotation.z=side*.58;
          roof(plant,0xbbc45d,0,.4,0,.17,.6,.17);
        }
        result.push(plant);
      }
    }
    return result;
  }
  plants.push(plots(garden,5,3,0x638942),plots(farm,12,5,0x85a342));

  // A small fenced paddock gives the farm edge some life without occupying the crop rows.
  const paddock=group(scene,28.25,0,29.5);
  for(const x of [-1.9,1.9]){
    for(const z of [-4.6,-2.3,0,2.3,4.6])box(paddock,0x70543a,x,.62,z,.13,1.24,.13);
    for(const y of [.42,.9])box(paddock,0x9b7750,x,y,0,.12,.09,9.2);
  }
  for(const z of [-4.6,4.6]){
    for(const x of [-1.9,-.95,0,.95,1.9])box(paddock,0x70543a,x,.62,z,.13,1.24,.13);
    for(const y of [.42,.9])box(paddock,0x9b7750,0,y,z,3.9,.09,.12);
  }
  const trough=group(paddock,-.7,.0,3.7);
  box(trough,0x75634c,0,.32,0,1.35,.16,.62);
  box(trough,0x73979a,0,.42,0,1.16,.035,.45);

  const livestock=[];
  function makeCow(x,z,coat,patch){
    const animal=group(scene,x,0,z);
    ball(animal,coat,0,.98,0,.69,.49,1.02);
    ball(animal,coat,0,.83,-.57,.55,.39,.48);
    for(const [px,pz,scale] of [[-.34,.28,.24],[.29,-.27,.27],[-.1,-.42,.18]]){
      const mark=ball(animal,patch,px,1.06,pz,scale,.26,scale*1.15);
      mark.rotation.y=px*1.7;
    }
    const head=group(animal,0,1.03,.77);
    ball(head,coat,0,.04,.19,.36,.34,.37);
    ball(head,0xd2b8a0,0,-.1,.48,.27,.19,.22);
    for(const side of [-1,1]){
      ball(head,coat,side*.34,.2,.12,.19,.09,.15).rotation.z=side*.28;
      ball(head,0x352b25,side*.16,.15,.48,.035,.04,.035);
      roof(head,0xd8c6a8,side*.18,.47,.02,.075,.22,.075).rotation.z=-side*.22;
    }
    ball(animal,0xd5a2a2,0,.57,-.1,.23,.12,.26);
    const legs=[];
    for(const side of [-1,1])for(const fore of [-1,1]){
      const leg=group(animal,side*.39,.68,fore*.62);
      box(leg,coat,0,-.22,0,.18,.46,.2);
      box(leg,0x433a30,0,-.45,.035,.19,.12,.23);
      legs.push(leg);
    }
    const tail=group(animal,0,1.12,-.83);
    box(tail,coat,0,-.2,-.16,.09,.42,.09).rotation.x=-.55;
    ball(tail,0x45382d,0,-.41,-.29,.1,.13,.12);
    livestock.push({head,legs,tail,phase:x});
  }
  makeCow(27.25,27.4,0xe6dfcc,0x403b35);
  makeCow(29.05,31.3,0xc9a879,0x70513d);

  function makeGoat(x,z){
    const animal=group(scene,x,0,z);
    ball(animal,0xd7d0bd,0,.8,0,.48,.39,.68);
    const head=group(animal,0,1.08,.53);
    ball(head,0xd7d0bd,0,.06,.12,.27,.28,.3);
    ball(head,0xb99a78,0,-.05,.36,.2,.15,.16);
    for(const side of [-1,1]){
      ball(head,0xd7d0bd,side*.27,.18,.08,.17,.07,.13);
      roof(head,0x8b795f,side*.12,.44,.02,.07,.25,.07).rotation.z=-side*.18;
      ball(head,0x302b25,side*.12,.14,.37,.025,.03,.025);
    }
    const legs=[];
    for(const side of [-1,1])for(const fore of [-1,1]){
      const leg=group(animal,side*.28,.55,fore*.39);
      box(leg,0xc5bda9,0,-.2,0,.12,.39,.13);
      box(leg,0x484039,0,-.4,.02,.13,.09,.16);
      legs.push(leg);
    }
    livestock.push({head,legs,tail:null,phase:x+1.5});
  }
  makeGoat(26.5,32.9);

  const chickens=[];
  for(let i=0;i<5;i++){
    const bird=group(scene,24.5+(i%3)*.65,0,27.2+Math.floor(i/3)*.8);
    ball(bird,0xe5d7b6,0,.3,0,.2,.23,.27);
    ball(bird,0xb64c36,0,.49,.15,.09,.11,.09);
    roof(bird,0xc64d35,0,.57,.13,.055,.13,.055);
    ball(bird,0xd2a94e,0,.28,.29,.09,.045,.13);
    for(const side of [-1,1]){
      box(bird,0x9d7540,side*.08,.09,0,.035,.2,.035);
      ball(bird,0x302b25,side*.055,.38,.23,.018,.022,.018);
    }
    chickens.push(bird);
  }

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
    livestock.forEach(({head,legs,tail,phase})=>{
      head.rotation.x=.055+Math.sin(time*1.35+phase)*.075;
      legs.forEach((leg,index)=>{leg.rotation.x=Math.sin(time*2+phase+index*Math.PI)*.035;});
      if(tail)tail.rotation.x=Math.sin(time*3+phase)*.28;
    });
    chickens.forEach((bird,index)=>{
      bird.rotation.y=Math.sin(time*.9+index*2)*.16;
      bird.rotation.x=Math.max(0,Math.sin(time*2.3+index*1.7))*.16;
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
  return {root,ridePose(time,speed,steer){
    model.position.y=-.06+Math.sin(time*15)*Math.min(.018,Math.abs(speed)*.001);
    model.rotation.x=.12;
    legs.forEach((leg,i)=>{
      leg.rotation.x=-1.04+Math.sin(time*8+i*Math.PI)*.018;
      leg.rotation.z=i===0?-.12:.12;
    });
    arms.forEach((arm,i)=>{
      arm.rotation.x=-1.06;
      arm.rotation.z=(i===0?-.12:.12)-steer*.045;
    });
    carried.visible=false;
  },animate(time,moving,running,holding,working) {
    const stride=moving?Math.sin(time*(running?14:10))*(running?.8:.55):0;
    model.position.y=moving ? Math.abs(stride)*.075 : Math.sin(time*2)*.015;
    model.rotation.x=0;
    legs[0].rotation.set(stride,0,0);
    legs[1].rotation.set(-stride,0,0);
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


export function makeMotorcycle(scene) {
  const root=group(scene);
  const frame=group(root);
  const red=0xb94f37, dark=0x292e2b, metal=0x8e958b, seat=0x45372f;
  const tyreGeometry=new THREE.CylinderGeometry(.41,.41,.19,20);
  tyreGeometry.rotateZ(Math.PI/2);
  const rimGeometry=new THREE.CylinderGeometry(.245,.245,.205,16);
  rimGeometry.rotateZ(Math.PI/2);
  const wheels=[];
  const rear=group(root,0,.43,-.94);
  shape(rear,tyreGeometry,dark,0,0,0,1,1,1);
  shape(rear,rimGeometry,metal,0,0,0,1,1,1);
  ball(rear,0x555d57,0,0,0,.12,.12,.12);
  const frontSteer=group(root,0,.43,.88);
  shape(frontSteer,tyreGeometry,dark,0,0,0,1,1,1);
  shape(frontSteer,rimGeometry,metal,0,0,0,1,1,1);
  ball(frontSteer,0x555d57,0,0,0,.12,.12,.12);
  wheels.push(rear,frontSteer);

  // Low, compact frame, engine, tank and saddle.
  box(frame,metal,0,.79,-.1,.13,.13,1.48);
  const lower=box(frame,0x555e57,0,.54,.02,.12,.12,.74);
  lower.rotation.x=-.38;
  const engine=box(frame,0x777d73,0,.68,-.02,.53,.5,.48);
  engine.rotation.x=-.12;
  box(frame,0xb9b9a2,0,.7,.24,.56,.1,.08);
  box(frame,0x363b36,0,1.02,-.48,.6,.19,.82);
  const saddle=box(frame,seat,0,1.13,-.48,.56,.16,.8);
  saddle.rotation.x=-.08;
  const tank=ball(frame,red,0,1.14,.08,.48,.31,.65);
  tank.rotation.x=.14;
  box(frame,0xd7b88a,0,1.31,.1,.32,.035,.25);
  for(const side of [-1,1]){
    box(frame,red,side*.31,.88,-.47,.12,.3,.43);
    box(frame,metal,side*.27,.64,.07,.12,.12,.36).rotation.x=.24;
    const pipe=shape(frame,new THREE.CylinderGeometry(.105,.105,.92,10),0x77796f,side*.25,.63,-.52,1,1,1);
    pipe.rotation.x=Math.PI/2;
    box(frame,dark,side*.43,.72,-.62,.16,.13,.48);
    box(frame,metal,side*.53,.56,-.3,.32,.08,.12);
  }
  // Swing arm and visible rear suspension.
  const swing=box(frame,0x59615b,0,.49,-.58,.12,.1,.79);
  swing.rotation.x=.12;
  for(const side of [-1,1]){
    const shock=box(frame,0xb6ad91,side*.22,.74,-.57,.075,.55,.075);
    shock.rotation.x=-.28;
  }
  // Front fork, mudguard, headlamp and handlebar rotate together for steering.
  for(const side of [-1,1]){
    const fork=box(frontSteer,0xaaa995,side*.13,.44,0,.065,.83,.065);
    fork.rotation.x=-.16;
  }
  const fender=ball(frontSteer,red,0,.78,.02,.31,.13,.52);
  fender.scale.set(.31,.13,.52);
  const lamp=ball(frontSteer,0xf0d9a1,0,1.27,.12,.22,.22,.15);
  const lampShell=ball(frontSteer,dark,0,1.27,.045,.27,.27,.13);
  lamp.position.z=.18;
  const handle=box(frontSteer,dark,0,1.42,.08,.9,.075,.08);
  for(const side of [-1,1]){
    const grip=box(frontSteer,0x33312c,side*.49,1.42,.08,.2,.1,.12);
    grip.rotation.z=side*.16;
    const mirrorStem=box(frontSteer,metal,side*.31,1.67,.01,.035,.38,.035);
    mirrorStem.rotation.z=-side*.3;
    ball(frontSteer,dark,side*.4,1.85,.04,.14,.1,.055);
    box(frontSteer,0x7f8b83,side*.4,1.85,.075,.12,.065,.025);
  }
  box(frame,0x9c332a,0,1.02,-1.0,.22,.12,.12);
  box(frame,0x665e4d,0,.36,.08,.12,.08,.12);
  for(const side of [-1,1]){
    box(frame,dark,side*.34,.43,-.12,.26,.09,.11);
    box(frame,0x5c574c,side*.34,.88,.02,.11,.11,.1);
  }
  const lampGlow=new THREE.MeshStandardMaterial({color:0xffe3b4,emissive:0xf9ce79,emissiveIntensity:1.15});
  const light=shape(frontSteer,new THREE.SphereGeometry(1,12,8),0xffe3b4,0,1.27,.205,.14,.14,.06);
  light.material=lampGlow;
  const rearLamp=box(frame,0xc34a37,0,1.03,-.93,.24,.1,.08);
  const fenderBack=ball(frame,red,0,.74,-.99,.31,.12,.34);
  const exhaust=shape(frame,new THREE.CylinderGeometry(.075,.09,.72,10),metal,.27,.58,-.74,1,1,1);
  exhaust.rotation.x=Math.PI/2;
  return {root,animate(dt,speed,steer,braking,time){
    frontSteer.rotation.y=steer*.36;
    wheels.forEach(wheel=>{wheel.rotation.x+=speed*dt/.41;});
    frame.rotation.z=THREE.MathUtils.lerp(frame.rotation.z,-steer*Math.min(Math.abs(speed)/12,1)*.16,Math.min(1,dt*6));
    frame.position.y=Math.sin(time*18)*Math.abs(speed)*.0018;
    rearLamp.material=braking?new THREE.MeshStandardMaterial({color:0xff5144,emissive:0xd02b16,emissiveIntensity:1.1}):material(0xc34a37);
    light.material=lampGlow;
    lampShell.visible=true;
  }};
}
