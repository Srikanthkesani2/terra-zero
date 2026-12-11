export const residents = [
  { id:'mira', name:'Mira', role:'Neighbour', home:[-18,21], work:[-27,40], color:0x975446 },
  { id:'jo', name:'Jo', role:'Farmer', home:[12,34], work:[17,30], color:0x879451 },
  { id:'rae', name:'Rae', role:'Shopkeeper', home:[8,-15], work:[11,-13], color:0x527b86 },
  { id:'sol', name:'Sol', role:'Mechanic', home:[22,-50], work:[20,-47], color:0xaf743a },
  { id:'bea', name:'Bea', role:'Jogger', home:[-28,37], work:[-35,41], color:0xa4688a },
  { id:'ilan', name:'Ilan', role:'Ranger', home:[56,-64], work:[57,-68], color:0x627854 },
  { id:'nim', name:'Nim', role:'Groundskeeper', home:[-38,42], work:[-30,42], color:0x6d876a },
];
export const crops = {
  wheat:{name:'Wheat', cost:5, duration:70, water:35, yield:6, price:3, season:'Spring', color:0xc8ab52},
  rice:{name:'Rice', cost:6, duration:75, water:66, yield:7, price:4, season:'Monsoon', color:0x81a650},
  corn:{name:'Corn', cost:8, duration:85, water:49, yield:8, price:4, season:'Summer', color:0xc4b752},
  tomato:{name:'Tomatoes', cost:7, duration:65, water:53, yield:6, price:5, season:'Summer', color:0xc55847},
  potato:{name:'Potatoes', cost:6, duration:63, water:45, yield:7, price:4, season:'Winter', color:0xb29260},
  greens:{name:'Seasonal greens', cost:4, duration:50, water:39, yield:5, price:4, season:'Spring', color:0x6caa69},
};
export const makePlot=()=>({prepared:false,crop:null,growth:0,moisture:38,fertilizer:false,tilled:[],sown:[],harvested:[]});
const allCells=()=>Array.from({length:15},(_,i)=>i);
export function makeCommunity() {
  return { reputation:0, helped:0, contract:null, cooldown:0, ledger:[], lastIncome:0, discovered:[],
    pet:null, fishingAt:0, event:null, incident:null, lastRepair:-400, livestock:{}, produce:{},
    plot:makePlot(),tools:{fertilizer:0},seedStock:{},hopper:null,implement:'plough' };
}
export function transaction(state, amount, label) {
  const c=state.community;
  if(!Number.isFinite(amount)||state.money+amount<0)return false;
  state.money+=amount;
  if(c)recordTransaction(c,state.world.time,amount,label);
  return true;
}
export function recordTransaction(community,time,amount,label){
  community.ledger.push({time,amount,label});
  if(community.ledger.length>30)community.ledger.shift();
}
export function discount(state, price) {
  return Math.max(1,Math.ceil(price*(state.community.reputation>=12?.8:state.community.reputation>=5?.9:1)));
}
export function shopOpen(hour) { return hour>=6&&hour<21; }
export function assist(state, resident) {
  const c=state.community;
  if(resident==='mira'&&!c.contract){
    if(state.world.time<c.cooldown)return 'Mira has enough supplies for now.';
    c.contract={ phase:'collect' };
    return 'Collect Mira’s parcel at the grocer, then bring it to her.';
  }
  if(resident==='rae'&&c.contract?.phase==='collect'){
    c.contract.phase='deliver';
    return 'Mira’s parcel fits on the motorcycle. Take it back to her.';
  }
  if(resident==='mira'&&c.contract?.phase==='deliver'){
    c.contract=null;
    c.cooldown=state.world.time+95;
    c.reputation+=3;
    c.helped++;
    transaction(state,16,'Mira’s grocery delivery');
    return 'Groceries delivered · +16 credits · +3 reputation';
  }
  return null;
}
export function farmAction(state,action,crop) {
  const c=state.community,p=c.plot;
  if(action==='reset-plot'){
    c.plot=makePlot();
    return 'The plot is ready to cultivate again.';
  }
  if(action==='prepare'&&!p.crop&&!p.prepared){
    p.prepared=true;
    p.tilled=allCells();
    return 'Soil prepared. Choose a seed to plant.';
  }
  if(action==='plant'&&p.prepared&&!p.crop&&crops[crop]){
    if(!c.seedStock[crop]){
      if(!buySeed(state,crop))return 'You need more credits for seeds.';
    }
    c.seedStock[crop]--;
    p.sown=p.tilled.length?[...p.tilled]:allCells();
    p.crop=crop;
    p.growth=0;
    p.moisture=34;
    return crops[crop].name+' planted.';
  }
  if(action==='water'&&p.crop&&p.moisture<79){
    p.moisture=Math.min(100,p.moisture+30);
    return 'Soil watered.';
  }
  if(action==='fertilize'&&p.crop&&!p.fertilizer&&c.tools.fertilizer>0){
    c.tools.fertilizer--;
    p.fertilizer=true;
    return 'Fertilizer applied.';
  }
  if(action==='harvest'&&p.crop&&p.growth>=100){
    const plant=crops[p.crop];
    const removed=p.sown.length?Math.floor(p.harvested.length/p.sown.length*plant.yield):0;
    c.produce[p.crop]=(c.produce[p.crop]||0)+plant.yield-removed;
    const message=crops[p.crop].name+' harvested. Sell the crate at the grocer.';
    c.plot=makePlot();
    c.hopper=null;
    return message;
  }
  return 'That task is unavailable at the current growth stage.';
}
export function buySeed(state,id){
  const crop=crops[id];
  if(!crop||!transaction(state,-discount(state,crop.cost),crop.name+' seeds'))return false;
  const seeds=state.community.seedStock;
  seeds[id]=(seeds[id]||0)+1;
  return true;
}
export function simulateCommunity(state,dt,season,weather) {
  const c=state.community;
  if(!c)return;
  if(weather.name==='Storm'&&state.world.time-c.lastRepair>=400&&!c.event)c.event={type:'streetlight',site:'repair'};
  const p=c.plot,crop=crops[p.crop];
  if(crop){
    p.moisture=Math.max(0,Math.min(100,p.moisture+dt*(weather.rain*.42+(state.world.irrigation?.18:0)-.36*season.evaporation)));
    const water=Math.min(1,p.moisture/crop.water);
    const rate=100/crop.duration*season.growth*(crop.season===season.name?1.22:1)*(p.fertilizer?1.22:1);
    p.growth=Math.min(100,p.growth+dt*water*rate);
  }
  for(const animal of Object.values(c.livestock)){
    animal.feed=Math.max(0,animal.feed-dt*.15);
    if(animal.feed>20)animal.product=Math.min(3,animal.product+dt/90);
  }
}
export function sellProduce(state) {
  let income=0,units=0;
  const c=state.community;
  for(const [id,count] of Object.entries(c.produce)){
    const price=crops[id]?.price||({eggs:3,milk:5,cheese:6})[id]||0;
    income+=count*price;
    units+=count;
  }
  if(!income)return 'You have no produce to sell.';
  c.produce={};
  transaction(state,income,'Farm produce');
  state.world.delivered+=units;
  if(state.world.market)state.world.supply+=units;
  c.reputation+=1;
  return `Sold ${units} items · +${income} credits`;
}
