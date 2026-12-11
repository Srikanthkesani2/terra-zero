export const LIMIT = 83;
export const river = { x: 35, half: 3.5 };
export const roads = [
  [0,0,8,164], [-21,0,102,7], [-8,16,6,34], [14,14,5,24], [18,-6,5,15],
  [0,-49,60,6], [17,-58,6,18], [27,-49,16,6], [51,-49,30,6],
  [57,-63,5,27], [16,49,33,4], [47,49,23,4], [53,61,4,28],
  [-51,-24,24,17], [46,0,15,5.8], [45,0,4.8,45], [48,-67,24,4], [10,66,24,4],
];
export const bridges = [
  { id:'town', name:'Founders Bridge', z:-49, width:6, color:0x7a8178 },
  { id:'future', name:'Future Bridge', z:0, width:6, color:0xbaa17c, unlock:true },
  { id:'trail', name:'Willow Footbridge', z:49, width:3.2, color:0xae865b, walking:true },
  { id:'wood', name:'Pine Trestle', z:67, width:4.6, color:0x987450 },
];
roads.push([23,67,25,4],[48,67,24,4]);
export const points = {
  outfitters:{name:'Pine & Spoke Motors',position:[20,-47], kind:'shop'},
  grocer:{name:'Creekside Grocer',position:[11,-13],kind:'shop'},
  fuel:{name:'Creek Fuel & Repairs',position:[-20,-46],kind:'shop'},
  seeds:{name:'Meadow Farm Supply',position:[14,32],kind:'shop'},
  allotment:{name:'Market garden allotment',position:[19,37],kind:'farm'},
  common:{name:'Meadow Common',position:[-28,39],kind:'park'},
  overlook:{name:'North Bank Lookout',position:[57,-68],kind:'park'},
  fishing:{name:'Willow Landing',position:[29,48],kind:'park'},
  drift:{name:'Quarry driving circuit',position:[-51,-24],kind:'park'},
  repair:{name:'Meadow Common streetlight',position:[-27,39],kind:'site'},
  trail:{name:'Pine Ridge',position:[55,67],kind:'park'},
};
export const isRoad = (x,z,margin=0) => roads.some(([a,b,w,d])=>Math.abs(x-a)<w/2+margin&&Math.abs(z-b)<d/2+margin);
export const crossingAt = (z, radius, world, vehicle=false) => bridges.find(bridge=>
  (!bridge.unlock||world.road)&&(!vehicle||!bridge.walking)&&Math.abs(z-bridge.z)+radius<bridge.width/2-.15
);
export const inFuture = (x,z)=>x>river.x+river.half&&z>-25&&z<28;
