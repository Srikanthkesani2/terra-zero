import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createGameplayClock } from '../src/systems/GameplayClock.js';
import { bendJoint } from '../src/systems/PoseMath.js';
import { operateImplement, putSeedInHopper, cells } from '../src/systems/FieldSystem.js';
import { buySeed } from '../src/systems/CommunitySystem.js';
import { loadGame, newGame } from '../src/systems/SaveSystem.js';
import { climate, simulate } from '../src/systems/RippleEngine.js';
import { isNight, season } from '../src/systems/SeasonSystem.js';
import { incidentAction, startIncident, stepIncident } from '../src/systems/IncidentSystem.js';
import { groundHeight } from '../src/systems/CollisionSystem.js';

test('long foreground frames count in full and paused intervals do not count',()=>{
  const clock=createGameplayClock(0);
  const state=newGame();
  const sample=(now,active,speed=1)=>simulate(state,clock.sample(now,active,speed));
  sample(2000,true);
  sample(31000,true);
  sample(302000,false);
  assert.equal(state.world.time,300);
  assert.equal(state.world.seasonTime,300);
  assert.equal(isNight(state.world),true);
  assert.equal(season(state.world).name,'Summer');
  sample(409000,true,12);
  assert.equal(state.world.time,300);
  state.world.seasonTime=550;
  sample(434000,true,12);
  assert.equal(state.world.time,600);
  assert.equal(state.world.seasonTime,850);
  assert.equal(isNight(state.world),false);
  assert.equal(season(state.world).name,'Monsoon');
  state.world.time=76;
  assert.equal(climate(state.world).name,'Rain');
});

test('the joint solver preserves limb length and limits unreachable contacts',()=>{
  const origin=new Vector3(), target=new Vector3(.26,.13,.20), elbow=new Vector3(), tip=new Vector3();
  const pole=new Vector3(0,-1,0);
  bendJoint(origin,target,pole,.31,.29,elbow,tip);
  assert.ok(tip.distanceTo(target)<1e-9);
  assert.ok(Math.abs(elbow.length()-.31)<1e-9);
  assert.ok(Math.abs(elbow.distanceTo(tip)-.29)<1e-9);
  bendJoint(origin,new Vector3(5,0,0),pole,.31,.29,elbow,tip);
  assert.ok(tip.length()<.6);
  assert.ok(Math.abs(elbow.length()-.31)<1e-9);
  bendJoint(origin,origin,pole,.31,.29,elbow,tip);
  assert.ok(Number.isFinite(elbow.x)&&tip.length()>.02);
});

test('tractor tools alter only reached strips and harvesting cannot duplicate yield',()=>{
  const state=newGame(), community=state.community, plot=community.plot;
  const first=cells[0];
  assert.equal(operateImplement(state,'plough',0,0,0),0);
  operateImplement(state,'plough',first.x,first.z+1.64,0);
  assert.deepEqual(plot.tilled,[0]);
  assert.equal(plot.prepared,false);
  for(const {x,z} of cells.slice(1,5))operateImplement(state,'plough',x,z+1.64,0);
  assert.equal(plot.prepared,true);
  assert.equal(plot.tilled.length,5);
  assert.equal(buySeed(state,'wheat'),true);
  assert.match(putSeedInHopper(state,'wheat'),/loaded/);
  assert.equal(community.seedStock.wheat,0);
  for(const {x,z} of cells.slice(0,5))operateImplement(state,'seeder',x,z+1.64,0);
  assert.equal(plot.crop,'wheat');
  assert.equal(plot.sown.length,5);
  assert.equal(community.hopper,null);
  assert.equal(operateImplement(state,'harvester',first.x,first.z+1.64,0),0);
  plot.growth=100;
  operateImplement(state,'harvester',first.x,first.z+1.64,0);
  const quantity=community.produce.wheat;
  assert.equal(operateImplement(state,'harvester',first.x,first.z+1.64,0),0);
  assert.equal(community.produce.wheat,quantity);
  for(const {x,z} of cells.slice(1,5))operateImplement(state,'harvester',x,z+1.64,0);
  assert.equal(community.produce.wheat,6);
  assert.equal(community.plot.crop,null);
});
test('v2 field progress migrates to physical cultivated and planted strips',()=>{
  const before=newGame();
  before.community.plot={prepared:true,crop:'rice',growth:32,moisture:59,fertilizer:false};
  const migrated=loadGame({getItem:()=>JSON.stringify(before)});
  assert.equal(migrated.community.plot.tilled.length,15);
  assert.equal(migrated.community.plot.sown.length,15);
  assert.equal(migrated.community.plot.growth,32);
  assert.equal(migrated.community.plot.moisture,59);
});
test('vehicles follow both raised terrain and a traversable bridge ramp',()=>{
  const w=newGame().world;
  assert.equal(groundHeight(30,0,w),0);
  assert.equal(groundHeight(34,0,w),0);
  w.road=true;
  assert.equal(groundHeight(34,0,w),.14);
  assert.ok(groundHeight(30.6,0,w)>0 &&groundHeight(30.6,0,w)<.14);
  assert.ok(groundHeight(94,76,w)>1);
});


test('the market encounter can resolve through reporting or through time-limited defense',()=>{
  const peaceful=startIncident();
  stepIncident(peaceful,4.5,[-20,-20],false);
  assert.ok(peaceful.distance>0);
  assert.equal(incidentAction(peaceful,'report',[-20,-20]),false);
  assert.equal(incidentAction(peaceful,'report',peaceful.spot),true);
  assert.equal(peaceful.phase,'recover');
  assert.equal(incidentAction(peaceful,'recover',peaceful.spot),true);
  assert.equal(peaceful.phase,'return');
  const defensive=startIncident();
  defensive.phase='confront';
  stepIncident(defensive,1.76,defensive.spot,true);
  assert.equal(defensive.health,98);
  assert.equal(incidentAction(defensive,'defend',defensive.spot),true);
  assert.equal(incidentAction(defensive,'defend',defensive.spot),false);
  stepIncident(defensive,.5,defensive.spot,true);
  assert.equal(incidentAction(defensive,'defend',defensive.spot),true);
  stepIncident(defensive,.5,defensive.spot,true);
  assert.equal(incidentAction(defensive,'defend',defensive.spot),true);
  assert.equal(defensive.phase,'recover');
});
