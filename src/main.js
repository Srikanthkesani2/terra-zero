import * as THREE from 'three';
import './style.css';
import { buildValley, makePlayer, makeTruck } from './world/Valley.js';
import { climate, day, ending, forecast, hour, simulate, sunlight } from './systems/RippleEngine.js';
import { interact, litter, locations, missions, objective } from './systems/MissionSystem.js';
import { loadGame, newGame, saveGame } from './systems/SaveSystem.js';
import { createAudio } from './systems/AudioSystem.js';

const id = name => document.getElementById(name);
const overlay = id('overlay');
const panel = id('panel');
const hud = id('hud');
const scene = new THREE.Scene();
const sky = new THREE.Color(0xb9cbc0);
scene.background = sky;
scene.fog = new THREE.FogExp2(sky, .012);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, .1, 235);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (error) {
  panel.textContent = 'Terra Zero needs WebGL 2. Enable hardware acceleration or try a browser with WebGL support.';
  throw error;
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
id('game').append(renderer.domElement);
const ambient = new THREE.HemisphereLight(0xe5eab8, 0x667656, 2.1);
const sun = new THREE.DirectionalLight(0xffdb99, 2.5);
sun.castShadow = true;
Object.assign(sun.shadow.camera, {left:-34,right:34,top:34,bottom:-34,far:135});
sun.shadow.mapSize.set(1024,1024);
sun.shadow.normalBias = .11;
scene.add(ambient, sun, sun.target);
const valley = buildValley(scene);
const player = makePlayer(scene);
const truck = makeTruck(scene);
const audio = createAudio();
const keys = new Set();
const scout = new THREE.Vector3();
const desired = new THREE.Vector3();
const target = new THREE.Vector3();
const ray = new THREE.Vector3();
const dawn = new THREE.Color(0xe8b38d);
const clear = new THREE.Color(0xb3d5db);
const night = new THREE.Color(0x37495d);
const cloud = new THREE.Color(0x9eaaa9);
const particles = new Float32Array(260*6);
const rainGeometry = new THREE.BufferGeometry();
rainGeometry.setAttribute('position',new THREE.BufferAttribute(particles,3));
const rain = new THREE.LineSegments(rainGeometry,new THREE.LineBasicMaterial({color:0xc7deea,transparent:true,opacity:.46}));
rain.frustumCulled = false;
scene.add(rain);
const dustPositions = new Float32Array(33*3);
const dustLife = new Float32Array(33);
const dustGeometry = new THREE.BufferGeometry();
dustGeometry.setAttribute('position',new THREE.BufferAttribute(dustPositions,3));
const dust = new THREE.Points(dustGeometry,new THREE.PointsMaterial({color:0xcead70,size:.16,transparent:true,opacity:.32,depthWrite:false}));
dust.frustumCulled=false;
scene.add(dust);
let dustIndex=0, dustDelay=0;
const birds = new THREE.Group();
for (let i=0;i<5;i++) {
  const wings = new THREE.Group();
  for(const sign of [-1,1]){
    const wing = new THREE.Mesh(new THREE.PlaneGeometry(.65,.2),new THREE.MeshBasicMaterial({color:0x374049,side:THREE.DoubleSide}));
    wing.position.x=sign*.31;
    wings.add(wing);
  }
  birds.add(wings);
}
scene.add(birds);

let state = newGame();
let saved = loadGame();
if(saved) state.settings = { ...saved.settings };
let view = 'title';
let started = false;
let speed = 0, yaw = 0, tilt = .49, zoom = 7.4, cameraMode = 0;
let visualTime = 0, introTime = 0, toastTimer = 0, worked = 0, jump = 0, lift = 0;
let tick = 0, autosave = 0, hudTimer = 0, forecastDays = 7, projection = null;
let choiceOptions = [];
let cameraSnap = true;
let pointer = null;
const vec = obj => [obj.position.x,obj.position.z];
const gap = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const place = (obj,[x,z]) => obj.position.set(x,0,z);
const finish = () => !missions[state.mission];
const active = () => state.driving ? truck.root : player.root;

function quality() {
  const high = state.settings.graphics === 'high';
  renderer.setPixelRatio(high ? Math.min(devicePixelRatio,1.5) : .75);
  renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled=high;
}
function restore(next) {
  state = next;
  place(player.root,state.player);
  place(truck.root,state.truck);
  truck.root.rotation.y = state.heading;
  speed = 0;
  lift = jump = 0;
  yaw = state.cameraYaw || 0;
  cameraSnap = true;
}
function persist() {
  if (!started) return false;
  state.player = vec(player.root);
  state.truck = vec(truck.root);
  state.heading = truck.root.rotation.y;
  state.cameraYaw = yaw;
  const success = saveGame(state);
  if(success) saved = loadGame();
  return success;
}
function notify(message, kind = 'action') {
  id('toast').textContent = message;
  id('toast').hidden = false;
  toastTimer = 3.1;
  audio.cue(kind,state.settings.effects);
}
const button = (action,label,style='')=>`<button type="button" data-action="${action}" class="${style}">${label}</button>`;
const metrics = values=>`<div class="metric-grid">${values.map(([name,value])=>`<div>${name}<strong>${value}</strong></div>`).join('')}</div>`;
const escapeHtml = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const backButton = () => button(started?'pause':'title','Back');
function show(next) {
  const wasView = view;
  view = next;
  keys.clear();
  overlay.hidden = !next;
  overlay.dataset.view = next;
  hud.hidden = !started || next === 'intro' || next === 'title';
  if (!next) {
    if (wasView === 'intro') cameraSnap = true;
    panel.innerHTML = '';
    projection = null;
    return;
  }
  if(next!=='future') projection = null;
  const w = state.world;
  switch (next) {
    case 'title':
      panel.innerHTML = `<p class="eyebrow">ELDER CREEK</p><h1>TERRA<br>ZERO</h1><div class="subtitle">It Begins With You</div><div class="stack title-actions">${button('new','Start New Game','primary')}${saved?button('continue','Continue Game'):''}${button('settings','Settings')}${button('help','How to Play')}${button('credits','Credits')}</div>`;
      break;
    case 'intro':
      panel.innerHTML = `<p class="eyebrow">Day 1 · Elder Creek</p><h2>It begins with you.</h2><p>Every great change begins somewhere. Not with a revolution. Not with a miracle. But with one person willing to take the first step. This is your beginning.</p>${button('resume','Skip introduction','primary')}`;
      break;
    case 'pause':
      panel.innerHTML = `<h2>Paused</h2><div class="stack">${button('resume','Resume','primary')}${button('save','Save progress')}${button('settings','Settings')}${button('help','How to Play')}${button('reset','Restart campaign')}${button('return','Save and return to menu')}</div>`;
      break;
    case 'settings':
      panel.innerHTML = `<h2>Settings</h2><label>Graphics <select id="graphics"><option value="high">High</option><option value="low">Low</option></select></label>${['music','effects','ambience'].map(key=>`<label>${key[0].toUpperCase()+key.slice(1)}<input type="range" min="0" max="1" step=".05" data-volume="${key}" value="${state.settings[key]}"></label>`).join('')}<div class="panel-actions">${backButton()}</div>`;
      id('graphics').value = state.settings.graphics;
      break;
    case 'help':
      panel.innerHTML = `<h2>How to play</h2><p>Follow the gold marker. Pick up litter with <kbd>E</kbd> and carry it to recycling. Load construction supplies by standing beside the pickup and pressing <kbd>E</kbd>. At each site, unload beside the truck and carry the bundle to the marker.</p><p><kbd>WASD</kbd> Move or drive · <kbd>Shift</kbd> Sprint · <kbd>Space</kbd> Jump or brake · <kbd>V</kbd> Enter or exit · <kbd>F</kbd> Work at sites · <kbd>C</kbd> Camera · <kbd>R</kbd> Recover truck</p><p>Drag to orbit and scroll to zoom. Use the journal to check your next step and the minimap to find the marker.</p><div class="panel-actions">${backButton()}</div>`;
      break;
    case 'credits':
      panel.innerHTML = `<h2>Credits</h2><p>Terra Zero uses original procedural geometry, signs, effects and sound. Three.js and Vite are MIT-licensed.</p>${backButton()}`;
      break;
    case 'confirm':
      panel.innerHTML = `<h2>Start over?</h2><p>This replaces the saved campaign in this browser.</p><div class="panel-actions">${button('begin','Start New Game','primary')}${backButton()}</div>`;
      break;
    case 'journal':
      panel.innerHTML = `<h2>Mission journal</h2><ol>${missions.map((m,i)=>`<li${i===state.mission?' class="selected"':''}>${m.title} · ${i<state.mission?'Complete':i>state.mission?'Upcoming':`${state.step+1} / ${m.steps.length}`}</li>`).join('')}</ol><p>${objective(state,vec(truck.root))?.label || 'Your community is open for exploration.'}</p>${button('resume','Close')}`;
      break;
    case 'map':
      panel.innerHTML = `<h2>World map</h2><canvas id="world-map" width="360" height="360" aria-label="World map of Elder Creek"></canvas><p>Gold marks the active objective. The white arrow shows your heading.</p>${button('resume','Close')}`;
      drawMap(id('world-map'),true);
      break;
    case 'inventory':
      panel.innerHTML = `<h2>Inventory</h2>${metrics([['Credits',Math.floor(state.money)],['Level',1+Math.floor(state.xp/65)],['Fuel',Math.floor(state.fuel)+'%']])}<p>Carrying · ${escapeHtml(state.carry || (state.scrap?'scrap':'empty'))}<br>Truck bed · ${escapeHtml(state.cargo||'empty')}<br>Tools · community repair kit</p>${button('resume','Close')}`;
      break;
    case 'ripple':
      panel.innerHTML = `<h2>Ripple Map</h2>${metrics([['Environment',Math.round(w.health)+'%'],['Water',Math.round(w.water)+'%'],['Soil fertility',Math.round(w.soil)+'%'],['Pollution',Math.round(w.pollution)+'%'],['Energy',Math.round(w.energy)+' / '+w.demand],['Prosperity',Math.round(w.prosperity)+'%']])}<p>Recycling lowers pollution. Water and soil fertility determine crop growth. Deliveries stock the market, where roads and a reliable grid improve sales.</p><p class="conditions">Next weather · ${climate(w,38-w.time%38).name}${w.water<25?' · Low soil moisture':''}${w.demand>w.energy?' · Power deficit':''}</p>${button('resume','Close')}`;
      break;
    case 'future': {
      const projected = forecast(state,forecastDays,projection?.policy ?? w.conservation);
      projection = forecastDays ? { world: projected.world, policy: projected.world.conservation } : null;
      const future = projected.world;
      const generated = future.generated-w.generated;
      const demand = future.consumed-w.consumed;
      panel.innerHTML = `<h2>Future Lens</h2><div class="panel-actions">${[0,7,30].map(n=>button('forecast-'+n,n===0?'Current world':n+' days',forecastDays===n?'selected':'')).join('')}</div>${metrics([['Environment',Math.round(future.health)+'%'],['Prosperity',Math.round(future.prosperity)+'%'],['Crop readiness',Math.round(future.crop)+'%'],['Energy coverage',demand?Math.min(100,Math.round(generated/demand*100))+'%':w.demand?Math.min(100,Math.round(w.energy/w.demand*100))+'%':'—']])}<p>Projects growth and market operations from completed work. Drag the scene outside this panel to look around the valley.</p><div class="panel-actions">${w.park&&forecastDays?button('compare','Compare '+(future.conservation?'commercial plaza':'nature reserve')):''}${button('resume','Close')}</div>`;
      break;
    }
    case 'choice':
      panel.innerHTML = `<h2>${objective(state,vec(truck.root)).label}</h2><p>${state.mission===6?'Solar delivers its best output in daylight. Wind provides steadier output during windy weather.':'The reserve restores habitats. A plaza grows commerce and adds pollution and power demand.'}</p><div class="panel-actions">${choiceOptions.map(choice=>button('choose-'+choice,choice[0].toUpperCase()+choice.slice(1),'primary')).join('')}${button('resume','Back')}</div>`;
      break;
    case 'ending':
      panel.innerHTML = `<p class="eyebrow">ELDER CREEK · CAMPAIGN COMPLETE</p><h2>${ending(state)}</h2><p>You started with 20 credits and a patch of litter. Cleaner soil, restored water and the first market delivery made the future district possible.</p>${metrics([['Litter recycled',w.cleanups],['Produce delivered',w.delivered],['Projects built',state.mission],['Credits',Math.floor(state.money)]])}<div class="panel-actions">${button('resume','Keep exploring','primary')}${button('future','Open Future Lens')}</div>`;
      break;
  }
  panel.querySelector('button:not([disabled])')?.focus({preventScroll:true});
}

function start(continuing) {
  if (continuing && !saved) return;
  restore({...(continuing?saved:newGame()),settings:{...state.settings}});
  started = true;
  introTime = 0;
  quality();
  persist();
  show(continuing ? null : 'intro');
}
function current() {
  const obj = objective(state,vec(truck.root));
  if(obj && state.mission===0 && !state.carry) {
    const pos=vec(player.root);
    const remaining=litter.map((point,index)=>({point,index})).filter(({index})=>!state.recycled.includes(index));
    remaining.sort((a,b)=>gap(a.point,pos)-gap(b.point,pos));
    if(remaining[0]) Object.assign(obj,{position:remaining[0].point,litterIndex:remaining[0].index,key:'e'});
  }
  return obj;
}
function proximity(obj) {
  const p = vec(player.root);
  const t = vec(truck.root);
  const byTruck = gap(p,t)<3.4;
  const truckNear = byTruck && (obj.type !== 'unload' || gap(t,obj.position)<8);
  return {near: !state.driving && (obj.type==='unload'?truckNear:gap(p,obj.position)<2.75),truckNear};
}
function perform(key, choice) {
  const obj = current();
  if (obj) {
    const context = proximity(obj);
    if(context.near && obj.key === key) {
      if(obj.type==='choice'&&!choice) {
        choiceOptions=obj.choices;
        show('choice');
        return;
      }
      const before = state.mission;
      const oldStep = state.step;
      const message = interact(state,key,{...context,choice,litterIndex:obj.litterIndex});
      if (message) {
        notify(message,before!==state.mission?'complete':'action');
        if(key==='f' && (state.step!==oldStep || state.mission!==before)) worked=.5;
        persist();
        if(finish())show('ending');
      }
      return;
    }
  }
  if (state.driving || key!=='e') return;
  const p=vec(player.root);
  const t=vec(truck.root);
  const farm=gap(p,locations.farm)<2.75;
  const market=gap(p,locations.market)<2.75;
  const besideTruck=gap(p,t)<3.4;
  if(finish() && farm && !state.carry && !state.cargo && !state.scrap){
    if(state.world.crop<70){notify('Crops are growing · '+Math.floor(state.world.crop)+' / 70');return;}
    state.world.crop=0;
    state.carry='produce';
    notify('Produce harvested · load it into the pickup');
    persist();
    return;
  }
  if(finish()&&state.carry==='produce'&&(market||besideTruck)){
    if(market){
      state.world.supply+=32;
      state.world.delivered+=32;
      state.money+=12;
      notify('Market supplied · +12 credits','complete');
    }else{
      state.cargo='produce';
      notify('Produce loaded · deliver it to the market');
    }
    state.carry=null;
    persist();
    return;
  }
  if(finish()&&state.cargo==='produce'&&besideTruck&&gap(t,locations.market)<8){
    state.cargo=null;
    state.carry='produce';
    notify('Carry the produce to the market stall');
    persist();
    return;
  }
  if(gap(p,locations.recycle)<2.75 && state.scrap) {
    state.scrap=false;
    state.money+=6;
    notify('Salvaged scrap · +6 credits');
    persist();
  } else if(gap(p,locations.depot)<2.75 && !state.carry) {
    if(state.fuel<75 && gap(vec(truck.root),locations.depot)<8 && state.money>=5){
      state.fuel=100;
      state.money-=5;
      notify('Pickup refueled · −5 credits');
    } else if(state.mission>4 && !state.upgraded && state.money>=30 && gap(vec(truck.root),locations.depot)<8){
      state.upgraded=true;
      state.money-=30;
      notify('Off-road tires and efficient drivetrain fitted · −30 credits');
    } else if(!state.scrap) {
      state.scrap=true;
      notify('Carry scrap to recycling for 6 credits');
    }
    persist();
  }
}
function enter() {
  const vehicle=truck.root;
  const p=player.root;
  if(state.driving){
    if(Math.abs(speed)>1.2){notify('Brake before exiting');return;}
    const angle=vehicle.rotation.y;
    const exits=[angle+Math.PI/2,angle-Math.PI/2,angle+Math.PI];
    const t=vec(vehicle);
    const next=exits.map(a=>[t[0]+Math.sin(a)*2.35,t[1]+Math.cos(a)*2.35]).find(([x,z])=>!valley.collision(x,z,.34,state.world));
    if(!next){notify('Move the pickup away from the obstacle');return;}
    state.driving=false;
    place(p,next);
    p.rotation.y=angle;
    speed=0;
    cameraMode=0;
  }else if(gap(vec(p),vec(vehicle))<3.4){
    if(state.carry||state.scrap){notify('Put down your cargo before driving');return;}
    state.driving=true;
    lift=jump=0;
    yaw=vehicle.rotation.y+Math.PI;
  }else{notify('Walk closer to the pickup');return;}
  audio.cue('vehicle',state.settings.effects);
  persist();
}
function recover() {
  if (state.cargo) {
    const obj=current();
    if (obj?.type!=='unload') return;
  }
  place(truck.root,locations.truck);
  truck.root.rotation.y=Math.PI;
  speed=0;
  if(state.fuel<15)state.fuel=15;
  if(state.driving)yaw=0;
  persist();
  notify('Pickup recovered to the home driveway');
}

overlay.addEventListener('pointerdown',event=>{
  if(view==='future'&&event.target===overlay)pointer={x:event.clientX,y:event.clientY};
});
document.addEventListener('click',event=>{
  const control=event.target.closest('button');
  if(!control)return;
  audio.resume();
  const action=control.dataset.action;
  if(control.dataset.panel){
    if(started)show(control.dataset.panel);
    return;
  }
  if(action==='new'||action==='reset'){saved?show('confirm'):start(false);return;}
  if(action==='begin'){start(false);return;}
  if(action==='continue'){start(true);return;}
  if(action==='resume'){show(null);return;}
  if(action==='return'){persist();started=false;show('title');return;}
  if(action==='save'){
    control.textContent=persist()?'Progress saved':'Storage unavailable';
    return;
  }
  if(action.startsWith('forecast-')){
    forecastDays=Number(action.slice(9));
    show('future');
    return;
  }
  if(action==='compare'){
    projection.policy=!projection.policy;
    show('future');
    return;
  }
  if(action.startsWith('choose-')){
    show(null);
    perform('e',action.slice(7));
    return;
  }
  show(action);
});
document.addEventListener('input',event=>{
  const key=event.target.dataset.volume;
  if(key)state.settings[key]=Number(event.target.value);
  if(event.target.id==='graphics'){
    state.settings.graphics=event.target.value;
    quality();
  }
  if(started)persist();
});
const shortcuts={j:'journal',m:'map',q:'ripple',t:'future',i:'inventory'};
const movementKeys = ['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift',' '];
addEventListener('keydown',event=>{
  const key=event.key.toLowerCase();
  if(key==='escape'){
    if(event.repeat)return;
    if(view==='intro')show(null);
    else if(started)show(view?null:'pause');
    else if(view!=='title')show('title');
    return;
  }
  if(view||!started)return;
  if(movementKeys.includes(key))event.preventDefault();
  keys.add(key);
  if(event.repeat)return;
  if(shortcuts[key])show(shortcuts[key]);
  else if(key==='e'||key==='f')perform(key);
  else if(key==='v')enter();
  else if(key==='r')recover();
  else if(key==='c')cameraMode=(cameraMode+1)%(state.driving?3:2);
  else if(key===' '&&!state.driving&&lift<=0)jump=5.1;
});
addEventListener('keyup',event=>keys.delete(event.key.toLowerCase()));
addEventListener('blur',()=>{keys.clear();pointer=null;});
addEventListener('pagehide',persist);
addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  quality();
});
renderer.domElement.addEventListener('pointerdown',event=>{
  if(view||event.button!==0)return;
  pointer={x:event.clientX,y:event.clientY};
  renderer.domElement.setPointerCapture(event.pointerId);
});
addEventListener('pointermove',event=>{
  if(!pointer)return;
  yaw-=(event.clientX-pointer.x)*.006;
  tilt=THREE.MathUtils.clamp(tilt+(event.clientY-pointer.y)*.004,.19,1.15);
  pointer={x:event.clientX,y:event.clientY};
});
addEventListener('pointerup',()=>{pointer=null;});
addEventListener('pointercancel',()=>{pointer=null;});
renderer.domElement.addEventListener('wheel',event=>{
  if(view)return;
  event.preventDefault();
  zoom=THREE.MathUtils.clamp(zoom+Math.sign(event.deltaY)*.8,4,14);
},{passive:false});

