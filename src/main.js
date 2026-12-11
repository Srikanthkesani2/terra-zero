import * as THREE from 'three';
import './style.css';
import { buildValley, makeTractor, makeTruck } from './world/Valley.js';
import { climate, day, ending, forecast, hour, simulate, sunlight } from './systems/RippleEngine.js';
import { interact, litter, locations, missions, objective } from './systems/MissionSystem.js';
import { loadGame, newGame, saveGame } from './systems/SaveSystem.js';
import { createAudio } from './systems/AudioSystem.js';
import { blocksVehicle, groundHeight, slide } from './systems/CollisionSystem.js';
import { findRoute, navigationInstruction } from './systems/NavigationSystem.js';
import { isNight, season, seasonRemaining } from './systems/SeasonSystem.js';
import { acquire, models, newVehicle } from './systems/VehicleSystem.js';
import { assist, buySeed, crops, discount, farmAction, sellProduce, shopOpen, transaction } from './systems/CommunitySystem.js';
import { createWorldMap, destinations } from './world/WorldMap.js';
import { isDirt, isRoad, LIMIT, points } from './world/Layout.js';
import { loadWildlife, makePopulation } from './world/Population.js';
import { loadResident, makeResident } from './world/CharacterRig.js';
import { loadMotorcycle, makeMotorcycle } from './world/Motorcycle.js';
import { createGameplayClock } from './systems/GameplayClock.js';
import { containsPlot, implementsByOrder, operateImplement, putSeedInHopper } from './systems/FieldSystem.js';
import { makeSkyEffects } from './world/SkyEffects.js';
import { makeWorkEffects } from './world/WorkEffects.js';
import { incidentAction, startIncident, stepIncident } from './systems/IncidentSystem.js';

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
  renderer = new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
} catch (error) {
  panel.textContent = 'Terra Zero needs WebGL 2. Enable hardware acceleration or try a browser with WebGL support.';
  throw error;
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false;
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
overlay.dataset.view='loading';
panel.textContent='Loading Elder Creek…';
try {
  await Promise.all([loadResident(),loadMotorcycle(),loadWildlife()]);
} catch(error) {
  panel.textContent='The local character or vehicle asset could not load. Reload to retry.';
  throw error;
}
const valley = buildValley(scene);
const workFX=makeWorkEffects(scene);
const updateSky=makeSkyEffects(scene);
const player = makeResident(scene,{toolProps:true});
const runner=makeResident(scene,{scale:.96,tint:[1.65,.67,1.44],toolProps:true});
runner.root.visible=false;
const missingParcel=new THREE.Mesh(new THREE.BoxGeometry(.40,.24,.30),new THREE.MeshStandardMaterial({color:0xaa885b,roughness:.9}));
missingParcel.castShadow=true;
missingParcel.visible=false;
scene.add(missingParcel);
const vehicleViews = {
  bike:makeMotorcycle(scene),scooter:makeMotorcycle(scene,0xd49155),truck:makeTruck(scene),
  tractor:makeTractor(scene),cargo:makeTruck(scene,0xa36358),electric:makeTruck(scene,0x7eaeab)
};
let truck = vehicleViews.bike;
const population=makePopulation(scene,valley.collision);
const makeOrb=(size,color)=>{
  const orb=new THREE.Mesh(new THREE.SphereGeometry(size,16,10),new THREE.MeshBasicMaterial({color,fog:false}));
  scene.add(orb);
  return orb;
};
const sunDisk=makeOrb(3.6,0xffe3a4);
const moon=makeOrb(2.2,0xd7e9ff);
const starsData=new Float32Array(114*3);
for(let i=0;i<114;i++){
  const angle=i*2.399, altitude=.19+(i%23)*.047;
  starsData.set([Math.cos(angle)*144*Math.cos(altitude),Math.sin(altitude)*144,Math.sin(angle)*144*Math.cos(altitude)],i*3);
}
const starGeometry=new THREE.BufferGeometry();
starGeometry.setAttribute('position',new THREE.BufferAttribute(starsData,3));
const stars=new THREE.Points(starGeometry,new THREE.PointsMaterial({color:0xd5e5ff,size:.74,transparent:true,opacity:.85,fog:false}));
scene.add(stars);
const audio = createAudio();
const keys = new Set();
const scout = new THREE.Vector3();
const desired = new THREE.Vector3();
const target = new THREE.Vector3();
const ray = new THREE.Vector3();
const dawn = new THREE.Color(0xe8b38d);
const clear = new THREE.Color(0xb3d5db);
const night = new THREE.Color(0x23334d);
const cloud = new THREE.Color(0x9eaaa9);
const particles = new Float32Array(260*6);
const rainGeometry = new THREE.BufferGeometry();
rainGeometry.setAttribute('position',new THREE.BufferAttribute(particles,3));
const rain = new THREE.LineSegments(rainGeometry,new THREE.LineBasicMaterial({color:0xc7deea,transparent:true,opacity:.46}));
rain.frustumCulled = false;
scene.add(rain);
const snowFlakes=new THREE.Points(rainGeometry,new THREE.PointsMaterial({color:0xf1f8ff,size:.088,transparent:true,opacity:.82,depthWrite:false}));
snowFlakes.frustumCulled=false;
scene.add(snowFlakes);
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
let autosave = 0, hudTimer = 0, forecastDays = 7, projection = null;
let choiceOptions = [];
let cameraSnap = true;
let pointer = null;
let route=null, lastRoute=null, worldMap=null, nearbyShop=null, talking=null;
let driftAngle=0, driftScore=0, driftChain=0, impactAt=0;
let fishingTimer=0;
let transit=null, action=null, driverSide=1, steeringInput=0, brakeInput=false, engineShift=0, implementActive=false;
let locomotion={speed:0,crouch:false};
let signal=0, seatedBench=false, blockHeld=false, dodgeTime=0;
let lastFootfall=0, effectDelay=0;
const fxVector=new THREE.Vector3(), fxPoint=new THREE.Vector3();
const actionTypes={recycle:'pickup',take:'pickup',harvest:'harvest',load:'load',unload:'unload',deliver:'drop'};
const farmTypes={prepare:'hoe',plant:'plant',water:'water',fertilize:'plant',harvest:'harvest'};
const actionCues={defend:'impact',hoe:'dig',water:'splash',pickup:'crate',load:'crate',unload:'crate',drop:'crate',refuel:'fuel',harvest:'cut',repair:'impact',fish:'splash'};
function beginAction(type,duration,perform,finish,face){
  if(action||transit)return false;
  const pos=vec(player.root);
  if(face&&gap(pos,face)>.18)player.root.rotation.y=Math.atan2(face[0]-pos[0],face[1]-pos[1]);
  keys.clear();
  action={type,duration,elapsed:0,progress:0,perform,finish,committed:false};
  return true;
}
function updateAction(dt){
  if(!action||view)return;
  const current=action;
  current.elapsed+=dt;
  current.progress=Math.min(1,current.elapsed/current.duration);
  if(!current.committed&&current.progress>=.53){
    current.committed=true;
    audio.cue(actionCues[current.type]||'action',state.settings.effects);
    current.perform();
  }
  if(current.progress===1||view){
    action=null;
    if(current.finish)current.finish();
  }
}
const clock=createGameplayClock(performance.now());
const worldPosition=new THREE.Vector3(), groundPosition=new THREE.Vector3();
const worldRotation=new THREE.Quaternion(), standingRotation=new THREE.Quaternion();
const yAxis=new THREE.Vector3(0,1,0);
const isRigQA=new URLSearchParams(location.search).has('rig-qa');
function advanceTime(now){
  let elapsed=clock.sample(now,started&&!view&&!document.hidden,state.settings.timeScale);
  if(elapsed<=0)return;
  const hadEvent=state.community.event;
  while(elapsed>.0000001){
    const step=Math.min(elapsed,.25);
    simulate(state,step);
    elapsed-=step;
  }
  if(!hadEvent&&state.community.event)notify('Storm damage at Meadow Common · see the journal');
}
const mapView=()=>({active:vec(active()),player:vec(player.root),vehicle:vec(truck.root),heading:active().rotation.y,state,obj:current(),route});
const minimap=createWorldMap(id('minimap'),mapView);
const currentVehicle=()=>models[state.vehicle];
const bike=()=>currentVehicle().capacity===1;
const positionHeight=(obj)=>groundHeight(obj.position.x,obj.position.z,state.world);
const annex=['tavern','canteen','clinic','tools','station','ranger'];
const homeDoor=[-14,16.78],bench=[-24,41];
const shopTitle={tavern:'Cedar Hollow Café',canteen:'Farm Canteen',clinic:'Creek Health Clinic',tools:'Tool & Supply',
  station:'Creek Community Station',ranger:'North Bank Ranger Station',outfitters:'Vehicle dealership',fuel:'Fuel and repairs',grocer:'Creekside Grocer',seeds:'Farm supplies',allotment:'Market garden',fishing:'Willow Landing',drift:'Quarry driving circuit'};
function updateRoute(force=false){
  const p=vec(active()), destination=state.waypoint;
  const target=destination?.position??current()?.position;
  if(!target){route=null;lastRoute=null;return;}
  if(destination&&gap(p,target)<3){
    state.waypoint=null;
    route=null;
    lastRoute=null;
    notify('Waypoint reached');
    persist();
    return;
  }
  const signature=[state.driving,state.vehicle,state.world.road,...target].join('|');
  if(!force&&lastRoute&&lastRoute.signature===signature&&gap(p,lastRoute.position)<2.3)return;
  route=findRoute(p,target,{blocks:valley.collision,world:state.world,driving:state.driving,radius:state.driving?currentVehicle().radius:.34});
  lastRoute={signature,position:p};
}
function chooseWaypoint(destination){
  if(destination.kind==='locked'&&!state.world.road){
    id('map-status').textContent='Restore the Future Bridge to reach this district.';
    return;
  }
  if(destination.position.some(value=>Math.abs(value)>=LIMIT)){
    id('map-status').textContent='Choose a point inside the valley.';
    return;
  }
  state.waypoint={name:destination.name,position:[...destination.position]};
  updateRoute(true);
  id('map-status').textContent=route?`Route to ${destination.name}`:`No accessible route to ${destination.name}`;
  worldMap.render();
  persist();
}
function refreshFleet(){
  truck=vehicleViews[state.vehicle];
  for(const [id,model] of Object.entries(vehicleViews)){
    const owned=state.vehicles[id];
    model.root.visible=Boolean(owned);
    if(!owned)continue;
    place(model.root,id===state.vehicle?state.truck:owned.position);
    model.root.position.y=positionHeight(model.root);
    model.root.rotation.y=id===state.vehicle?state.heading:owned.heading;
    model.animate(.2,0,0,false,id===state.vehicle&&Boolean(state.cargo),visualTime);
  }
}
function activeVehicleRecord(){
  const record = state.vehicles[state.vehicle];
  Object.assign(record,{position:vec(truck.root),heading:truck.root.rotation.y,fuel:state.fuel});
}
function selectVehicle(id){
  if(state.driving||state.cargo||transit)return 'Park and unload before switching vehicles.';
  if(!state.vehicles[id])return 'You do not have access to this vehicle.';
  if(id===state.vehicle)return `${models[id].name} is already selected.`;
  activeVehicleRecord();
  state.vehicle=id;
  ({position:state.truck,heading:state.heading,fuel:state.fuel}=state.vehicles[id]);
  speed=0;
  driftAngle=0;
  refreshFleet();
  updateRoute(true);
  persist();
  return `Selected ${models[id].name}. Check the vehicle marker on the map.`;
}
const vec = obj => [obj.position.x,obj.position.z];
const gap = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const place = (obj,[x,z]) => obj.position.set(x,0,z);
const finish = () => !missions[state.mission];
const active = () => state.driving ? truck.root : player.root;

function quality() {
  const preset={low:[.65,0],medium:[.85,0],high:[1,1024],ultra:[1.5,1536]}[state.settings.graphics]||[1,1024];
  renderer.setPixelRatio(Math.min(devicePixelRatio,preset[0]));
  renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled=Boolean(preset[1]);
  valley.setQuality(state.settings.graphics);
  if(preset[1]&&sun.shadow.mapSize.x!==preset[1]){
    sun.shadow.map?.dispose();
    sun.shadow.map=null;
    sun.shadow.mapSize.set(preset[1],preset[1]);
  }
}
function restore(next) {
  state = next;
  seatedBench=false;
  transit=null;
  action=null;
  signal=0;
  player.root.rotation.set(0,0,0);
  place(player.root,state.player);
  refreshFleet();
  player.root.position.y=positionHeight(player.root);
  if(valley.collision(player.root.position.x,player.root.position.z,.34,state.world)){
    const [x,z]=state.player;
    for(const [dx,dz] of [[0,1],[1,0],[-1,0],[0,-1],[0,3],[3,0],[-3,0],[0,-3]]){
      if(!valley.collision(x+dx,z+dz,.34,state.world)){place(player.root,[x+dx,z+dz]);break;}
    }
    if(valley.collision(...vec(player.root),.34,state.world))place(player.root,locations.home);
  }
  route=null;
  lastRoute=null;
  driftAngle=0;
  speed = 0;
  lift = jump = 0;
  yaw = state.cameraYaw || 0;
  cameraSnap = true;
}
function persist() {
  if (!started) return false;
  state.player = state.driving?vec(truck.root):transit?.mounting?[...transit.start]:vec(player.root);
  state.truck = vec(truck.root);
  state.heading = truck.root.rotation.y;
  activeVehicleRecord();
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
  advanceTime(performance.now());
  const wasView = view;
  view = next;
  clock.reset(performance.now(),started&&!view&&!document.hidden,state.settings.timeScale);
  keys.clear();
  blockHeld=false;
  overlay.hidden = !next;
  overlay.dataset.view = next;
  hud.hidden = !started || next === 'intro' || next === 'title';
  if (!next) {
    if (wasView === 'intro') cameraSnap = true;
    panel.innerHTML = '';
    projection = null;
    worldMap=null;
    return;
  }
  if(next!=='future') projection = null;
  const w = state.world;
  switch (next) {
    case 'title':
      panel.innerHTML = `<p class="eyebrow">ELDER CREEK</p><h1>TERRA<br>ZERO</h1><div class="subtitle">It Begins With You</div><p class="eyebrow">Start Small. Earn. Build. Transform.</p><div class="stack title-actions">${button('new','Start New Game','primary')}${saved?button('continue','Continue Game'):''}${button('settings','Settings')}${button('help','How to Play')}${button('credits','Credits')}</div>`;
      break;
    case 'intro':
      panel.innerHTML = `<p class="eyebrow">Day 1 · Elder Creek</p><h2>It begins with you.</h2><p>You don’t need to be rich, powerful or extraordinary to change the world. Every great transformation begins with one small action. Work hard, help others, earn your way forward and build a better tomorrow. This world is yours to transform.</p><ul class="intro-goals"><li>Earn your first income</li><li>Help your neighbours</li><li>Invest in useful resources</li><li>Build your livelihood</li><li>Improve your community</li><li>Become a community hero</li></ul>${button('resume','Skip introduction','primary')}`;
      break;
    case 'pause':
      panel.innerHTML = `<h2>Paused</h2><div class="stack">${button('resume','Resume','primary')}${button('save','Save progress')}${button('settings','Settings')}${button('help','How to Play')}${button('garage','Garage')}${button('ledger','Financial history')}${button('reset','Restart campaign')}${button('return','Save and return to menu')}</div>`;
      break;
    case 'settings':
      panel.innerHTML = `<h2>Settings</h2><p class="build-id">TERRA ZERO ${__TERRA_VERSION__} · Git <code>${escapeHtml(__TERRA_REVISION__)}</code></p><label>Graphics <select id="graphics"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="ultra">Ultra</option></select></label><label>Simulation speed <select id="time-scale"><option value="1">Normal</option><option value="4">4× Demo</option><option value="12">12× Demo</option></select></label>${['music','effects','ambience'].map(key=>`<label>${key[0].toUpperCase()+key.slice(1)}<input type="range" min="0" max="1" step=".05" data-volume="${key}" value="${state.settings[key]}"></label>`).join('')}<div class="panel-actions">${backButton()}</div>`;
      id('graphics').value = state.settings.graphics;
      id('time-scale').value = state.settings.timeScale;
      break;
    case 'help':
      panel.innerHTML = `<h2>How to play</h2><p>Follow the gold marker. Pick up litter with <kbd>E</kbd> and carry it to recycling. Load construction supplies by standing beside your vehicle and pressing <kbd>E</kbd>. At each site, unload beside the truck and carry the bundle to the marker.</p><p><kbd>WASD</kbd> Move or drive · <kbd>Shift</kbd> Sprint · <kbd>Space</kbd> Jump or brake · <kbd>V</kbd> Enter or exit · <kbd>F</kbd> Work at sites · <kbd>C</kbd> Camera · <kbd>R</kbd> Recover vehicle</p><p>Drag to orbit and scroll to zoom. Press M or click the minimap to set a route. H sounds the horn. Shift + R returns you home on foot. Press G for your garage or L for financial history.</p><div class="panel-actions">${backButton()}</div>`;
      break;
    case 'credits':
      panel.innerHTML = `<h2>Credits</h2><p>Resident rig adapted from the MakeHuman CC0 base. Fox model by PixelMannen, rig and animation by tomkranis, glTF conversion by Asobo Studio and scurest. Motorcycle and material textures made for Terra Zero.</p>${backButton()}`;
      break;
    case 'confirm':
      panel.innerHTML = `<h2>Start over?</h2><p>This replaces the saved campaign in this browser.</p><div class="panel-actions">${button('begin','Start New Game','primary')}${backButton()}</div>`;
      break;
    case 'journal':
      panel.innerHTML = `<h2>Mission journal</h2><ol>${missions.map((m,i)=>`<li${i===state.mission?' class="selected"':''}>${m.title} · ${i<state.mission?'Complete':i>state.mission?'Upcoming':`${state.step+1} / ${m.steps.length}`}</li>`).join('')}</ol><p>${objective(state,vec(truck.root))?.label || 'Your community is open for exploration.'}</p>${state.community.event?button('route-event','Storm repair · Meadow Common'):''}${button('resume','Close')}`;
      break;
    case 'map':
      panel.innerHTML = `<div class="map-heading"><h2>World map</h2>${button('resume','Close')}</div><div class="map-layout"><div class="map-stage"><canvas id="world-map" aria-label="Interactive map of Elder Creek"></canvas></div><aside class="map-tools"><label for="map-search">Find a location</label><input id="map-search" type="search" placeholder="Shop, bridge, or landmark"><label for="destination">Destination</label><select id="destination"><option value="">Choose a location</option>${destinations.map(d=>`<option value="${d.id}">${d.name}</option>`).join('')}</select>${button('route-mission','Route to objective')}${button('remove-waypoint','Remove waypoint')}<div id="map-status" role="status">${state.waypoint?escapeHtml(state.waypoint.name):'Drag to pan, scroll to zoom, click to set a waypoint.'}</div><div class="map-legend"><span><b style="color:#f7c560">●</b> Objective</span><span><b style="color:#79e0c5">●</b> Route</span><span><b style="color:#c0d7fb">●</b> Vehicle</span><span><b style="color:#ffd79c">●</b> Shop</span><span><b style="color:#a2d0e4">●</b> Bridge</span><span><b style="color:#b8aaa0">●</b> Locked</span></div></aside></div>`;
      {
        const canvas=id('world-map'),bounds=canvas.getBoundingClientRect();
        canvas.width=Math.max(1,Math.floor(bounds.width));
        canvas.height=Math.max(1,Math.floor(bounds.height));
        updateRoute();
        worldMap=createWorldMap(canvas,mapView,chooseWaypoint);
        worldMap.render();
      }
      break;
    case 'garage':
      panel.innerHTML=`<h2>Vehicle garage</h2><div class="shop-list">${Object.entries(state.vehicles).map(([key,vehicle])=>button('vehicle-'+key,models[key].name+(key===state.vehicle?' · selected':vehicle.rented?' · rented':''))).join('')}</div><p>Select a vehicle, then find it on the map. Use R to recover your selected vehicle to the driveway.</p>${button('resume','Close')}`;
      break;
    case 'ledger':
      panel.innerHTML=`<h2>Financial history</h2><p>Balance · ${Math.floor(state.money)} credits</p><ol>${state.community.ledger.slice().reverse().map(row=>`<li>${escapeHtml(row.label)} · ${row.amount>=0?'+':''}${row.amount.toFixed(1)} credits</li>`).join('')}</ol>${button('resume','Close')}`;
      break;
    case 'shop':
      showShop();
      break;
    case 'pet':
      panel.innerHTML=`<h2>Willow</h2><p>Affection ${state.community.pet.affection} · ${escapeHtml(state.community.pet.mode)}</p><div class="panel-actions">${button('pet-follow','Follow')}${button('pet-wait','Wait')}${button('pet-home','Go home')}${button('pet-feed','Feed')}${button('resume','Close')}</div>`;
      break;
    case 'talk':
      showDialogue();
      break;
    case 'inventory':
      panel.innerHTML = `<h2>Inventory</h2>${metrics([['Credits',Math.floor(state.money)],['Level',1+Math.floor(state.xp/65)],['Fuel',Math.floor(state.fuel)+'%']])}<p>Carrying · ${escapeHtml(state.carry || (state.scrap?'scrap':'empty'))}<br>Vehicle cargo · ${escapeHtml(state.cargo||'empty')}<br>Tools · hoe, watering can, sickle, community repair kit<br>Fertilizer · ${state.community.tools.fertilizer}<br>Dog food · ${state.community.tools.food||0}</p>${button('resume','Close')}`;
      break;
    case 'ripple':
      panel.innerHTML = `<h2>Ripple Map</h2>${metrics([['Environment',Math.round(w.health)+'%'],['Water',Math.round(w.water)+'%'],['Soil fertility',Math.round(w.soil)+'%'],['Pollution',Math.round(w.pollution)+'%'],['Energy',Math.round(w.energy)+' / '+w.demand],['Prosperity',Math.round(w.prosperity)+'%'],['Community happiness',Math.min(100,Math.round(w.health*.55+state.community.reputation*2))+'%'],['Infrastructure',w.infrastructure+'%'],['Farm output',w.delivered+' units'],['Community jobs',state.community.helped],['Reputation',state.community.reputation]])}<p>Recycling lowers pollution. Water and soil fertility determine crop growth. Deliveries stock the market, where roads and a reliable grid improve sales.</p><p class="conditions">Next weather · ${climate(w,38-w.time%38).name}${w.water<25?' · Low soil moisture':''}${w.demand>w.energy?' · Power deficit':''}</p>${button('resume','Close')}`;
      break;
    case 'future': {
      const projected = forecast(state,forecastDays,projection?.policy ?? w.conservation);
      projection = forecastDays ? { world: projected.world, community:projected.community, policy: projected.world.conservation } : null;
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

function showDialogue(){
  const person=population.people.find(p=>p.id===talking);
  const c=state.community;
  const message=person.id==='mira'
    ? c.contract?.phase==='deliver'?'You found my parcel!':c.contract?'Rae has the parcel at Creekside Grocer.':'Could you bring me a small parcel from Rae’s grocery shop?'
    : person.id==='rae'?'I buy produce during shop hours. Bring in what you grow.'
    : person.id==='jo'?'Prepare the allotment, plant and water your seeds, then bring the harvest to Rae.'
    : person.id==='ilan'?'The road bridge leads to North Bank. The willow footbridge is for walking only.'
    : person.id==='sol'?'Rent a pickup for construction. A tractor can work the allotment.'
    : 'Thanks for looking after Elder Creek.';
  panel.innerHTML=`<p class="eyebrow">${person.role} · ${person.activity}</p><h2>${person.name}</h2><p>${c.reputation>=5?'Good to see you again. ':''}${message}</p><div class="panel-actions">${person.id==='mira'?button('help-mira',c.contract?.phase==='deliver'?'Hand over parcel':c.contract?'Mark the grocer':'Accept delivery','primary'):''}${person.id==='ilan'&&!c.pet?button('find-dog','Look for the missing dog','primary'):''}${button('resume','Close')}</div>`;
}
function showShop(){
  const c=state.community;
  const p=c.plot;
  const open=shopOpen(hour(state.world));
  let content='';
  if([...annex,'outfitters','fuel','grocer','seeds'].includes(nearbyShop)){
    if(!open){
      panel.innerHTML=`<h2>${shopTitle[nearbyShop]}</h2><p>Closed · open 06:00–21:00</p>${button('resume','Close')}`;
      return;
    }
  }
  if(['tavern','canteen','clinic'].includes(nearbyShop)){
    const treatment=nearbyShop==='clinic';
    content=`<p>${treatment?'The attendant can help you recover after a long day.':'Take a break for something warm. A meal restores your stamina.'}</p>${button(treatment?'treatment':'meal',treatment?'Get treatment · 6 cr':'Buy a meal · 4 cr')}`;
  }else if(nearbyShop==='tools'){
    content=`<p>Repair equipment and tools, and supplies for the field.</p><div class="shop-list">${button('fertilizer','Buy fertilizer · '+discount(state,5)+' cr')}${button('sell-produce','Sell all produce')}</div>`;
  }else if(nearbyShop==='station'||nearbyShop==='ranger'){
    content=`<p>${state.community.event?'A streetlight is damaged at Meadow Common.':'Speak to the attendant about community work.'}</p>${state.community.event?button('route-event','Mark the damaged light'):button('route-ridge','Mark Pine Ridge trail')}${nearbyShop==='station'&&!c.incident&&!c.recoveredProperty?button('property-job','Investigate the missing market parcel'):''}`;
  }else if(nearbyShop==='outfitters'){
    content=`<p>Rent a pickup for heavy construction loads. A tractor can prepare the allotment while you drive.</p><div class="shop-list">${Object.entries(models).filter(([,m])=>m.price>0).map(([id,m])=>
      state.vehicles[id]&&!state.vehicles[id].rented?button('vehicle-'+id,'Select '+m.name):
      `${button('buy-'+id,m.name+' · '+m.price+' cr'+(m.reputation?' · rep '+m.reputation:''))}${m.rental&&!state.vehicles[id]?button('rent-'+id,'Rent '+m.name+' · '+m.rental+' cr'):''}`).join('')}</div>`;
  }else if(nearbyShop==='grocer'){
    content=`<p>Buy and sell locally · 06:00–21:00</p><div class="shop-list">${c.contract?.phase==='collect'?button('collect-parcel','Collect Mira’s parcel','primary'):''}${button('sell-produce','Sell all produce')}${button('pet-food','Buy dog food · 3 cr')}</div>`;
  }else if(nearbyShop==='fuel'){
    content=`<p>Park your selected vehicle within eight metres of the station.</p><div class="shop-list">${button('refuel','Fill tank · 5 cr')}${button('repair','Service vehicle · 12 cr')}</div>`;
  }else if(nearbyShop==='seeds'){
    const stock=Object.entries(crops).map(([id,crop])=>button('stock-'+id,`Buy ${crop.name} seed · ${discount(state,crop.cost)} cr · ${c.seedStock[id]||0} held`)).join('');
    const hopper=Object.keys(crops).filter(id=>c.seedStock[id]).map(id=>button('hopper-'+id,'Fill planter · '+crops[id].name)).join('');
    content=`<p>Seeds are priced at the allotment. Fertilizer improves the current crop’s growth.</p><div class="shop-list">${button('fertilizer','Buy fertilizer · '+discount(state,5)+' cr')}${['chicken','cow','goat'].map((kind,i)=>button('animal-'+kind,(c.livestock[kind]?'Feed ':'Buy ')+kind+' · '+(c.livestock[kind]?3:[14,30,24][i])+' cr')).join('')}${stock}${hopper}</div>`;
  }else if(nearbyShop==='allotment'){
    const active=crops[p.crop];
    content=`<p>${active?active.name+' · '+Math.floor(p.growth)+'% grown · Soil moisture '+Math.round(p.moisture)+'%':p.prepared?'Soil prepared. Pick a seed suited to the season.':'Prepare the soil with your hoe or drive across it with the tractor.'}</p><div class="shop-list">${active?
      [button('farm-water','Water crop'),button('farm-fertilize','Apply fertilizer · '+c.tools.fertilizer+' available'),p.growth>=100?button('farm-harvest','Harvest','primary'):''].join(''):
      p.prepared?Object.entries(crops).map(([id,plant])=>button('seed-'+id,plant.name+' · '+discount(state,plant.cost)+' cr · '+plant.season)).join(''):
      button('farm-prepare','Prepare soil with hoe','primary')}${Object.keys(c.livestock).length?button('gather-livestock','Collect animal produce'):''}</div>`;
  }else if(nearbyShop==='fishing'){
    content=`<p>Cast and watch for the bobber. Press E when you feel a bite.</p>${button('cast','Cast line','primary')}`;
  }else if(nearbyShop==='drift'){
    content=`<p>Use a four-wheel utility vehicle. Hold Space while turning under throttle to start a drift. Countersteer and release Space to bank it.</p>`;
  }
  panel.innerHTML=`<h2>${shopTitle[nearbyShop]}</h2>${content}<p id="shop-result" role="status"></p>${button('resume','Close')}`;
}
function nearbyInteraction(p){
  if(gap(p,points.allotment.position)<3)return {shop:'allotment',label:'Manage the allotment'};
  for(const key of ['outfitters','grocer','fuel','seeds','fishing','drift',...annex]){
    if(gap(p,points[key].position)<3)return {shop:key,label:shopTitle[key]};
  }
  if(gap(p,homeDoor)<1.56)return {homeDoor:true,label:state.world.homeOpen?'Close front door':'Open front door'};
  if(Math.abs(p[0]+14)<2.85&&p[1]>11.65&&p[1]<15.89)return {rest:true,label:'Rest at home'};
  if(gap(p,bench)<1.93)return {bench:true,label:'Sit on the bench'};
  const dog=population.wildlife[0];
  if(gap(p,dog.position)<2.5)return {dog,label:state.community.pet?'Give your dog a command':'Help the stray dog'};
  const resident=population.people.find(person=>!person.sleeping&&gap(p,person.at)<2.5);
  if(resident)return {resident,label:'Talk to '+resident.name};
  return null;
}
function shopAction(action){
  const c=state.community;
  const id=action.split('-').at(-1);
  if(action.startsWith('buy-')||action.startsWith('rent-')){
    const message=acquire(state,id,action.startsWith('rent-'));
    if(state.vehicles[id]){
      refreshFleet();
      return message+' '+selectVehicle(id);
    }
    return message;
  }
  if(action.startsWith('vehicle-'))return selectVehicle(id);
  if(action.startsWith('seed-'))return farmAction(state,'plant',id);
  if(action.startsWith('farm-'))return farmAction(state,id);
  if(action==='sell-produce')return state.cargo==='farm produce'?'Unload the produce from your vehicle first.':sellProduce(state);
  if(action==='meal'||action==='treatment'){
    const fee=action==='meal'?4:6;
    if(!transaction(state,-fee,action==='meal'?'Café meal':'Clinic care'))return 'You need more credits.';
    state.stamina=100;
    return action==='meal'?'Rested and fed.':'You feel ready to get back to work.';
  }
  if(action.startsWith('stock-'))return buySeed(state,id)?crops[id].name+' seed bought.':'You need more credits.';
  if(action.startsWith('hopper-'))return putSeedInHopper(state,id);
  if(action==='collect-parcel'){assist(state,'rae');return 'Parcel loaded into your delivery pouch. Find Mira.';}
  if(action==='fertilizer'){
    if(!transaction(state,-discount(state,5),'Fertilizer'))return 'You need more credits.';
    c.tools.fertilizer++;
    return 'Fertilizer added to your tools.';
  }
  if(action==='pet-food'){
    if(!transaction(state,-3,'Dog food'))return 'You need more credits.';
    c.tools.food=(c.tools.food||0)+1;
    return 'Dog food added to inventory.';
  }
  if(action==='refuel'||action==='repair'){
    if(gap(vec(truck.root),points.fuel.position)>8)return 'Park the selected vehicle closer first.';
    if(!transaction(state,action==='refuel'?-5:-12,action==='refuel'?'Fuel':'Vehicle service'))return 'You need more credits.';
    if(action==='refuel')state.fuel=100;
    else state.vehicles[state.vehicle].condition=100;
    return action==='refuel'?'Tank filled.':'Vehicle serviced.';
  }
  if(action.startsWith('animal-')){
    const product={chicken:'eggs',cow:'milk',goat:'cheese'}[id];
    if(!product)return 'Choose an animal.';
    const cost=c.livestock[id]?3:{chicken:14,cow:30,goat:24}[id];
    if(!transaction(state,-cost,id+' care'))return 'You need more credits.';
    c.livestock[id]??={feed:0,product:0,kind:product};
    c.livestock[id].feed=100;
    return 'Animal fed. Collect produce at the allotment after some time.';
  }
  if(action==='gather-livestock'){
    let units=0;
    for(const animal of Object.values(c.livestock)){
      const count=Math.floor(animal.product);
      if(!count)continue;
      c.produce[animal.kind]=(c.produce[animal.kind]||0)+count;
      animal.product-=count;
      units+=count;
    }
    return units?`Collected ${units} items from the shelter.`:'No animal produce is ready yet.';
  }
  return null;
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
function perform(key, choice, animated=false) {
  if(key==='e'&&fishingTimer){
    const elapsed=state.world.time-fishingTimer;
    const hit=elapsed>=2&&elapsed<=4.5&&gap(vec(player.root),points.fishing.position)<4;
    fishingTimer=0;
    if(hit){
      transaction(state,8,'Fish sold at Willow Landing');
      state.community.fishingAt=state.world.time+45;
      notify('Fish landed · +8 credits','complete');
    }else notify('The fish got away. Cast again at the landing.');
    persist();
    return;
  }
  const obj = current();
  if (obj) {
    const context = proximity(obj);
    if(context.near && obj.key === key) {
      if(obj.type==='choice'&&!choice) {
        choiceOptions=obj.choices;
        show('choice');
        return;
      }
      if(!animated&&obj.type!=='choice'){
        let type=actionTypes[obj.type]||'repair';
        if(obj.type==='recycle'&&state.carry)type='drop';
        if(obj.type==='work'&&/soil|rows/i.test(obj.label))type='hoe';
        if(obj.type==='work'&&/sow|seed/i.test(obj.label))type='plant';
        if(obj.type==='work'&&/water the/i.test(obj.label))type='water';
        if(obj.type==='harvest'&&state.world.crop<70){
          notify(`Crops are growing · ${Math.floor(state.world.crop)} / 70`);
          return;
        }
        beginAction(type,type==='hoe'?1.19:.84,()=>perform(key,choice,true),null,
          obj.type==='load'||obj.type==='unload'?vec(truck.root):obj.position);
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
  if(state.driving)return;
  if(seatedBench&&key==='e'){
    seatedBench=false;
    place(player.root,[bench[0],bench[1]+.66]);
    return;
  }
  if(key==='f'&&gap(vec(player.root),points.allotment.position)<3.4&&!animated){
    const plot=state.community.plot;
    const act=!plot.prepared?'prepare':plot.crop?(plot.growth>=100?'harvest':'water'):null;
    if(act)beginAction(farmTypes[act],1.35,()=>{notify(farmAction(state,act));persist();},null,[21,38]);
    else {nearbyShop='allotment';show('shop');}
    return;
  }
  if(key!=='e')return;
  const p=vec(player.root);
  const incident=state.community.incident;
  if(incident&&incident.phase!=='return'&&gap(p,incident.spot)<2.7&&!animated){
    if(incident.phase==='recover'){
      beginAction('pickup',.93,()=>{
        if(incidentAction(incident,'recover',p)){
          state.waypoint={name:'Return the parcel to Creekside Grocer',position:[...points.grocer.position]};
          notify('Parcel recovered. Bring it to the grocer.');
          persist();
        }
      },null,incident.spot);
    }else if(incidentAction(incident,'report',p)){
      notify('Help requested. Recover the parcel once the runner backs away.');
      persist();
    }
    return;
  }
  if(incident?.phase==='return'&&gap(p,points.grocer.position)<2.75&&!animated){
    beginAction('drop',.82,()=>{
      transaction(state,16,'Recovered market parcel');
      state.community.reputation+=3;
      state.community.helped++;
      state.community.recoveredProperty=true;
      state.community.incident=null;
      notify('Market parcel returned · +16 credits · +3 reputation','complete');
      persist();
    },null,points.grocer.position);
    return;
  }
  if(state.community.event&&gap(p,points.repair.position)<3){
    if(!animated){beginAction('repair',1.2,()=>perform(key,choice,true),null,points.repair.position);return;}
    state.community.event=null;
    state.community.lastRepair=state.world.time;
    state.community.reputation+=2;
    state.community.helped++;
    worked=.65;
    transaction(state,12,'Storm repair');
    notify('Meadow Common streetlight repaired · +12 credits · +2 reputation','complete');
    persist();
    return;
  }
  const extra=nearbyInteraction(p);
  if(extra){
    if(extra.homeDoor){
      if(state.world.homeOpen&&Math.abs(p[0]+14)<.72&&Math.abs(p[1]-16.53)<.54){
        notify('Step clear of the doorway first.');
        return;
      }
      beginAction('door',.75,()=>{
        state.world.homeOpen=!state.world.homeOpen;
        audio.cue('door',state.settings.effects);
        persist();
      },null,homeDoor);
      return;
    }
    if(extra.rest){
      beginAction('talk',1.2,()=>{state.stamina=100;notify('Rested at home');persist();});
      return;
    }
    if(extra.bench){
      const sit=[bench[0],bench[1]+.22];
      beginAction('talk',.69,()=>{
        place(player.root,sit);
        player.root.rotation.y=0;
        seatedBench=true;
      },null,bench);
      return;
    }
    if(extra.shop){nearbyShop=extra.shop;show('shop');return;}
    if(extra.resident){
      talking=extra.resident.id;
      beginAction('talk',.48,()=>{},()=>show('talk'),extra.resident.at);
      return;
    }
    if(extra.dog){
      if(!state.community.pet){
        state.community.pet={name:'Willow',mode:'follow',affection:1};
        state.community.reputation+=3;
        state.community.helped++;
        notify('Willow is safe and will follow you · +3 reputation','complete');
        persist();
      }else show('pet');
      return;
    }
  }
  const t=vec(truck.root);
  if(!animated&&gap(p,t)<2.7&&state.cargo==='farm produce'){
    beginAction('unload',.88,()=>{
      state.cargo=null;
      notify('Produce unloaded. Sell it at the grocer.');
      persist();
    },null,t);
    return;
  }
  if(!animated&&gap(p,t)<2.7&&!state.carry&&!state.cargo&&!state.scrap&&Object.keys(state.community.produce).length){
    beginAction('load',.96,()=>{
      state.cargo='farm produce';
      notify('Produce secured. Unload it at the grocer.');
      persist();
    },null,t);
    return;
  }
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
      transaction(state,12,'Market delivery');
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
    transaction(state,6,'Scrap recycling');
    notify('Salvaged scrap · +6 credits');
    persist();
  } else if(gap(p,locations.depot)<2.75 && !state.carry) {
    if(state.fuel<75 && gap(vec(truck.root),locations.depot)<8 && state.money>=5){
      state.fuel=100;
      transaction(state,-5,'Fuel');
      notify('Vehicle refueled · −5 credits');
    } else if(state.mission>4 && !state.upgraded && state.money>=30 && gap(vec(truck.root),locations.depot)<8){
      state.upgraded=true;
      transaction(state,-30,'Off-road upgrade');
      notify('Off-road tires and efficient drivetrain fitted · −30 credits');
    } else if(!state.scrap) {
      state.scrap=true;
      notify('Carry scrap to recycling for 6 credits');
    }
    persist();
  }
}
function parkedCollision(x,z,radius,ignore) {
  return Object.entries(state.vehicles).some(([key,owned])=>{
    if(key===ignore)return false;
    const root=vehicleViews[key].root,model=models[key];
    const dx=Math.sin(root.rotation.y)*model.axle,dz=Math.cos(root.rotation.y)*model.axle;
    return [-1,0,1].some(offset=>Math.hypot(x-root.position.x-dx*offset,z-root.position.z-dz*offset)<radius+model.radius);
  });
}
function clearSide(side,distance,includeCar=true){
  const angle=truck.root.rotation.y+side*Math.PI/2;
  const [x,z]=vec(truck.root);
  const point=[x+Math.sin(angle)*distance,z+Math.cos(angle)*distance];
  if(valley.collision(...point,.34,state.world)||parkedCollision(...point,.34,includeCar?undefined:state.vehicle))return null;
  return point;
}
function enter() {
  if(transit||action)return;
  const p=vec(player.root);
  if(state.driving){
    if(Math.abs(speed)>.85){notify('Stop the vehicle before dismounting');return;}
    const side=truck.pose.driverSide||driverSide;
    const distance=bike()?1.08:1.93;
    const next=clearSide(side,distance)||(truck.pose.driverSide?null:clearSide(-side,distance));
    if(!next){notify('Move the vehicle to a clear turnout');return;}
    const local=truck.root.worldToLocal(groundPosition.set(next[0],0,next[1]));
    driverSide=Math.sign(local.x)||side;
    transit={mounting:false,elapsed:0,duration:.94,side:driverSide,staging:next};
    speed=0;
  }else{
    const nearest=Object.keys(state.vehicles).sort((a,b)=>gap(p,vec(vehicleViews[a].root))-gap(p,vec(vehicleViews[b].root)))[0];
    if(!nearest||gap(p,vec(vehicleViews[nearest].root))>=3.4){notify('Walk to the side of a vehicle');return;}
    if(state.carry||state.scrap){notify('Load or put down the item you’re carrying first');return;}
    if(nearest!==state.vehicle){
      if(state.cargo){notify('Unload the selected vehicle before switching');return;}
      selectVehicle(nearest);
    }
    const local=truck.root.worldToLocal(groundPosition.set(p[0],0,p[1]));
    const side=truck.pose.driverSide||Math.sign(local.x)||1;
    const distance=bike()?1.05:1.92;
    const ready=clearSide(side,distance);
    const other=truck.pose.driverSide?null:clearSide(-side,distance);
    const staging=ready||other;
    if(!staging){notify('There is no room to mount from the side');return;}
    driverSide=ready?side:-side;
    const approach=gap(p,staging);
    const clear=Array.from({length:Math.ceil(approach/.16)},(_,i)=>(i+1)/Math.ceil(approach/.16)).every(t=>{
      const x=THREE.MathUtils.lerp(p[0],staging[0],t),z=THREE.MathUtils.lerp(p[1],staging[1],t);
      return !valley.collision(x,z,.34,state.world)&&!parkedCollision(x,z,.34);
    });
    if(!clear){notify('Approach from the open side');return;}
    transit={mounting:true,start:p,elapsed:0,duration:1.14,approach:Math.max(.15,approach/2.9),side:driverSide,staging};
    lift=jump=0;
  }
  keys.clear();
  audio.cue(bike()?'mount':'door',state.settings.effects);
}
function updateDriver(dt){
  if(transit&&!view)transit.elapsed+=dt;
  const movement=transit;
  if(movement?.mounting&&movement.elapsed<movement.approach){
    const [ax,az]=movement.start,[bx,bz]=movement.staging;
    const t=movement.elapsed/movement.approach;
    place(player.root,[THREE.MathUtils.lerp(ax,bx,t),THREE.MathUtils.lerp(az,bz,t)]);
    player.root.position.y=positionHeight(player.root);
    player.root.rotation.set(0,Math.atan2(bx-ax,bz-az),0);
    player.animate({dt,speed:2.6,time:visualTime});
    return;
  }
  if(!state.driving&&!movement){
    player.animate({dt,...locomotion,time:visualTime,lift,seated:seatedBench,holding:Boolean(state.carry||state.scrap||state.community.incident?.phase==='return'),action:action||(blockHeld?{type:'block',progress:.5}:null)||((worked>0)?{type:'repair',progress:1-worked/.65}:null)});
    return;
  }
  const fraction=movement?THREE.MathUtils.clamp((movement.elapsed-(movement.approach||0))/movement.duration,0,1):1;
  const progress=movement?(movement.mounting?fraction:1-fraction):1;
  truck.chassis.getWorldPosition(worldPosition);
  truck.chassis.getWorldQuaternion(worldRotation);
  const stage=movement?.staging;
  if(stage&&progress<.24){
    groundPosition.set(stage[0],groundHeight(...stage,state.world),stage[1]);
    truck.chassis.worldToLocal(groundPosition);
    groundPosition.x-=truck.pose.hip.x+(movement.side*(bike()?.63:1.30));
    groundPosition.z-=truck.pose.hip.z;
    groundPosition.multiplyScalar(1-progress/.24);
    truck.chassis.localToWorld(groundPosition);
    worldPosition.copy(groundPosition);
  }
  player.root.position.copy(worldPosition);
  player.root.quaternion.copy(worldRotation);
  player.drive(truck.pose,{progress,side:driverSide,speed,acceleration:engineShift,plantedFoot:true});
  if(!movement||fraction<1)return;
  transit=null;
  if(movement.mounting){
    state.driving=true;
    yaw=truck.root.rotation.y+Math.PI;
    audio.cue('ignition',state.settings.effects);
  }else{
    state.driving=false;
    place(player.root,movement.staging);
    player.root.position.y=positionHeight(player.root);
    player.root.rotation.set(0,truck.root.rotation.y,0);
    cameraMode=0;
    audio.cue(bike()?'mount':'door',state.settings.effects);
  }
  updateRoute(true);
  persist();
}
function recover(onFoot=false) {
  if(transit||action)return;
  if(onFoot&&!state.driving){
    place(player.root,locations.home);
    lift=jump=0;
    cameraSnap=true;
    persist();
    notify('Returned home');
    return;
  }
  const home=locations.truck;
  const anchor=[home,[home[0]-2.5,home[1]+3],[home[0]+3,home[1]+3],[home[0],home[1]+6]]
    .find(([x,z])=>!parkedCollision(x,z,1.3,state.vehicle)&&!blocksVehicle(valley.collision,x,z,Math.PI,currentVehicle(),state.world));
  if(!anchor){notify('Driveway is occupied');return;}
  place(truck.root,anchor);
  truck.root.rotation.y=Math.PI;
  speed=driftAngle=0;
  if(state.fuel<15)state.fuel=15;
  if(state.driving)yaw=0;
  persist();
  notify('Vehicle recovered to the home driveway');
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
  if(action==='property-job'){
    state.community.incident=startIncident();
    state.waypoint={name:'Missing market parcel',position:[...state.community.incident.spot]};
    notify('Check the market. You can request help instead of confronting anyone.');
    show(null);
    persist();
    return;
  }
  if(action==='route-ridge'){
    state.waypoint={name:points.trail.name,position:[...points.trail.position]};
    updateRoute(true);
    show(null);
    persist();
    return;
  }
  if(action==='route-event'){
    state.waypoint={name:points.repair.name,position:[...points.repair.position]};
    updateRoute(true);
    show(null);
    persist();
    return;
  }
  if(action==='route-mission'){
    const objective=current();
    if(objective)chooseWaypoint({name:'Current objective',position:objective.position});
    return;
  }
  if(action==='remove-waypoint'){
    state.waypoint=null;
    updateRoute(true);
    id('map-status').textContent='Waypoint removed.';
    worldMap.render();
    persist();
    return;
  }
  if(action==='help-mira'){
    const result=assist(state,'mira')||'Find Rae at the grocer.';
    if(state.community.contract?.phase==='collect')state.waypoint={name:'Mira’s parcel',position:points.grocer.position};
    else if(state.waypoint?.name.includes('Mira'))state.waypoint=null;
    show(null);
    notify(result);
    persist();
    return;
  }
  if(action==='find-dog'){
    state.waypoint={name:'Find Willow at Meadow Common',position:points.common.position};
    show(null);
    persist();
    notify('Look for Willow near the common.');
    return;
  }
  if(action.startsWith('pet-')&&view==='pet'){
    const pet=state.community.pet, command=action.slice(4);
    if(command==='feed'){
      if(state.community.tools.food>0){
        state.community.tools.food--;
        pet.affection++;
      }else{
        show(null);
        notify('Buy dog food from Creekside Grocer.');
        return;
      }
    }else{
      pet.mode=command;
      if(command==='wait')pet.wait=[...population.wildlife[0].position];
    }
    persist();
    show('pet');
    return;
  }
  if(action==='cast'){
    show(null);
    if(state.world.time<state.community.fishingAt){notify('Give the fish a moment to return.');return;}
    beginAction('fish',.95,()=>{
      fishingTimer=state.world.time||.001;
      notify('Wait for the bobber.');
    },null,[35,points.fishing.position[1]]);
    return;
  }
  if(view==='shop'&&(action.startsWith('farm-')||action.startsWith('seed-')||['refuel','repair'].includes(action))){
    const verb=action.split('-').at(-1);
    const type=action.startsWith('seed-')?'plant':farmTypes[verb]||'refuel';
    show(null);
    let result='';
    beginAction(type,1.39,()=>{result=shopAction(action);persist();},()=>{
      show('shop');
      if(id('shop-result'))id('shop-result').textContent=result;
    },type==='refuel'?vec(truck.root):[21,38]);
    return;
  }
  if(view==='shop'||action.startsWith('vehicle-')){
    const result=shopAction(action);
    if(result){
      persist();
      if(view==='shop'){
        showShop();
        id('shop-result').textContent=result;
      }else{
        show(null);
        notify(result);
      }
      if(action==='collect-parcel'){
        const mira=population.people[0];
        state.waypoint={name:'Deliver to Mira',position:[...mira.at]};
        persist();
      }
      return;
    }
  }
  show(action);
});
document.addEventListener('change',event=>{
  if(event.target.id==='destination'){
    const selected=destinations.find(entry=>entry.id===event.target.value);
    if(selected)chooseWaypoint(selected);
  }
});
document.addEventListener('input',event=>{
  if(event.target.id==='map-search'){
    const search=event.target.value.trim().toLowerCase();
    const select=id('destination');
    select.replaceChildren(new Option('Choose a location',''),...destinations
      .filter(place=>place.name.toLowerCase().includes(search)||place.kind.includes(search))
      .map(place=>new Option(place.name,place.id)));
    return;
  }
  const key=event.target.dataset.volume;
  if(key)state.settings[key]=Number(event.target.value);
  if(event.target.id==='graphics'){
    state.settings.graphics=event.target.value;
    quality();
  }
  if(event.target.id==='time-scale')state.settings.timeScale=Number(event.target.value);
  if(started)persist();
});
const shortcuts={j:'journal',m:'map',q:'ripple',t:'future',i:'inventory',g:'garage',l:'ledger'};
const movementKeys = ['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift','control',' '];
addEventListener('keydown',event=>{
  const key=event.key.toLowerCase();
  if(key==='escape'){
    if(event.repeat)return;
    if(view==='intro')show(null);
    else if(started)show(view?null:'pause');
    else if(view!=='title')show('title');
    return;
  }
  if(view==='map'&&key==='m'&&!event.repeat&&event.target.id!=='map-search'){show(null);return;}
  if(view||!started)return;
  if(transit||action)return;
  if(movementKeys.includes(key))event.preventDefault();
  keys.add(key);
  if(event.repeat)return;
  if(key==='b'&&state.driving&&state.vehicle==='tractor'){
    const tools=implementsByOrder;
    state.community.implement=tools[(tools.indexOf(state.community.implement)+1)%tools.length];
    notify(`Attached ${state.community.implement} · hold F in the field`);
    persist();
  }else if(shortcuts[key])show(shortcuts[key]);
  else if(key==='e'||key==='f')perform(key);
  else if(key==='x'&&!state.driving&&state.community.incident?.phase==='confront'){
    const vector=state.community.incident.spot,p=vec(player.root);
    if(gap(p,vector)<3){
      dodgeTime=.42;
      player.root.rotation.y=Math.atan2(vector[0]-p[0],vector[1]-p[1]);
      if(incidentAction(state.community.incident,'dodge',p,true))audio.cue('mount',state.settings.effects);
    }
  }else if(key==='v')enter();
  else if(key==='r')recover(event.shiftKey);
  else if(key==='h'&&state.driving)audio.cue('horn',state.settings.effects);
  else if((key==='z'||key==='x')&&state.driving){
    const side=key==='z'?1:-1;
    signal=signal===side?0:side;
  }
  else if(key==='c')cameraMode=(cameraMode+1)%(state.driving?3:2);
  else if(key===' '&&!state.driving&&lift<=0)jump=5.1;
});
addEventListener('keyup',event=>keys.delete(event.key.toLowerCase()));
addEventListener('blur',()=>{keys.clear();pointer=null;});
addEventListener('pagehide',persist);
document.addEventListener('visibilitychange',()=>{
  last=performance.now();
  advanceTime(last);
  if(document.hidden){keys.clear();persist();}
});
addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  quality();
  if(view==='map')show('map');
});
renderer.domElement.addEventListener('contextmenu',event=>event.preventDefault());
renderer.domElement.addEventListener('pointerdown',event=>{
  if(view)return;
  const encounter=state.community.incident;
  const p=vec(player.root);
  if(!state.driving&&encounter?.phase==='confront'&&gap(p,encounter.spot)<2.7){
    if(event.button===2){blockHeld=true;return;}
    if(event.button===0){
      beginAction('defend',.48,()=>{
        incidentAction(encounter,'defend',p);
        if(encounter.phase==='recover')notify('The runner gave up the parcel.');
      },null,encounter.spot);
      return;
    }
  }
  if(event.button!==0)return;
  pointer={x:event.clientX,y:event.clientY};
  renderer.domElement.setPointerCapture(event.pointerId);
});
addEventListener('pointermove',event=>{
  if(!pointer)return;
  yaw-=(event.clientX-pointer.x)*.006;
  tilt=THREE.MathUtils.clamp(tilt+(event.clientY-pointer.y)*.004,.19,1.15);
  pointer={x:event.clientX,y:event.clientY};
});
addEventListener('pointerup',()=>{pointer=null;blockHeld=false;});
addEventListener('pointercancel',()=>{pointer=null;blockHeld=false;});
renderer.domElement.addEventListener('wheel',event=>{
  if(view)return;
  event.preventDefault();
  zoom=THREE.MathUtils.clamp(zoom+Math.sign(event.deltaY)*.8,4,14);
},{passive:false});

function move(dt,conditions) {
  const down=(a,b)=>keys.has(a)||keys.has(b);
  if(dt<=0)return {moving:false,running:false};
  const forward=Number(down('w','arrowup'))-Number(down('s','arrowdown'));
  const steer=Number(down('a','arrowleft'))-Number(down('d','arrowright'));
  const running=keys.has('shift')&&state.stamina>0;
  const brake=keys.has(' ');
  const entity=active();
  const p=entity.position;
  const startX=p.x,startZ=p.z;
  if(state.driving){
    const model=currentVehicle();
    const before=speed;
    const paved=isRoad(p.x,p.z,.1)&&!isDirt(p.x,p.z);
    const traction=conditions.traction*(paved?1:state.upgraded?.91:.74);
    const force=state.fuel>0?forward:0;
    const inDrift=Boolean(model.drift&&brake&&Math.abs(speed)>4.2&&Math.abs(steer)>0);
    const trim=inDrift?1.15:brake?7:force?.48:2;
    speed+=force*dt*(Math.sign(speed)&&Math.sign(speed)!==force?15:model.acceleration)*traction;
    speed*=Math.exp(-dt*trim);
    const condition=state.vehicles[state.vehicle].condition;
    speed=THREE.MathUtils.clamp(speed,bike()?-3.1:-5.6,model.max*(.67+condition*.0033));
    const turn=steer*dt*(bike()?1.95:1.59)*traction*Math.min(Math.abs(speed)/2,1)
      *(1-Math.abs(speed)/model.max*.35)*Math.sign(speed);
    const heading=entity.rotation.y+turn;
    const valid=(x,z,rotation=entity.rotation.y)=>!blocksVehicle(valley.collision,x,z,rotation,model,state.world)
      &&![-model.axle,0,model.axle].some(offset=>parkedCollision(x+Math.sin(rotation)*offset,z+Math.cos(rotation)*offset,model.radius,state.vehicle));
    if(valid(p.x,p.z,heading)){entity.rotation.y=heading;yaw+=turn;}
    driftAngle+=(inDrift?-steer*.58-driftAngle:-driftAngle)*Math.min(1,dt*(inDrift?2.4:4.2));
    const vx=Math.sin(entity.rotation.y+driftAngle)*speed*dt;
    const vz=Math.cos(entity.rotation.y+driftAngle)*speed*dt;
    const [x,z]=slide(valid,p.x,p.z,vx,vz);
    if(x===p.x&&z===p.z&&Math.abs(speed)>.3){
      if(Math.abs(speed)>5&&state.world.time-impactAt>.45){
        state.vehicles[state.vehicle].condition=Math.max(0,condition-4);
        impactAt=state.world.time;
        audio.cue('impact',state.settings.effects);
      }
      speed*=.24;
    }else{
      p.x=x;p.z=z;
    }
    p.y=positionHeight(entity);
    const arena=gap([p.x,p.z],points.drift.position)<13;
    if(arena&&Math.abs(driftAngle)>.21&&Math.abs(speed)>5)driftChain+=dt*Math.abs(speed)*Math.abs(driftAngle)*10;
    if(driftChain&&(!arena||Math.abs(driftAngle)<.12)){
      driftScore+=Math.floor(driftChain);
      driftChain=0;
      if(driftScore>=45&&state.world.time>=(state.community.driftAt||0)){
        transaction(state,10,'Quarry drift challenge');
        state.community.driftAt=state.world.time+65;
        notify('Drift challenge complete · +10 credits','complete');
        driftScore=0;
      }
    }
    implementActive=state.vehicle==='tractor'&&keys.has('f')&&containsPlot(p.x,p.z,2.5);
    if(implementActive&&Math.abs(speed)>.42){
      const marks=before!==0&&operateImplement(state,state.community.implement,p.x,p.z,entity.rotation.y);
      if(marks&&effectDelay<=0){
        fxVector.set(-Math.sin(entity.rotation.y),0,-Math.cos(entity.rotation.y));
        fxPoint.set(p.x+fxVector.x*1.65,p.y+.16,p.z+fxVector.z*1.65);
        workFX.emit(fxPoint,'soil',fxVector,1);
        effectDelay=.065;
      }
    }
    state.fuel=Math.max(0,state.fuel-Math.abs(speed)*dt*(state.upgraded?.8:1)*(state.world.road?.85:1)*model.fuelRate);
    steeringInput=steer;
    brakeInput=brake||(forward<0&&speed>0);
    engineShift=THREE.MathUtils.lerp(engineShift,(speed-before)/dt,Math.min(1,dt*7));
  }else{
    const side=-steer;
    if(seatedBench&&(side||forward)){
      seatedBench=false;
      place(player.root,[bench[0],bench[1]+.66]);
    }
    const crouch=keys.has('control');
    const scale=(crouch?1.62:state.carry?3.2:running?6.6:3.75)*dt/(Math.hypot(forward,side)||1);
    const dx=(Math.cos(yaw)*side-Math.sin(yaw)*forward)*scale-(dodgeTime>0?Math.sin(entity.rotation.y)*dt*3.5:0);
    const dz=(-Math.sin(yaw)*side-Math.cos(yaw)*forward)*scale-(dodgeTime>0?Math.cos(entity.rotation.y)*dt*3.5:0);
    dodgeTime=Math.max(0,dodgeTime-dt);
    const valid=(x,z)=>!valley.collision(x,z,.34,state.world)&&!parkedCollision(x,z,.34);
    [p.x,p.z]=slide(valid,p.x,p.z,dx,dz);
    if(dx||dz){
      const heading=Math.atan2(dx,dz);
      entity.rotation.y+=Math.atan2(Math.sin(heading-entity.rotation.y),Math.cos(heading-entity.rotation.y))*Math.min(1,dt*15);
    }
    if(jump||lift){
      lift=Math.max(0,lift+jump*dt);
      jump=lift>0?jump-dt*15:0;
    }
    p.y=lift+positionHeight(entity);
    const pace=Math.hypot(startX-p.x,startZ-p.z)/dt;
    state.stamina=THREE.MathUtils.clamp(state.stamina+dt*(running&&pace>4?-10.5:7.5),0,100);
    locomotion={speed:pace,crouch};
    steeringInput=0;
    brakeInput=false;
    implementActive=false;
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
  const range=zoom+(state.driving?cameraMode===1?7:bike()?.8:2:cameraMode?3:0);
  desired.set(pos.x+Math.sin(yaw)*Math.cos(tilt)*range,pos.y+1.3+Math.sin(tilt)*range,pos.z+Math.cos(yaw)*Math.cos(tilt)*range);
  if(state.driving&&cameraMode===2){
    const angle=truck.root.rotation.y;
    desired.set(pos.x+Math.sin(angle)*(bike()?.55:1.5),bike()?1.62:1.82,pos.z+Math.cos(angle)*(bike()?.55:1.5));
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
  const hours=hour(world);
  const twilight=hours>=5&&hours<8||hours>17&&hours<20;
  const orbit=(hours-6)/24*Math.PI*2;
  const center=active().position;
  sunDisk.position.set(center.x+Math.cos(orbit)*112,Math.sin(orbit)*86,center.z-40);
  moon.position.set(center.x-Math.cos(orbit)*112,-Math.sin(orbit)*86,center.z-42);
  sunDisk.visible=!isNight(world);
  moon.visible=isNight(world);
  stars.visible=isNight(world);
  stars.position.set(center.x,0,center.z);
  stars.material.opacity=Math.min(.9,Math.abs(Math.sin(orbit))*(conditions.sun+.1));
  sky.copy(night).lerp(twilight?dawn:clear,Math.min(1,sunlightAmount*1.9+(twilight?.65:.10)));
  sky.lerp(cloud,(1-conditions.sun)*.66);
  scene.fog.color.copy(sky);
  scene.fog.density=conditions.name==='Fog'?.033:conditions.rain>.5?.019:.008;
  const flash=conditions.name==='Storm'&&visualTime%16.8<.09;
  sun.intensity=.45+(twilight?.78:0)+sunlightAmount*conditions.sun*2.5+(flash?1.8:0);
  const winter=season(world).name==='Winter';
  ambient.color.setHex(isNight(world)?0xa4bddb:winter?0xe5f2ff:0xfff1dd);
  ambient.groundColor.setHex(isNight(world)?0x38434c:0x747969);
  ambient.intensity=(isNight(world)?.52:1.10)+sunlightAmount*1.15+(twilight?.32:0);
  sun.color.setHex(winter?0xe2ebff:twilight?0xffcf95:0xffe9c9);
  const focus=active().position;
  updateSky(world,conditions,visualTime,focus,isNight(world));
  sun.target.position.set(focus.x,0,focus.z);
  scout.set(-36*Math.cos(hour(world)/24*Math.PI*2),24+sunlightAmount*32,24);
  sun.position.copy(sun.target.position).add(scout);
  const snow=conditions.name==='Snow';
  rain.visible=conditions.rain>.5&&!snow;
  snowFlakes.visible=snow;
  const activeParticles=state.settings.graphics==='low'?88:260;
  rainGeometry.setDrawRange(0,activeParticles*2);
  rain.material.opacity=snow?.69:.46;
  rain.material.color.setHex(snow?0xf1f8ff:0xc7deea);
  if(rain.visible||snowFlakes.visible){
    for(let i=0;i<activeParticles*6;i+=6){
      if(particles[i+1]<=.1 || Math.abs(particles[i]-focus.x)>20 || Math.abs(particles[i+2]-focus.z)>20){
        particles[i]=focus.x+(Math.random()-.5)*32;
        particles[i+1]=3+Math.random()*13;
        particles[i+2]=focus.z+(Math.random()-.5)*32;
      }
      particles[i]+=dt*conditions.wind*3;
      particles[i+1]-=dt*(snow?3.2:17);
      particles[i+3]=particles[i]+.08;
      particles[i+4]=particles[i+1]+(snow?.07:.33);
      particles[i+5]=particles[i+2];
    }
    rainGeometry.attributes.position.needsUpdate=true;
  }
  dustDelay-=dt;
  dust.material.color.setHex(Math.abs(driftAngle)>.2?0xb8bdba:0xcead70);
  if(state.driving&&!view&&Math.abs(speed)>4&&conditions.rain<.5&&dustDelay<=0&&(!isRoad(...vec(truck.root))||Math.abs(driftAngle)>.2)){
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
function updateHud(conditions) {
  const w=state.world,m=missions[state.mission], obj=current();
  const hours=hour(w), minutes=Math.floor((hours%1)*60);
  id('clock').textContent=`Day ${day(w)} · ${String(Math.floor(hours)).padStart(2,'0')}:${String(minutes).padStart(2,'0')}`;
  id('weather').textContent=conditions.name;
  const remaining=seasonRemaining(w);
  id('season').textContent=`${season(w).name} · ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;
  id('credits').textContent=Math.floor(state.money);
  id('xp').textContent=state.community.reputation;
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
  id('cargo').textContent=state.cargo||(state.community.contract?.phase==='deliver'?'Grocery parcel':'No cargo');
  id('condition').textContent='Condition '+state.vehicles[state.vehicle].condition+'%';
  id('drift').hidden=!currentVehicle().drift||!(driftScore||driftChain);
  id('drift').textContent='Drift '+Math.floor(driftScore+driftChain);
  if(!view)updateRoute();
  const nav=id('navigation');
  const navHeading=state.driving?active().rotation.y:yaw+Math.PI;
  const guide=navigationInstruction(route,navHeading);
  nav.hidden=!guide||guide.meters<3;
  if(!guide&&state.waypoint){
    nav.hidden=false;
    nav.textContent='Waypoint · no accessible route';
  }
  if(guide){
    const arrow=Math.abs(guide.turn)>2.3?'↶':guide.turn<-.45?'↱':guide.turn>.45?'↰':'↑';
    nav.textContent=`${arrow} ${guide.direction} · ${guide.meters} m`;
  }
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
    else if(state.community.event&&gap(vec(player.root),points.repair.position)<3)caption='E · Repair the storm-damaged light';
    else if(state.community.incident?.phase==='confront'&&gap(vec(player.root),state.community.incident.spot)<2.7){
      const incident=state.community.incident;
      caption=`${incident.age%2.6>1.05&&incident.age%2.6<1.75?'Incoming · ':''} E Report / Click defend / Right-click block / X dodge · ${Math.round(incident.health)} health / ${Math.round(incident.stamina)} stamina`;
    }else if(state.community.incident?.phase==='recover'&&gap(vec(player.root),state.community.incident.spot)<2.7)caption='E · Pick up the market parcel';
    else if(state.community.incident?.phase==='return'&&gap(vec(player.root),points.grocer.position)<2.75)caption='E · Return the missing parcel';
    else if(seatedBench)caption='E · Stand up';
    else if(action)caption='Working…';
    else if(transit)caption=transit.mounting?'Mounting…':'Dismounting…';
    else if(fishingTimer)caption=state.world.time-fishingTimer>=2?'E · Reel in':'Wait for a bite';
    else if(nearbyInteraction(vec(player.root)))caption='E · '+nearbyInteraction(vec(player.root)).label;
    else if(Object.keys(state.vehicles).some(key=>gap(vec(player.root),vec(vehicleViews[key].root))<3.4))caption='V · Mount or enter vehicle';
    else if(gap(vec(player.root),locations.depot)<2.75)caption='E · Depot services';
    else if(state.scrap&&gap(vec(player.root),locations.recycle)<2.75)caption='E · Recycle scrap';
  }else if(state.vehicle==='tractor'&&containsPlot(...vec(active()),2.8))caption=`F · Lower ${state.community.implement}  /  B · Change attachment`;
  else caption=transit?'Dismounting…':'Space · Brake  /  V · Exit';
  prompt.hidden=!caption;
  prompt.textContent=caption;
  minimap.render();
}

let last=performance.now(), drawFrame=0;
function frame(now){
  requestAnimationFrame(frame);
  const elapsed=(now-last)/1000;
  const dt=Math.min(elapsed,.2);
  last=now;
  advanceTime(now);
  if(!view||view==='intro'||view==='title'||view==='ending')visualTime+=dt;
  if(view==='intro'){
    introTime+=dt;
    if(introTime>12)show(null);
  }
  const forecastWorld=projection?.world;
  const world=forecastWorld||state.world;
  const conditions=climate(world);
  let motion={moving:false,running:false};
  if(started&&!view){
    updateAction(dt);
    const substeps=Math.max(1,Math.ceil(dt/.025));
    if(!transit&&!action){
      for(let i=0;i<substeps;i++){
        const next=move(dt/substeps,conditions);
        motion={moving:motion.moving||next.moving,running:next.running};
      }
    }else locomotion={speed:0,crouch:false};
    autosave+=dt;
    if(autosave>5){persist();autosave=0;}
    worked=Math.max(0,worked-dt);
    if(fishingTimer&&state.world.time-fishingTimer>4.5){
      fishingTimer=0;
      notify('The fish got away.');
    }
    for(const key of ['overlook','trail','fishing']){
      if(!state.community.discovered.includes(key)&&gap(vec(active()),points[key].position)<3){
        state.community.discovered.push(key);
        transaction(state,4,'Exploration · '+points[key].name);
        notify(points[key].name+' discovered · +4 credits');
        persist();
        break;
      }
    }
  }
  const seated=state.driving||transit;
  const blend=transit?THREE.MathUtils.clamp((transit.elapsed-(transit.approach||0))/transit.duration,0,1):0;
  const doors=transit?Math.sin(Math.PI*blend):0;
  const x=truck.root.position.x,z=truck.root.position.z;
  const s=Math.sin(truck.root.rotation.y)*.65,c=Math.cos(truck.root.rotation.y)*.65;
  const grade=Math.atan2(groundHeight(x+s,z+c,world)-groundHeight(x-s,z-c,world),1.3);
  truck.animate(view&&view!=='intro'?0:dt,state.driving&&!transit?speed:0,seated?steeringInput:0,brakeInput,
    Boolean(state.cargo),visualTime,isNight(world),{occupied:Boolean(seated),doorOpen:doors,grade,signal,road:isRoad(x,z),implement:implementActive,implementKind:state.community.implement});
  updateDriver(dt);
  for(const key of Object.keys(state.vehicles)){
    vehicleViews[key].root.visible=key===state.vehicle||gap(vec(active()),vec(vehicleViews[key].root))<55;
  }
  if(isRigQA){
    window.terraRigSample={
      vehicle:state.vehicle,driving:state.driving,phase:transit?(transit.mounting?'mounting':'dismounting'):'ready',
      speed,lean:truck.chassis.rotation.z,wheels:truck.wheels,yaw,lamps:valley.lampsLit,
      action:action?.type??null,progress:action?.progress??0,transitProgress:blend,
      people:population.people.filter(person=>person.model?.root.visible).length,
      weather:conditions.name,season:season(world).name,clock:state.world.time,seasonClock:state.world.seasonTime,
      fieldCells:state.community.plot.tilled.length,
      handErrors:player.frame.hands.map((hand,index)=>hand.distanceTo(truck.pose.hands[index])),
      footErrors:player.frame.feet.map((foot,index)=>foot.distanceTo(truck.pose.feet[index])),
      hip:player.frame.hips.toArray(),seat:truck.pose.hip.toArray()
    };
  }
  effectDelay-=dt;
  if(!view&&effectDelay<=0&&started){
    if(action?.type==='water'&&action.progress>.24&&action.progress<.88){
      fxPoint.copy(player.frame.hands[1]).add(fxVector.set(0,-.06,.21));
      player.root.localToWorld(fxPoint);
      fxVector.set(Math.sin(player.root.rotation.y),0,Math.cos(player.root.rotation.y));
      for(let i=0;i<3;i++)workFX.emit(fxPoint,'water',fxVector,.46);
      effectDelay=.055;
    }else if(state.driving){
      fxVector.set(-Math.sin(truck.root.rotation.y),0,-Math.cos(truck.root.rotation.y));
      fxPoint.copy(truck.root.position).addScaledVector(fxVector,bike()?.76:1.38);
      if(conditions.rain>.5&&Math.abs(speed)>2){
        fxPoint.y+=.16;
        for(let i=0;i<4;i++)workFX.emit(fxPoint,'spray',fxVector,1.1);
        effectDelay=.048;
      }else if(bike()){
        fxPoint.y+=.39;
        workFX.emit(fxPoint,'exhaust',fxVector,.53);
        effectDelay=.16;
      }
    }
  }
  workFX.update(view?0:dt,world);
  if(player.footfalls!==lastFootfall){
    audio.step(!isDirt(...vec(player.root))&&isRoad(...vec(player.root))?'road':conditions.rain>.5?'wet': 'grass',state.settings.effects);
    lastFootfall=player.footfalls;
  }
  const obj=current();
  valley.marker.visible=Boolean(obj);
  if(obj)valley.marker.position.set(obj.position[0],.17+Math.sin(visualTime*3)*.08,obj.position[1]);
  valley.update(state,world,visualTime,conditions,isNight(world),projection?.community,vec(active()));
  population.update(state,vec(active()),visualTime,conditions);
  const encounter=state.community.incident;
  if(encounter){
    if(!view){
      const phase=encounter.phase;
      const nearby=gap(vec(active()),encounter.spot)<32;
      if(nearby||phase!=='chase')stepIncident(encounter,dt,vec(player.root),blockHeld||dodgeTime>0);
      if(state.waypoint?.name==='Missing market parcel'&&gap(state.waypoint.position,encounter.spot)>1.8){
        state.waypoint.position=[...encounter.spot];
      }
      if(phase!=='recover'&&encounter.phase==='recover'){
        state.waypoint={name:'Pick up the market parcel',position:[...encounter.spot]};
      }
    }
    const [x,z]=encounter.spot;
    const y=groundHeight(x,z,world);
    runner.root.visible=['chase','confront'].includes(encounter.phase);
    missingParcel.visible=encounter.phase==='recover';
    if(runner.root.visible){
      runner.root.position.set(x,y,z);
      const p=vec(player.root);
      runner.root.rotation.y=encounter.phase==='chase'?encounter.heading||0:Math.atan2(p[0]-x,p[1]-z);
      const cooldown=encounter.age%2.6;
      runner.animate({dt,time:visualTime,speed:encounter.phase==='chase'?2.1:0,
        holding:encounter.phase==='chase',
        action:encounter.phase==='confront'&&cooldown>1.05&&cooldown<2.0?{type:'defend',progress:(cooldown-1.05)/.95}:null});
    }
    if(missingParcel.visible)missingParcel.position.set(x,y+.12,z);
  }else{
    runner.root.visible=false;
    missingParcel.visible=false;
  }
  atmosphere(world,conditions,dt);
  placeCamera(dt);
  audio.update({speed,driving:state.driving,moving:motion.moving,indoors:Boolean(view),weather:conditions,settings:state.settings,vehicle:state.vehicle,river:Math.abs(active().position.x-35)<8,night:isNight(world)});
  hudTimer+=dt;
  if(started&&hudTimer>.10){updateHud(climate(state.world));hudTimer=0;}
  if(!view&&toastTimer>0){
    toastTimer-=dt;
    if(toastTimer<=0)id('toast').hidden=true;
  }
  if(renderer.shadowMap.enabled&&drawFrame++%(state.settings.graphics==='ultra'?1:2)===0)renderer.shadowMap.needsUpdate=true;
  renderer.render(scene,camera);
}
restore(state);
quality();
show('title');
requestAnimationFrame(frame);
