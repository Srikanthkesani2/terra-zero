import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import foxUrl from '../assets/fox.glb?url';
import { residents } from '../systems/CommunitySystem.js';
import { hour } from '../systems/RippleEngine.js';
import { locations } from '../systems/MissionSystem.js';
import { findRoute } from '../systems/NavigationSystem.js';
import { groundHeight, slide } from '../systems/CollisionSystem.js';
import { makeResident } from './CharacterRig.js';
import { makeAnimal } from './Valley.js';

let fox;
export async function loadWildlife(){
  fox=await new GLTFLoader().loadAsync(foxUrl);
}
const animals=[
  {id:'dog',at:[-25,40],color:0xad7548,scale:.9},
  {id:'cat',at:[-20,20],color:0xcba77f,scale:.51},
  {id:'cow',at:[23,44],color:0x976b59,scale:1.42},
  {id:'goat',at:[26,42],color:0xc3b495,scale:.89},
  {id:'chicken',at:[21,43],color:0xdfc3a1,scale:.66},
  {id:'horse',at:[-70,48],color:0x886251,scale:1.63},
  {id:'cow',at:[-75,49],color:0x8b7468,scale:1.37},
  {id:'fox',at:[87,76],color:0xae6950,scale:.9},
];
const sectors=[
  {start:[-14,20],end:[-25,42],jobs:['Neighbour','Gardener','Jogger','Student']},
  {start:[11,-13],end:[18,-7],jobs:['Shopkeeper','Customer','Courier','Mechanic']},
  {start:[8,-38],end:[21,-46],jobs:['Mechanic','Shopkeeper','Customer','Courier']},
  {start:[14,32],end:[24,43],jobs:['Farmer','Farm hand','Farmer','Animal keeper']},
  {start:[-84,17],end:[-78,40],jobs:['Farmer','Shopkeeper','Gardener','Student']},
  {start:[54,-55],end:[57,-67],jobs:['Ranger','Jogger','Courier','Groundskeeper']},
  {start:[-33,42],end:[-28,43],jobs:['Jogger','Groundskeeper','Neighbour','Student']},
];
const givenNames=['Ada','Ren','June','Noor','Lee','Mina','Jules','Tari','Kit','Nia','Hale','Ivy','Alma','Ellis','Devi','Emil','Ari','Anya','Cam','Zuri','Fran','Tao','Lo','Sana','Ollie','Lin','Marl','Suri','Aven','Milo','Rory','Wren','Sam','Lena','Peri','Paz','Pia','Quin','Kori','Rafi','Toni','Moe'];
const streets=sectors.flatMap((sector,zone)=>Array.from({length:6},(_,i)=>{
  const spread=(i-2.5)*1.29;
  return {
    id:`district-${zone}-${i}`,name:givenNames[zone*6+i],role:sector.jobs[i%4],
    home:[sector.start[0]+spread,sector.start[1]+(i%2)*1.55],
    work:[sector.end[0]+spread,sector.end[1]-(i%2)*1.6]
  };
}));
const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const tints=[[1,1,1],[1.8,.91,.64],[.81,.84,1.9],[2.8,.89,.93],[.62,.97,1.35]];
const skins=[[1,1,1],[.81,.76,.67],[1.2,1.13,1.1]];
const roles={Farmer:'Tending the farm','Farm hand':'Working the soil',Shopkeeper:'Serving customers',
  Mechanic:'At the workshop',Jogger:'Walking the common',Ranger:'Checking the trails',Groundskeeper:'Maintaining the common',
  'Animal keeper':'Feeding livestock',Customer:'Shopping',Courier:'Making deliveries',Gardener:'Tending flower beds',
  Student:'Walking to the common',Neighbour:'Visiting a neighbour'};
