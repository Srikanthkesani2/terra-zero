import { crops, farmAction } from './CommunitySystem.js';

export const plotGrid = { x:18, z:35.55, columns:5, rows:3, width:1.05, length:2.05 };
export const implementsByOrder=['plough','seeder','harvester'];
export const cells = Array.from({length:plotGrid.columns*plotGrid.rows},(_,index)=>({
  index,x:plotGrid.x+Math.floor(index/plotGrid.rows)*plotGrid.width,
  z:plotGrid.z+(index%plotGrid.rows)*plotGrid.length
}));
export const containsPlot = (x,z,margin=0) => x>=plotGrid.x-.54-margin&&x<=plotGrid.x+(plotGrid.columns-.5)*plotGrid.width+margin
  &&z>=plotGrid.z-plotGrid.length/2-margin&&z<=plotGrid.z+(plotGrid.rows-.5)*plotGrid.length+margin;

export function putSeedInHopper(state,id) {
  if(!crops[id])return 'Choose a crop first.';
  if(state.community.plot.crop)return 'Harvest the current crop before refilling the planter.';
  if(state.community.hopper)return 'The hopper is already loaded.';
  if(!state.community.seedStock[id])return 'Buy this seed at Meadow Farm Supply first.';
  state.community.seedStock[id]--;
  state.community.hopper=id;
  return crops[id].name+' loaded into the planter.';
}

export function operateImplement(state,tool,x,z,heading) {
  const c=state.community,p=c.plot;
  const centerX=x-Math.sin(heading)*1.64;
  const centerZ=z-Math.cos(heading)*1.64;
  const width=.72;
  const here=cells.filter(cell=>{
    const dx=cell.x-centerX,dz=cell.z-centerZ;
    return Math.abs(dx*Math.sin(heading)+dz*Math.cos(heading))<.61 &&
      Math.abs(dx*Math.cos(heading)-dz*Math.sin(heading))<width;
  }).map(cell=>cell.index);
  if(!here.length)return 0;
  if(tool==='plough'&&!p.crop){
    for(const i of here)if(!p.tilled.includes(i))p.tilled.push(i);
    p.prepared=p.tilled.length>=4;
    return here.length;
  }
  if(tool==='seeder'&&c.hopper&&p.prepared&&(!p.crop||p.crop===c.hopper)){
    const ready=here.filter(i=>p.tilled.includes(i));
    if(!ready.length)return 0;
    if(!p.crop){
      p.crop=c.hopper;
      p.moisture=34;
      p.growth=0;
    }
    for(const i of ready)if(!p.sown.includes(i))p.sown.push(i);
    if(p.sown.length===p.tilled.length)c.hopper=null;
    return ready.length;
  }
  if(tool==='harvester'&&p.crop&&p.growth>=100){
    const crop=crops[p.crop];
    const complete=here.filter(i=>p.sown.includes(i)&&!p.harvested.includes(i));
    if(!complete.length)return 0;
    const earned=n=>Math.floor(n/p.sown.length*crop.yield);
    const before=p.harvested.length;
    p.harvested.push(...complete);
    const units=earned(p.harvested.length)-earned(before);
    if(units)c.produce[p.crop]=(c.produce[p.crop]||0)+units;
    if(p.harvested.length===p.sown.length){
      farmAction(state,'reset-plot');
      c.hopper=null;
    }
    return complete.length;
  }
  return 0;
}
