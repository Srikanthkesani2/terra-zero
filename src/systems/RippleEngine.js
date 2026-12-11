import { DAY_SECONDS, season } from './SeasonSystem.js';
import { recordTransaction, simulateCommunity } from './CommunitySystem.js';
export const weather = [
  { name: 'Clear', rain: 0, wind: .3, sun: 1, traction: 1 },
  { name: 'Overcast', rain: 0, wind: .55, sun: .55, traction: 1 },
  { name: 'Rain', rain: 1, wind: .65, sun: .3, traction: .69 },
  { name: 'Fog', rain: .15, wind: .15, sun: .45, traction: .86 },
  { name: 'Storm', rain: 1.6, wind: 1, sun: .18, traction: .54 },
];

export const clamp = (value, min = 0, max = 100) => Math.min(max, Math.max(min, value));
export const day = world => Math.floor(world.time / DAY_SECONDS) + 1;
export const hour = world => (6 + world.time / DAY_SECONDS * 24) % 24;
export const sunlight = world => Math.max(0, Math.sin((hour(world) - 6) / 12 * Math.PI));
export const climate = (world, ahead = 0) => {
  const period = Math.floor((world.time + ahead) / 38);
  const current = season(world,ahead).name;
  if(current==='Monsoon')return weather[[2,1,2,4,3][period%5]];
  if(current==='Winter')return period%3===1
    ? { name:'Snow',rain:.24,wind:.5,sun:.4,traction:.65 }
    : weather[period%3===0?3:1];
  if(current==='Summer')return weather[[0,0,1,0,2][period%5]];
  return weather[[0,1,2,0,3,4,1,0,2][period%9]];
};

export function makeWorld() {
  return { time: 0, seasonTime: 0, cleanups: 0, pollution: 59, health: 38, water: 30, soil: 35,
    garden: 0, crop: 0, plantHealth: 100, energy: 0, demand: 0, prosperity: 12,
    infrastructure: 18, supply: 0, delivered: 0, revenue: 0, generated: 0, consumed: 0,
    planted: false, seeded: false, watered: false, irrigation: false, fieldIrrigation: false, market: false,
    road: false, power: '', park: false, conservation: true, homeOpen:false };
}

export function simulate(state, dt) {
  const w = state.world;
  const conditions = climate(w);
  const light = sunlight(w);
  const growingSeason=season(w);
  w.seasonTime=(w.seasonTime??w.time)+dt;
  w.time += dt;
  w.water = clamp(w.water + dt * (conditions.rain * .65 + (w.irrigation ? .65 : 0) - light * .23 * growingSeason.evaporation - (w.seeded ? .27 : 0)));
  w.pollution = clamp(w.pollution + dt * ((w.market ? .055 : 0) + (w.park && !w.conservation ? .19 : 0)
    - (w.power ? .16 : 0) - (w.park && w.conservation ? .24 : 0)));
  w.soil = clamp(w.soil + dt * ((w.water - w.soil) * .014 + (w.watered ? .14 : 0) - w.pollution * .001));
  const target = clamp(100 - w.pollution + (w.planted ? 8 : 0) + (w.park && w.conservation ? 12 : 0));
  w.health += (target - w.health) * Math.min(1, dt * .1);
  w.plantHealth = clamp(w.plantHealth + dt * (w.water < 20 ? -1 : .55));
  const growth = (w.water / 100 + .15) * (w.soil / 100 + .3) * w.plantHealth / 100;
  if (w.watered) w.garden = clamp(w.garden + dt * growth * 3);
  if (w.seeded) w.crop = clamp(w.crop + dt * (w.water < 15 ? -.7 : growth * growingSeason.growth * (w.fieldIrrigation ? 8 : 2.5)));
  w.energy = w.power === 'solar' ? 7 + 26 * light * conditions.sun
    : w.power === 'wind' ? 9 + 21 * conditions.wind : 0;
  w.demand = (w.market ? 8 : 0) + (w.park ? (w.conservation ? 6 : 14) : 0);
  w.generated += dt * w.energy;
  w.consumed += dt * w.demand;
  w.infrastructure = 18 + 12 * Number(w.irrigation) + 14 * Number(w.market) + 24 * Number(w.road)
    + 18 * Number(Boolean(w.power)) + 14 * Number(w.park);
  const sold = w.market ? Math.min(w.supply, dt * (w.road ? 1.1 : .8) * (w.energy >= w.demand ? 1 : .55)) : 0;
  w.supply -= sold;
  const profit = sold * 1.2;
  w.revenue += profit;
  state.money+=profit;
  if(state.community){
    const accumulated=w.revenue-state.community.lastIncome;
    if(accumulated>=5||(accumulated>0&&w.supply===0)){
      recordTransaction(state.community,w.time,accumulated,'Market sales');
      state.community.lastIncome=w.revenue;
    }
  }
  simulateCommunity(state,dt,growingSeason,conditions);
  w.prosperity = clamp(12 + w.delivered * .65 + w.revenue * .35 + (w.park && !w.conservation ? 30 : 0));
}

export function forecast(state, days, conservation = state.world.conservation) {
  const copy = structuredClone(state);
  if (copy.world.park) copy.world.conservation = conservation;
  for (let seconds = 0; seconds < days * DAY_SECONDS; seconds++) simulate(copy, 1);
  return copy;
}

export function ending(state) {
  const w = forecast(state, 7).world;
  const generated = w.generated - state.world.generated;
  const consumed = w.consumed - state.world.consumed;
  if (w.health >= 72 && w.water >= 45 && generated >= consumed && w.prosperity >= 30) return 'Sustainable Future';
  if (w.prosperity >= 58) return 'Industrial Prosperity';
  return 'Fragile Progress';
}