function animalModel(scene,info) {
  if(info.id!=='fox')return makeAnimal(scene,info.color,info.scale,info.id);
  const root=clone(fox.scene);
  root.scale.setScalar(.011);
  scene.add(root);
  const mixer=new THREE.AnimationMixer(root);
  const action=fox.animations.map(clip=>mixer.clipAction(clip));
  let current=-1;
  return {root,animate(time,moving,dt){
    const next=moving?1:0;
    if(next!==current){action[current]?.stop();action[next].reset().play();current=next;}
    mixer.update(dt);
  }};
}
export function makePopulation(scene,blocks) {
  const people=[...residents,...streets].map((info,i)=>({...info,i,model:null,at:[...info.home],activity:'At home',route:null,replanAt:0}));
  const wildlife=animals.map(info=>({...info,model:animalModel(scene,info),position:[...info.at]}));
  let last=0;
  function approach(person,base,state,dt,time) {
    if(gap(person.at,base)<.36)return 0;
    if(person.goal!==base){
      person.goal=base;
      person.route=null;
      person.replanAt=0;
    }
    const walk=person.role==='Jogger'?2.55:1.68;
    const distance=gap(person.at,base);
    if(time>=person.replanAt&&distance>2.2){
      const step=person.route?.[0];
      if(!step||gap(person.at,step)>4){
        let direct=true;
        for(let t=.15;t<=1;t+=Math.min(.2,1/distance)){
          if(blocks(person.at[0]+(base[0]-person.at[0])*t,person.at[1]+(base[1]-person.at[1])*t,.34,state.world)){
            direct=false;
            break;
          }
        }
        person.route=direct?[base]:findRoute(person.at,base,{blocks,world:state.world})?.slice(1)||[];
        person.replanAt=time+4+person.i%5*.7;
      }
    }
    while(person.route?.length&&gap(person.at,person.route[0])<.52)person.route.shift();
    const target=person.route?.[0]||base;
    const length=gap(person.at,target)||1;
    const dx=(target[0]-person.at[0])*Math.min(walk*dt/length,1);
    const dz=(target[1]-person.at[1])*Math.min(walk*dt/length,1);
    const pos=slide((x,z)=>!blocks(x,z,.32,state.world),...person.at,dx,dz);
    const moved=gap(person.at,pos);
    if(moved>.015)person.facing=Math.atan2(pos[0]-person.at[0],pos[1]-person.at[1]);
    person.at=pos;
    return moved/dt;
  }
  function update(state,focus,time,weather) {
    const dt=Math.min(.35,time-last);
    if(dt<.135)return;
    last=time;
    const hours=hour(state.world);
    const nearby=people.filter(person=>gap(person.at,focus)<34)
      .sort((a,b)=>gap(a.at,focus)-gap(b.at,focus)).slice(0,state.settings.graphics==='low'?5:11);
    const kept=new Set(nearby);
    let newRoute=true;
    for(const person of people){
      const active=hours>=7+person.i%7*.20&&hours<19+(person.i%5)*.26&&weather.rain<1.3;
      const base=active?person.work:person.home;
      person.sleeping=(hours>=21||hours<6)&&gap(person.at,person.home)<.65;
      person.activity=active?(roles[person.role]||'Out in the neighbourhood'):weather.rain>1.2?'Sheltering':'At home';
      if(!kept.has(person)){
        if(person.model)person.model.root.visible=false;
        if(gap(focus,person.at)>39&&gap(focus,base)>37)person.at=[...base];
        continue;
      }
      if(!person.model){
        person.model=makeResident(scene,{scale:.86+(person.i%6)*.024,distant:true,tint:tints[person.i%tints.length],skin:skins[person.i%3]});
      }
      const {root}=person.model;
      root.visible=!person.sleeping;
      const seated=active&&gap(person.at,base)<.45&&person.i%9===0&&person.id!=='mira';
      if(newRoute&&person.replanAt<=time)newRoute=false;
      else if(person.replanAt<=time)person.replanAt=time+.29;
      const speed=approach(person,base,state,dt,time);
      root.position.set(person.at[0],groundHeight(...person.at,state.world),person.at[1]);
      root.rotation.y=person.facing??person.i*1.17;
      person.model.animate({dt,speed,time:time+person.i,look:Math.sin(time*.5+person.i)*.19,
        crouch:seated,action:active&&person.role.includes('Farm')&&speed<.6?{type:'hoe',progress:((time+person.i)*.43)%1}:null});
    }
    for(let i=0;i<wildlife.length;i++){
      const animal=wildlife[i];
      const isDog=animal.id==='dog',pet=state.community.pet;
      let base=animal.at;
      if(isDog&&pet)base=pet.mode==='follow'?[focus[0]-1.9,focus[1]+1.1]:pet.mode==='home'?locations.home:pet.wait||animal.position;
      animal.model.root.visible=gap(base,focus)<42;
      if(!animal.model.root.visible){animal.position=[...base];continue;}
      const rest=hours>20||hours<6.4||Math.sin(time*.17+i)<-.56;
      const radius=isDog&&pet?.mode==='wait'||rest?0:1.55;
      const target=[base[0]+Math.sin(time*.43+i)*radius,base[1]+Math.cos(time*.48+i)*radius];
      const length=gap(animal.position,target);
      const mix=Math.min(1,dt*(isDog?3.6:1.2)/(length||1));
      const next=animal.position.map((n,j)=>n+(target[j]-n)*mix);
      if(!blocks(...next,.22,state.world))animal.position=next;
      else if(isDog&&pet?.mode==='follow'&&length>6&&!blocks(...target,.22,state.world))animal.position=target;
      const {root}=animal.model;
      root.position.set(animal.position[0],groundHeight(...animal.position,state.world),animal.position[1]);
      if(length>.21)root.rotation.y=Math.atan2(target[0]-next[0],target[1]-next[1]);
      animal.model.animate(time+i,length>.2,dt,rest);
    }
  }
  return {people,wildlife,update};
}
