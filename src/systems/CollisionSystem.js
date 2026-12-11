import { LIMIT, bridges, crossingAt, inFuture, river, terrainHeight } from '../world/Layout.js';

export function makeCollision() {
  const cells = new Map();
  const size = 6;
  const key = (x,z) => x+':'+z;
  function visit(x,z,w,d,fn) {
    for(let row=Math.floor((z-d)/size);row<=Math.floor((z+d)/size);row++){
      for(let col=Math.floor((x-w)/size);col<=Math.floor((x+w)/size);col++){
        if(fn(key(col,row)))return true;
      }
    }
    return false;
  }
  function add(x,z,w,d,enabled) {
    const box={x,z,w,d,enabled};
    visit(x,z,w,d,cell=>{
      if(!cells.has(cell))cells.set(cell,[]);
      cells.get(cell).push(box);
    });
  }
  function blocks(x,z,radius,world,vehicle=false) {
    if(Math.abs(x)+radius>LIMIT||Math.abs(z)+radius>LIMIT)return true;
    if(Math.abs(x-river.x)<river.half+radius&&!crossingAt(z,radius,world,vehicle))return true;
    if(inFuture(x,z)&&!world.road)return true;
    return visit(x,z,radius,radius,cell=>cells.get(cell)?.some(box=>{
      if(box.enabled&&!box.enabled(world))return false;
      const dx=Math.max(0,Math.abs(x-box.x)-box.w);
      const dz=Math.max(0,Math.abs(z-box.z)-box.d);
      return dx*dx+dz*dz<radius*radius;
    }));
  }
  return { add, blocks };
}

export function blocksVehicle(blocks,x,z,heading,vehicle,world) {
  const {radius,axle}=vehicle;
  const dx=Math.sin(heading)*axle;
  const dz=Math.cos(heading)*axle;
  return blocks(x,z,radius,world,true)||blocks(x+dx,z+dz,radius,world,true)||blocks(x-dx,z-dz,radius,world,true);
}

export function groundHeight(x,z,world) {
  const porch=Math.abs(x+14)<.88&&z>=16.5&&z<17.83?.27*(17.83-z)/1.33:0;
  const floor=Math.abs(x+14)<2.95&&z>11.57&&z<16.63?.36:0;
  const surface=terrainHeight(x,z)+Math.max(porch,floor);
  if(!bridges.some(b=>(!b.unlock||world.road)&&Math.abs(z-b.z)<b.width/2))return surface;
  return surface+.14*Math.max(0,Math.min(1,5-Math.abs(x-river.x)));
}

export function slide(valid,x,z,dx,dz) {
  if(valid(x+dx,z+dz))return [x+dx,z+dz];
  if(dx&&valid(x+dx,z))return [x+dx,z];
  if(dz&&valid(x,z+dz))return [x,z+dz];
  return [x,z];
}
