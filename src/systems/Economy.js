export const projects=[{name:'Clean vacant plot',cost:0,reward:35,xp:10},{name:'Plant community garden',cost:25,reward:45,xp:15},{name:'Repair water pump',cost:40,reward:65,xp:20},{name:'Open local market',cost:65,reward:85,xp:25}];
export function initialState(){return {money:20,xp:0,stage:0,day:1}}
export function complete(state){const p=projects[state.stage];if(!p||state.money<p.cost)return false;state.money+=p.reward-p.cost;state.xp+=p.xp;state.stage++;return true}
export function nextDay(state){state.day++;if(state.stage>=4)state.money+=15}
