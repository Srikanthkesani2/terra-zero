import { transaction } from './CommunitySystem.js';
import { heavyCargo, models } from './VehicleSystem.js';

export const locations = {
  home: [-12, 20.5], truck: [-7, 18], depot: [-7, 12], recycle: [-15, 29],
  garden: [-19, 13], pump: [12, 13], farm: [19, 24], market: [18, -11],
  bridge: [28, 0], power: [41, -15], park: [46, 15],
};
export const litter = [[-15, 24], [-18, 26], [-11, 27], [-19, 31]];
const work = (where, label, tool = 'f') => ({ type: 'work', where, label, key: tool });
const haul = (where, item, cost, source = 'depot') => [
  { type: 'take', where: source, label: `Pick up ${item} · ${cost} cr`, item, cost },
  { type: 'load', label: `Load ${item} onto your vehicle`, item },
  { type: 'unload', where, label: `Park nearby and unload ${item}`, item },
  { type: 'deliver', where, label: `Carry ${item} to the work marker`, item },
];
export const missions = [
  { title: 'The first small step', reward: 20, steps: [{ type: 'recycle', label: 'Pick up litter and take it to recycling' }] },
  { title: 'Plant the future', reward: 24, steps: [...haul('garden', 'garden supplies', 16),
    work('garden', 'Turn the soil'), work('garden', 'Sow the garden'), work('garden', 'Water the seedlings')] },
  { title: 'Restore the water', reward: 30, steps: [...haul('pump', 'pump components', 22),
    work('pump', 'Fit the intake pipe'), work('pump', 'Connect the outlet pipe'), work('pump', 'Prime the pump')] },
  { title: 'Establish agriculture', reward: 28, steps: [...haul('farm', 'crop seed', 18),
    work('farm', 'Prepare the crop rows'), work('farm', 'Plant the crop seed'), work('farm', 'Open the irrigation channel'),
    { ...work('farm', 'Harvest ripe produce', 'e'), type: 'harvest' },
    {type:'load',label:'Load fresh produce onto your vehicle',item:'produce'},
    {type:'unload',where:'market',label:'Park near the market and unload the produce',item:'produce'},
    {type:'deliver',where:'market',label:'Carry produce to the temporary market stall',item:'produce'}] },
  { title: 'Build the local economy', reward: 40, steps: [...haul('market', 'market materials', 30),
    work('market', 'Set the foundation'), work('market', 'Raise the posts'), work('market', 'Fit the roof and open the market')] },
  { title: 'Connect the world', reward: 42, steps: [...haul('bridge', 'bridge materials', 32),
    work('bridge', 'Set the supports'), work('bridge', 'Lay the deck'), work('bridge', 'Secure the railings')] },
  { title: 'Power the future', reward: 45, steps: [...haul('power', 'power equipment', 38),
    work('power', 'Assemble the mounting frame'), {type:'choice',where:'power',label:'Choose solar panels or a wind turbine',choices:['solar','wind']},
    work('power', 'Connect the grid')] },
  { title: 'The world you created', reward: 50, steps: [...haul('park', 'park materials', 36),
    work('park', 'Remove the remaining debris'), {type:'choice',where:'park',label:'Choose a nature reserve or commercial plaza',choices:['reserve','plaza']},
    work('park', 'Open the future district')] },
];

export function objective(state, truck) {
  const step = missions[state.mission]?.steps[state.step];
  if (!step) return null;
  if (step.type === 'recycle') {
    const index = litter.findIndex((_, i) => !state.recycled.includes(i));
    return { ...step, key: 'e', position: state.carry ? locations.recycle : litter[index],
      label: state.carry ? 'Carry litter to the recycling station' : 'Collect litter in the neighbourhood' };
  }
  return { key: 'e', ...step, position: step.type === 'load' ? truck : locations[step.where] };
}

export function interact(state, key, { near, truckNear, choice, litterIndex }) {
  const mission = missions[state.mission];
  const step = mission?.steps[state.step];
  if (!step || !near || key !== (step.key || 'e')) return;
  const w = state.world;
  switch (step.type) {
    case 'recycle':
      if (!state.carry) {
        if (!Number.isInteger(litterIndex) || state.recycled.includes(litterIndex)) return;
        state.carry = 'litter';
        state.litterIndex = litterIndex;
        return 'Litter picked up';
      }
      state.recycled.push(state.litterIndex);
      state.carry = null;
      state.litterIndex = null;
      transaction(state,4,'Recycling');
      w.cleanups++;
      w.pollution -= 9;
      if (state.recycled.length < litter.length) return 'Recycled · +4 credits';
      break;
    case 'take':
      if (state.money < step.cost) return 'Recycle scrap at the depot to earn credits';
      transaction(state,-step.cost,step.item);
      state.carry = step.item;
      break;
    case 'load':
      if (state.carry !== step.item || !truckNear) return;
      if(heavyCargo.has(step.item)&&models[state.vehicle]?.capacity===1)return 'Heavy load · borrow or rent a pickup at Pine & Spoke Motors';
      state.cargo = state.carry;
      state.carry = null;
      break;
    case 'unload':
      if (state.cargo !== step.item || !truckNear) return 'Park within 8 m of the marker and stand beside the truck';
      state.carry = state.cargo;
      state.cargo = null;
      break;
    case 'deliver':
      if (state.carry !== step.item) return;
      state.carry = null;
      if (step.item === 'produce') {
        w.supply += 32;
        w.delivered += 32;
        transaction(state,12,'Market delivery');
      }
      break;
    case 'harvest':
      if (w.crop < 70) return `Crops are growing · ${Math.floor(w.crop)} / 70`;
      w.crop = 0;
      state.carry = 'produce';
      break;
    case 'choice':
      if (!step.choices.includes(choice)) return;
      state.choice = choice;
      break;
    case 'work':
      if (state.mission === 1 && state.step === 5) w.planted = true;
      if (state.mission === 3 && state.step === 5) {
        w.seeded = true;
        w.crop = 8;
      }
      if (state.mission === 3 && state.step === 6) w.fieldIrrigation = true;
      break;
  }
  state.step++;
  if (state.step < mission.steps.length) return 'Progress saved';
  transaction(state,mission.reward,mission.title);
  if(state.community)state.community.reputation+=state.mission===0?1:2;
  state.xp += 20 + state.mission * 5;
  if (state.mission === 1) {
    w.watered = true;
    w.garden = 8;
  }
  if (state.mission === 2) {
    w.irrigation = true;
    w.water = Math.max(w.water, 60);
  }
  if (state.mission === 4) w.market = true;
  if (state.mission === 5) w.road = true;
  if (state.mission === 6) w.power = state.choice;
  if (state.mission === 7) {
    w.park = true;
    w.conservation = state.choice === 'reserve';
  }
  state.choice = null;
  state.mission++;
  state.step = 0;
  return `${mission.title} complete · +${mission.reward} credits`;
}
