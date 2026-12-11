import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCollision, blocksVehicle, slide } from '../src/systems/CollisionSystem.js';
import { findRoute } from '../src/systems/NavigationSystem.js';
import { day, hour, climate, simulate } from '../src/systems/RippleEngine.js';
import { isNight, season, seasonRemaining } from '../src/systems/SeasonSystem.js';
import { acquire, models } from '../src/systems/VehicleSystem.js';
import { assist, discount, farmAction, sellProduce, shopOpen } from '../src/systems/CommunitySystem.js';
import { loadGame, newGame } from '../src/systems/SaveSystem.js';

test('driving routes use valid crossings and unlock the shorter future route after bridge construction',()=>{
  const {blocks}=makeCollision();
  const plan=(start,goal,road,driving=true)=>findRoute(start,goal,{blocks,world:{road},driving});
  const west=[24,-38], north=[44,-37];
  const crossing=plan(west,north,false).filter(([x])=>x>=32&&x<=38);
  assert.ok(crossing.length>0);
  assert.ok(crossing.every(([,z])=>Math.abs(z+49)<2));
  assert.equal(plan([25,0],[47,0],false),null);
  assert.ok(plan([25,0],[47,0],true).some(([x,z])=>x===34&&z===0));
  const walked=plan([27,49],[46,49],false,false).filter(([x])=>x>=32&&x<=38);
  const driven=plan([27,49],[46,49],false,true).filter(([x])=>x>=32&&x<=38);
  assert.ok(walked.every(([,z])=>Math.abs(z-49)<2)&&walked.length);
  assert.ok(driven.every(([,z])=>Math.abs(z-67)<2)&&driven.length);
});

test('spatial collision finds small trunks, protects riverbanks and tests the full vehicle body',()=>{
  const {add,blocks}=makeCollision(), world={road:false};
  add(1,4,.18,.18);
  assert.equal(blocks(1,4.25,.35,world),true);
  add(9,9,2,3);
  assert.equal(blocks(6.3,9,.34,world),false);
  assert.equal(blocksVehicle(blocks,6.3,9,Math.PI/2,models.truck,world),true);
  assert.deepEqual(slide((x,z)=>!blocks(x,z,.34,world),6.3,9,.9,1),[6.3,10]);
  assert.equal(blocksVehicle(blocks,33,4,Math.PI/2,models.truck,world),true);
  assert.equal(blocksVehicle(blocks,33,-49,Math.PI/2,models.truck,world),false);
  assert.equal(blocksVehicle(blocks,33,-47,Math.PI/2,models.truck,world),true);
});

test('day lasts five minutes, the night ends at ten, and the seasonal clock is independent',()=>{
  assert.equal(hour({time:0}),6);
  assert.equal(isNight({time:299.99}),false);
  assert.equal(isNight({time:300}),true);
  assert.equal(hour({time:300}),18);
  assert.equal(isNight({time:599.99}),true);
  assert.equal(isNight({time:600}),false);
  assert.equal(day({time:600}),2);
  assert.deepEqual([0,300,600,900,1200].map(seasonTime=>season({time:0,seasonTime}).name),
    ['Spring','Summer','Monsoon','Winter','Spring']);
  assert.equal(seasonRemaining({time:0,seasonTime:850}),50);
  assert.ok(climate({time:0,seasonTime:650}).traction<1);
  assert.equal(shopOpen(20.5),true);
  assert.equal(shopOpen(22),false);
});

test('a delivery earns money and reputation once, then discounts and vehicle access can be earned',()=>{
  const state=newGame();
  assert.equal(state.vehicle,'bike');
  assert.equal(acquire(state,'scooter'),'Requires 3 reputation.');
  assist(state,'mira');
  assist(state,'rae');
  assist(state,'mira');
  assert.equal(state.money,36);
  assert.equal(state.community.reputation,3);
  assist(state,'mira');
  assert.equal(state.money,36);
  assert.ok(acquire(state,'scooter').includes('purchased'));
  assert.equal(state.money,2);
  assert.equal(acquire(state,'truck',true),'You need more credits.');
  state.community.reputation=12;
  assert.equal(discount(state,10),8);
});

test('farming uses paid seeds, watering and seasonal growth, then credits a finite harvest',()=>{
  const dry=newGame();
  farmAction(dry,'prepare');
  farmAction(dry,'plant','rice');
  assert.equal(dry.money,14);
  const wet=structuredClone(dry);
  farmAction(wet,'water');
  for(let i=0;i<45;i++){simulate(dry,1);simulate(wet,1);}
  assert.ok(wet.community.plot.growth>dry.community.plot.growth);
  assert.equal(farmAction(dry,'harvest'),'That task is unavailable at the current growth stage.');
  for(let i=0;i<160;i++){
    if(wet.community.plot.moisture<65)farmAction(wet,'water');
    simulate(wet,1);
  }
  farmAction(wet,'harvest');
  assert.equal(wet.community.produce.rice,7);
  assert.match(sellProduce(wet),/28 credits/);
  assert.equal(wet.money,42);
  assert.match(sellProduce(wet),/no produce/);
});

test('v1 saves preserve campaign, pickup and time on migration to the expanded world',()=>{
  const old=newGame();
  old.version=1;
  delete old.vehicle;
  delete old.vehicles;
  delete old.community;
  delete old.world.seasonTime;
  Object.assign(old,{money:51,mission:2,step:3,truck:[8,24],fuel:45,cargo:'pump components'});
  old.world.time=135;
  const stored=loadGame({getItem:()=>JSON.stringify(old)});
  assert.equal(stored.version,2);
  assert.equal(stored.money,51);
  assert.equal(stored.mission,2);
  assert.equal(stored.step,3);
  assert.equal(stored.world.time,900);
  assert.equal(stored.vehicle,'truck');
  assert.deepEqual(stored.vehicles.truck.position,[8,24]);
  assert.equal(stored.vehicles.truck.fuel,45);
  assert.equal(stored.cargo,'pump components');
});
