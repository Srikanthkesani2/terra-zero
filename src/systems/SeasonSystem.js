export const DAY_SECONDS = 600;
export const SEASON_SECONDS = 300;
export const seasonList = [
  {name:'Spring',growth:1.23, evaporation:.83, color:0x9fae7b},
  {name:'Summer',growth:1.04, evaporation:1.56, color:0xc0ae74},
  {name:'Monsoon',growth:1.16, evaporation:.53, color:0x849e72},
  {name:'Winter',growth:.57, evaporation:.68, color:0xa4aea0}
];
export const season = (world,ahead=0)=>seasonList[Math.floor(((world.seasonTime??world.time)+ahead)/SEASON_SECONDS)%4];
export const seasonRemaining = world=>Math.ceil(SEASON_SECONDS-(world.seasonTime??world.time)%SEASON_SECONDS);
export const isNight = world=>world.time%DAY_SECONDS>=DAY_SECONDS/2;
