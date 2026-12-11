import { makeCommunity } from './CommunitySystem.js';
import { models,newVehicle } from './VehicleSystem.js';
import { DAY_SECONDS } from './SeasonSystem.js';
import { makeWorld } from './RippleEngine.js';
import { locations, missions } from './MissionSystem.js';

const slot = 'terra-zero-save';
export const defaultSettings = { graphics: 'high', timeScale: 1, music: .3, effects: .55, ambience: .4 };
export function newGame() {
  return { version: 2, stamina:100, vehicle: 'bike', vehicles: {bike:newVehicle('bike')}, waypoint: null, community:makeCommunity(), money: 20, xp: 0, mission: 0, step: 0, recycled: [],
    litterIndex: null, carry: null, cargo: null, choice: null, player: [...locations.home],
    truck: [...locations.truck], heading: Math.PI, cameraYaw: 2.56, driving: false,
    fuel: 100, upgraded: false, scrap: false, world: makeWorld(), settings: { ...defaultSettings } };
}
export function saveGame(state, storage = globalThis.localStorage) {
  try { storage.setItem(slot, JSON.stringify(state)); return true; }
  catch { return false; }
}
export function loadGame(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage.getItem(slot));
    if (![1,2].includes(saved?.version) || !Number.isInteger(saved.mission) || saved.mission < 0 ||
      saved.mission > missions.length || !Number.isInteger(saved.step) || saved.step < 0 ||
      saved.step >= (missions[saved.mission]?.steps.length ?? 1) || !Number.isFinite(saved.money) ||
      !Number.isFinite(saved.world?.time) || saved.world.time < 0 ||
      ![saved.player, saved.truck].every(pos => pos?.length === 2 && pos.every(Number.isFinite))) return null;
    const defaults = newGame();
    if(saved.version===1){
      saved.version=2;
      saved.vehicle='truck';
      saved.vehicles={bike:newVehicle('bike'),truck:{...newVehicle('truck',saved.truck),
        heading:Number.isFinite(saved.heading)?saved.heading:Math.PI,fuel:Number.isFinite(saved.fuel)?saved.fuel:100}};
      saved.community={...defaults.community,lastIncome:saved.world.revenue||0};
      saved.world.time*=DAY_SECONDS/90;
      saved.world.seasonTime=saved.world.time;
    }
    if(!models[saved.vehicle]||!saved.vehicles?.[saved.vehicle])return null;
    for(const [id,vehicle] of Object.entries(saved.vehicles)){
      if(!Object.hasOwn(models,id)||!Array.isArray(vehicle?.position)||vehicle.position.length!==2||
        !vehicle.position.every(Number.isFinite)||!['heading','fuel','condition'].every(key=>Number.isFinite(vehicle[key])))return null;
    }
    if(!Array.isArray(saved.recycled)||!Number.isFinite(saved.heading)||!Number.isFinite(saved.fuel))return null;
    if(![1,4,12].includes(saved.settings?.timeScale))saved.settings={...saved.settings,timeScale:1};
    return { ...defaults, ...saved, community:{...defaults.community,...saved.community,plot:{...defaults.community.plot,...saved.community?.plot,
        tilled:saved.community?.plot?.tilled??(saved.community?.plot?.prepared?Array.from({length:15},(_,i)=>i):[]),
        sown:saved.community?.plot?.sown??(saved.community?.plot?.crop?Array.from({length:15},(_,i)=>i):[])}}, world: { ...defaults.world, ...saved.world },
      settings: { ...defaultSettings, ...saved.settings } };
  } catch { return null; }
}
