import { residents } from '../systems/CommunitySystem.js';
import { hour } from '../systems/RippleEngine.js';
import { locations } from '../systems/MissionSystem.js';
import { makeAnimal, makePlayer } from './Valley.js';

const animals=[
  {id:'dog',at:[-25,40],color:0xad7548,scale:.9},
  {id:'cat',at:[-20,20],color:0xcba77f,scale:.51},
  {id:'cow',at:[23,44],color:0x976b59,scale:1.42},
  {id:'goat',at:[26,42],color:0xc3b495,scale:.89},
  {id:'chicken',at:[21,43],color:0xdfc3a1,scale:.66},
];
const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function makePopulation(scene,blocks) {
  const people=residents.map(info=>({...info,model:makePlayer(scene,info.color),at:[...info.home],activity:'At home'}));
  const wildlife=animals.map(info=>({...info,model:makeAnimal(scene,info.color,info.scale,info.id),position:[...info.at]}));
  let last=0;
  function update(state,focus,time,weather) {
    const dt=Math.min(.3,time-last);
    if(dt<.12)return;
    last=time;
    const hours=hour(state.world);
    people.forEach((person,i)=>{
      const active=hours>=7+i*.18&&hours<20+(i%3)*.3&&weather.rain<1.3;
      const base=active?person.work:person.home;
      person.activity=active?({Farmer:'Tending the farm',Shopkeeper:'Serving customers',Mechanic:'At the workshop',
        Jogger:'Walking the common',Ranger:'Checking the trails',Groundskeeper:'Maintaining the common'})[person.role]||'Out in the neighbourhood'
        :weather.rain>1.2?'Sheltering':'At home';
      const phase=time*.24+i;
      const x=base[0]+(active?Math.sin(phase)*1.3:0);
      const z=base[1]+(active?Math.cos(phase)*1.15:0);
      const target=blocks(x,z,.35,state.world)?base:[x,z];
      const visible=gap(person.at,focus)<45||gap(target,focus)<45;
      person.model.root.visible=visible;
      if(!visible){person.at=[...target];return;}
      const length=gap(person.at,target);
      const step=Math.min(1,dt*2.4/(length||1));
      const nx=person.at[0]+(target[0]-person.at[0])*step;
      const nz=person.at[1]+(target[1]-person.at[1])*step;
      if(!blocks(nx,nz,.33,state.world))person.at=[nx,nz];
      else if(!blocks(nx,person.at[1],.33,state.world))person.at[0]=nx;
      else if(!blocks(person.at[0],nz,.33,state.world))person.at[1]=nz;
      const {root}=person.model;
      root.position.set(person.at[0],0,person.at[1]);
      if(length>.2)root.rotation.y=Math.atan2(target[0]-person.at[0],target[1]-person.at[1]);
      person.model.animate(time+i,length>.23,false,false,active&&i===1);
    });
    wildlife.forEach((animal,i)=>{
      const isDog=animal.id==='dog',pet=state.community.pet;
      let base=animal.at;
      if(isDog&&pet)base=pet.mode==='follow'?[focus[0]-1.9,focus[1]+1.1]:pet.mode==='home'?locations.home:pet.wait||animal.position;
      animal.model.root.visible=gap(base,focus)<47;
      if(!animal.model.root.visible){animal.position=[...base];return;}
      const radius=isDog&&pet?.mode==='wait'?0:1.4;
      const target=[base[0]+Math.sin(time*.43+i)*radius,base[1]+Math.cos(time*.48+i)*radius];
      const length=gap(animal.position,target);
      const mix=Math.min(1,dt*3.2/(length||1));
      const next=animal.position.map((n,j)=>n+(target[j]-n)*mix);
      if(!blocks(...next,.25,state.world))animal.position=next;
      else if(isDog&&pet?.mode==='follow'&&length>6&&!blocks(...target,.25,state.world))animal.position=target;
      const {root}=animal.model;
      root.position.set(animal.position[0],0,animal.position[1]);
      if(length>.25)root.rotation.y=Math.atan2(target[0]-next[0],target[1]-next[1]);
      animal.model.animate(time+i,length>.2);
    });
  }
  return {people,wildlife,update};
}