function move(dt,conditions) {
  const down=(a,b)=>keys.has(a)||keys.has(b);
  const forward=Number(down('w','arrowup'))-Number(down('s','arrowdown'));
  const steer=Number(down('a','arrowleft'))-Number(down('d','arrowright'));
  const running=keys.has('shift');
  const brake=keys.has(' ');
  const entity=active();
  const p=entity.position;
  const startX=p.x,startZ=p.z;
  if(state.driving){
    const paved=Math.abs(p.x)<4||Math.abs(p.z)<3.5||Math.abs(p.x+8)<3;
    const traction=conditions.traction*(paved?1:state.upgraded?.91:.76);
    const force=state.fuel>0?forward:0;
    speed+=force*dt*(Math.sign(speed)&&Math.sign(speed)!==force?15:8.5)*traction;
    speed*=Math.exp(-dt*(brake?7:force?.48:2));
    speed=THREE.MathUtils.clamp(speed,-6,19);
    const turn=steer*dt*1.65*traction*Math.min(Math.abs(speed)/2,1)*Math.sign(speed);
    entity.rotation.y+=turn;
    yaw+=turn;
    const x=p.x+Math.sin(entity.rotation.y)*speed*dt;
    const z=p.z+Math.cos(entity.rotation.y)*speed*dt;
    if(!valley.collision(x,z,1.03,state.world)){
      p.x=x;p.z=z;
    }else speed*=.13;
    state.fuel=Math.max(0,state.fuel-Math.abs(speed)*dt*(state.upgraded?.010:state.world.road?.013:.021));
    truck.animate(dt,speed,steer,brake||(forward<0&&speed>0),Boolean(state.cargo),visualTime,sunlight(state.world)<.35);
  }else{
    const side=-steer;
    const scale=(state.carry?4.1:running?8:5.2)*dt/(Math.hypot(forward,side)||1);
    const dx=(Math.cos(yaw)*side-Math.sin(yaw)*forward)*scale;
    const dz=(-Math.sin(yaw)*side-Math.cos(yaw)*forward)*scale;
    const valid=(x,z)=>!valley.collision(x,z,.34,state.world)&&gap([x,z],vec(truck.root))>1.18;
    if(valid(p.x+dx,p.z))p.x+=dx;
    if(valid(p.x,p.z+dz))p.z+=dz;
    if(dx||dz){
      const heading=Math.atan2(dx,dz);
      entity.rotation.y+=Math.atan2(Math.sin(heading-entity.rotation.y),Math.cos(heading-entity.rotation.y))*Math.min(1,dt*15);
    }
    if(jump||lift){
      lift=Math.max(0,lift+jump*dt);
      jump=lift>0?jump-dt*15:0;
    }
    p.y=lift;
    truck.animate(dt,0,0,false,Boolean(state.cargo),visualTime);
  }
  return {moving:Math.hypot(startX-p.x,startZ-p.z)>.001,running};
}

