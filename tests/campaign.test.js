import { acquire, heavyCargo } from '../src/systems/VehicleSystem.js';
import { DAY_SECONDS } from '../src/systems/SeasonSystem.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { interact, litter, missions, objective, locations } from '../src/systems/MissionSystem.js';
import { climate, ending, forecast, simulate } from '../src/systems/RippleEngine.js';
import { loadGame, newGame, saveGame } from '../src/systems/SaveSystem.js';

const nearby = {near:true,truckNear:true};

function campaign(power,landUse) {
  const state = newGame();
  for (const [index] of litter.entries()) {
    const objectiveBefore = objective(state,locations.truck);
    assert.equal(objectiveBefore.key,'e');
    assert.ok(interact(state,'e',{...nearby,litterIndex:index}));
    assert.equal(state.carry,'litter');
    assert.deepEqual(objective(state,locations.truck).position,locations.recycle);
    assert.ok(interact(state,'e',nearby));
  }
  assert.equal(state.money,56);
  assert.equal(state.world.pollution,23);
  while (state.mission<missions.length) {
    const id = state.mission;
    const step = missions[id].steps[state.step];
    const before = state.step;
    if(heavyCargo.has(step.item)&&step.type==='load'&&state.vehicle==='bike'){
      assert.match(interact(state,'e',nearby),/Heavy load/);
      assert.match(acquire(state,'truck',true),/rented/);
      state.vehicle='truck';
    }
    assert.equal(interact(state,step.key||'e',{...nearby,near:false}),undefined);
    if(step.type==='take') assert.ok(state.money>=step.cost,'standard play can afford all deliveries');
    if(step.type==='load'||step.type==='unload'){
      interact(state,'e',{...nearby,truckNear:false});
      assert.equal(state.step,before);
    }
    if(step.type==='harvest'){
      assert.match(interact(state,'e',nearby),/growing/);
      assert.equal(state.step,before);
      for(let i=0;i<90;i++)simulate(state,1);
      assert.ok(state.world.crop>=70);
    }
    const choice=id===6?power:landUse;
    assert.ok(interact(state,step.key||'e',{...nearby,choice}));
    assert.ok(state.step===before+1||state.mission===id+1);
    assert.ok(state.money>=0);
  }
  return state;
}

test('all eight projects progress through cargo, construction and the reserve ending',()=>{
  const state=campaign('wind','reserve');
  assert.equal(state.carry,null);
  assert.equal(state.cargo,null);
  assert.equal(state.world.delivered,32);
  assert.equal(state.world.road,true);
  assert.equal(ending(state),'Sustainable Future');
  assert.equal(state.xp,300);
});
test('commercial and fragile outcomes are attainable',()=>{
  assert.equal(ending(campaign('solar','plaza')),'Industrial Prosperity');
  const state=campaign('solar','reserve');
  assert.equal(ending(state),'Fragile Progress');
});
test('forecast advances the same rules without mutating the original or implicitly building projects',()=>{
  const state=campaign('wind','reserve');
  const before=structuredClone(state);
  const future=forecast(state,7,false);
  assert.deepEqual(state,before);
  assert.equal(future.world.time-before.world.time,7*DAY_SECONDS);
  assert.ok(future.money>before.money);
  assert.ok(future.world.pollution>before.world.pollution);
  assert.equal(forecast(newGame(),30).world.market,false);
});
test('weather changes traction and rain replenishes water',()=>{
  const state=newGame();
  state.world.time=76;
  const before=state.world.water;
  assert.equal(climate(state.world).name,'Rain');
  assert.ok(climate(state.world).traction<1);
  simulate(state,5);
  assert.ok(state.world.water>before);
});
test('saves round-trip cargo and locations and reject corrupt or unknown versions',()=>{
  let stored;
  const storage={setItem:(_,value)=>{stored=value;},getItem:()=>stored};
  const state=newGame();
  state.player=[1,2];
  state.carry='litter';
  state.litterIndex=2;
  assert.equal(saveGame(state,storage),true);
  assert.deepEqual(loadGame(storage),state);
  stored='{oops';
  assert.equal(loadGame(storage),null);
  stored=JSON.stringify({...state,version:17});
  assert.equal(loadGame(storage),null);
  stored=JSON.stringify({...state,step:17});
  assert.equal(loadGame(storage),null);
});
