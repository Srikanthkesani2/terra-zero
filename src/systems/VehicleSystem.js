import { transaction } from './CommunitySystem.js';

export const models = {
  bike:{name:'Trail motorcycle', price:0, radius:.39, axle:.65, acceleration:9.8, max:17, fuelRate:.012, capacity:1},
  scooter:{name:'Touring scooter', price:34, radius:.39, axle:.65, acceleration:10.4, max:19, fuelRate:.009, capacity:1, reputation:3},
  truck:{name:'Utility pickup', price:78, rental:6, radius:.91, axle:1.02, acceleration:8.5, max:19, fuelRate:.021, capacity:4, drift:true},
  tractor:{name:'Field tractor', price:110, rental:10, radius:.87, axle:.94, acceleration:5.8, max:10, fuelRate:.025, capacity:4, reputation:4},
  cargo:{name:'Heavy utility vehicle', price:145, radius:1.04, axle:1.2, acceleration:7.5, max:17, fuelRate:.022, capacity:7, reputation:8, drift:true},
  electric:{name:'Electric utility', price:175, radius:.91, axle:1.02, acceleration:11, max:22, fuelRate:.009, capacity:5, reputation:12, drift:true},
};

export const heavyCargo = new Set(['market materials','bridge materials','power equipment','park materials']);
export const parking = {bike:[-7,18],scooter:[22,-47],truck:[23,-46],tractor:[26,-46],cargo:[16,-47],electric:[13,-47]};
export const newVehicle = (id,point=parking[id])=>({position:[...point],heading:Math.PI,fuel:100,condition:100,rented:false});

export function acquire(state,id,rent=false) {
  const model=models[id];
  if(!model)return 'Unknown vehicle.';
  if(state.vehicles[id]&&(!state.vehicles[id].rented||rent))return 'You already have access to this vehicle.';
  if((model.reputation||0)>state.community.reputation)return `Requires ${model.reputation} reputation.`;
  if(rent&&!model.rental)return 'This vehicle is for sale only.';
  const price=rent?model.rental:model.price;
  if(!transaction(state,-price,(rent?'Rental · ':'Vehicle · ')+model.name))return 'You need more credits.';
  state.vehicles[id]=state.vehicles[id]||newVehicle(id);
  state.vehicles[id].rented=rent;
  return `${model.name} ${rent?'rented':'purchased'}.`;
}