function placeCamera(dt) {
  if(view==='title'||!started){
    const t=visualTime*.09;
    camera.position.set(-35+Math.sin(t)*9,17+Math.cos(t)*2,45+Math.cos(t)*9);
    camera.lookAt(-9,2,11);
    return;
  }
  if(view==='intro'){
    const blend=THREE.MathUtils.smoothstep(introTime,0,10);
    camera.position.set(-30+16*blend,30-23*blend,48-18*blend);
    camera.lookAt(-13,1.2,18);
    return;
  }
  if(view==='ending'){
    const t=visualTime*.17;
    camera.position.set(29+Math.cos(t)*15,21,11+Math.sin(t)*15);
    camera.lookAt(25,1,7);
    return;
  }
  const pos=active().position;
  target.copy(pos).add(new THREE.Vector3(0,1.35,0));
  const range=zoom+(state.driving?cameraMode===1?7:2:cameraMode?3:0);
  desired.set(pos.x+Math.sin(yaw)*Math.cos(tilt)*range,pos.y+1.3+Math.sin(tilt)*range,pos.z+Math.cos(yaw)*Math.cos(tilt)*range);
  if(state.driving&&cameraMode===2){
    const angle=truck.root.rotation.y;
    desired.set(pos.x+Math.sin(angle)*1.5,1.82,pos.z+Math.cos(angle)*1.5);
    target.set(pos.x+Math.sin(angle)*16,1.4,pos.z+Math.cos(angle)*16);
  }else{
    for(let t=.18;t<=1;t+=.14){
      ray.lerpVectors(target,desired,t);
      if(ray.y<4.5&&valley.collision(ray.x,ray.z,.2,{road:true})){
        desired.lerp(target,1-Math.max(.15,t-.15));
        break;
      }
    }
  }
  if(cameraSnap)camera.position.copy(desired);
  else camera.position.lerp(desired,1-Math.exp(-dt*7));
  cameraSnap=false;
  camera.lookAt(target);
}

function atmosphere(world,conditions,dt){
  const sunlightAmount=sunlight(world);
  const twilight=hour(world)>=5&&hour(world)<8||hour(world)>17&&hour(world)<20;
  sky.copy(night).lerp(twilight?dawn:clear,Math.min(1,sunlightAmount*1.9+(twilight?.65:.10)));
  sky.lerp(cloud,(1-conditions.sun)*.66);
  scene.fog.color.copy(sky);
  scene.fog.density=conditions.name==='Fog'?.033:conditions.rain>.5?.019:.008;
  sun.intensity=.45+(twilight?.78:0)+sunlightAmount*conditions.sun*2.5;
  ambient.intensity=1.02+sunlightAmount*1.15+(twilight?.55:0);
  const focus=active().position;
  sun.target.position.set(focus.x,0,focus.z);
  scout.set(-36*Math.cos(hour(world)/24*Math.PI*2),24+sunlightAmount*32,24);
  sun.position.copy(sun.target.position).add(scout);
  rain.visible=conditions.rain>.5 && state.settings.graphics==='high';
  if(rain.visible){
    for(let i=0;i<particles.length;i+=6){
      if(particles[i+1]<=.1 || Math.abs(particles[i]-focus.x)>20 || Math.abs(particles[i+2]-focus.z)>20){
        particles[i]=focus.x+(Math.random()-.5)*32;
        particles[i+1]=3+Math.random()*13;
        particles[i+2]=focus.z+(Math.random()-.5)*32;
      }
      particles[i]+=dt*conditions.wind*3;
      particles[i+1]-=dt*17;
      particles[i+3]=particles[i]+.08;
      particles[i+4]=particles[i+1]+.33;
      particles[i+5]=particles[i+2];
    }
    rainGeometry.attributes.position.needsUpdate=true;
  }
  dustDelay-=dt;
  if(state.driving&&!view&&Math.abs(speed)>4&&conditions.rain<.5&&dustDelay<=0&&Math.abs(truck.root.position.z)>4.5){
    const p=truck.root.position;
    const angle=truck.root.rotation.y;
    const offset=(Math.random()-.5)*1.8;
    const i=dustIndex*3;
    dustPositions[i]=p.x-1.4*Math.sin(angle)+offset*Math.cos(angle);
    dustPositions[i+1]=.2;
    dustPositions[i+2]=p.z-1.4*Math.cos(angle)-offset*Math.sin(angle);
    dustLife[dustIndex]=.85;
    dustIndex=(dustIndex+1)%dustLife.length;
    dustDelay=.045;
  }
  for(let i=0;i<dustLife.length;i++){
    dustLife[i]-=dt;
    dustPositions[i*3+1]=dustLife[i]>0 ? dustPositions[i*3+1]+dt*.55 : -5;
  }
  dustGeometry.attributes.position.needsUpdate=true;
  birds.position.set(-10+Math.sin(visualTime*.17)*25,12+Math.cos(visualTime*.28)*2,12+Math.cos(visualTime*.17)*21);
  birds.rotation.y=-visualTime*.17;
  birds.children.forEach((bird,i)=>{
    bird.position.set(i*.63,Math.sin(visualTime+i)*.24,-Math.abs(i-2)*.8);
    bird.children.forEach((wing,j)=>{wing.rotation.z=Math.sin(visualTime*7+i)*.55*(j?1:-1);});
  });
}
function drawMap(canvas,large=false) {
  const ctx=canvas.getContext('2d'), size=canvas.width;
  const p=vec(active()), focus=large?[0,0]:p;
  const scale=size/(large?124:54);
  const x=world=>size/2+(world-focus[0])*scale;
  const y=world=>size/2+(world-focus[1])*scale;
  const field=(a,b,w,d,color)=>{
    ctx.fillStyle=color;
    ctx.fillRect(x(a-w/2),y(b-d/2),w*scale,d*scale);
  };
  ctx.fillStyle='#384c37';
  ctx.fillRect(0,0,size,size);
  field(35,0,7,128,'#507d80');
  field(0,0,7,112,'#898374');
  field(-12,0,80,6,'#898374');
  field(-8,16,5,34,'#898374');
  field(14,14,4,24,'#898374');
  field(18,-5,4,14,'#898374');
  field(46,0,15,5,'#898374');
  if(state.world.road)field(35,0,8.5,5,'#be9d69');
  for(const [place,[a,b]] of Object.entries(locations)){
    if(place==='truck')continue;
    field(a,b,1.8,1.8,'#a9b38b');
    if(large){
      ctx.fillStyle='#fff1ca';ctx.font='11px system-ui';
      ctx.fillText(place[0].toUpperCase()+place.slice(1),x(a)+4,y(b)-5);
    }
  }
  const obj=current();
  if(obj){
    ctx.fillStyle='#f5c56a';ctx.beginPath();
    ctx.arc(THREE.MathUtils.clamp(x(obj.position[0]),5,size-5),THREE.MathUtils.clamp(y(obj.position[1]),5,size-5),4,0,Math.PI*2);ctx.fill();
  }
  ctx.save();
  ctx.translate(x(p[0]),y(p[1]));
  ctx.rotate(-active().rotation.y);
  ctx.fillStyle='#fffae6';
  ctx.beginPath();ctx.moveTo(0,8);ctx.lineTo(5,-5);ctx.lineTo(0,-2);ctx.lineTo(-5,-5);ctx.fill();
  ctx.restore();
}
function updateHud(conditions) {
  const w=state.world,m=missions[state.mission], obj=current();
  const hours=hour(w), minutes=Math.floor((hours%1)*60);
  id('clock').textContent=`Day ${day(w)} · ${String(Math.floor(hours)).padStart(2,'0')}:${String(minutes).padStart(2,'0')}`;
  id('weather').textContent=conditions.name;
  id('credits').textContent=Math.floor(state.money);
  id('xp').textContent=state.xp;
  id('health').textContent=Math.round(w.health)+'%';
  id('development').textContent=Math.round(state.mission/missions.length*100)+'%';
  id('chapter').textContent=m?`PROJECT ${state.mission+1} OF ${missions.length}`:'CAMPAIGN COMPLETE';
  id('mission').textContent=m?.title||'The valley is yours';
  id('task').textContent=obj?.label||'Explore the community you built';
  const fraction=state.mission===0?state.recycled.length/litter.length:m?state.step/m.steps.length:1;
  id('progress').style.width=fraction*100+'%';
  const meters=obj?Math.round(gap(vec(active()),obj.position)):0;
  id('distance').textContent=obj?`${meters} m ${state.mission===0?'· '+state.recycled.length+'/'+litter.length+' recycled':'· Step '+(state.step+1)+'/'+m.steps.length}`:'';
  id('vehicle').hidden=!state.driving;
  id('speed').textContent=Math.floor(Math.abs(speed)*3.6);
  id('fuel').textContent='Fuel '+Math.floor(state.fuel)+'%';
  id('cargo').textContent=state.cargo||'Empty cargo bed';
  const directions=['N','NE','E','SE','S','SW','W','NW'];
  id('compass').textContent=directions[(Math.round(-yaw/(Math.PI/4))%8+8)%8];
  const prompt=id('prompt');
  let caption='';
  if(!state.driving){
    if(obj && proximity(obj).near)caption=`${(obj.key||'e').toUpperCase()} · ${obj.label}`;
    else if(finish()&&gap(vec(player.root),locations.farm)<2.75&&!state.carry&&!state.cargo)caption='E · Harvest produce';
    else if(finish()&&state.carry==='produce'&&gap(vec(player.root),locations.market)<2.75)caption='E · Supply the market';
    else if(finish()&&state.carry==='produce'&&gap(vec(player.root),vec(truck.root))<3.4)caption='E · Load produce';
    else if(finish()&&state.cargo==='produce'&&gap(vec(player.root),vec(truck.root))<3.4&&gap(vec(truck.root),locations.market)<8)caption='E · Unload produce';
    else if(gap(vec(player.root),vec(truck.root))<3.4)caption='V · Enter pickup';
    else if(gap(vec(player.root),locations.depot)<2.75)caption='E · Depot services';
    else if(state.scrap&&gap(vec(player.root),locations.recycle)<2.75)caption='E · Recycle scrap';
  }else caption='Space · Brake  /  V · Exit';
  prompt.hidden=!caption;
  prompt.textContent=caption;
  drawMap(id('minimap'));
}

let last=performance.now();
function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min((now-last)/1000,.2);
  last=now;
  visualTime+=dt;
  if(view==='intro'){
    introTime+=dt;
    if(introTime>12)show(null);
  }
  const forecastWorld=projection?.world;
  const world=forecastWorld||state.world;
  const conditions=climate(world);
  let motion={moving:false,running:false};
  if(started&&!view){
    const substeps=Math.max(1,Math.ceil(dt/.025));
    for(let i=0;i<substeps;i++){
      const next=move(dt/substeps,conditions);
      motion={moving:motion.moving||next.moving,running:next.running};
    }
    tick+=dt;
    while(tick>=.25){
      simulate(state,.25);
      tick-=.25;
    }
    autosave+=dt;
    if(autosave>5){persist();autosave=0;}
    worked=Math.max(0,worked-dt);
  }
  player.root.visible=!state.driving;
  player.animate(visualTime,motion.moving,motion.running,Boolean(state.carry||state.scrap),worked>0);
  const obj=current();
  valley.marker.visible=Boolean(obj);
  if(obj)valley.marker.position.set(obj.position[0],.17+Math.sin(visualTime*3)*.08,obj.position[1]);
  valley.update(state,world,visualTime,conditions,sunlight(world)<.3);
  atmosphere(world,conditions,dt);
  placeCamera(dt);
  audio.update({speed,driving:state.driving,moving:motion.moving,indoors:Boolean(view),weather:conditions,settings:state.settings});
  hudTimer+=dt;
  if(started&&hudTimer>.10){updateHud(climate(state.world));hudTimer=0;}
  if(!view&&toastTimer>0){
    toastTimer-=dt;
    if(toastTimer<=0)id('toast').hidden=true;
  }
  renderer.render(scene,camera);
}
restore(state);
quality();
show('title');
requestAnimationFrame(frame);
