import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { newGame } from '../src/systems/SaveSystem.js';
import { heavyCargo, newVehicle } from '../src/systems/VehicleSystem.js';
import { LIMIT, points } from '../src/world/Layout.js';
import { missions, locations, litter } from '../src/systems/MissionSystem.js';

const browser=await chromium.launch({executablePath:process.env.TERRA_CHROMIUM,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1000,height:650}});
const error=[];
page.on('pageerror',e=>console.error('PAGE ERROR',e));
page.on('pageerror',e=>error.push(e.message));
page.on('console',m=>{if(m.type()==='error')error.push(m.text());});
const root=new URL('/',process.env.TERRA_TEST_URL || 'http://127.0.0.1:4173').href;
const gameURL=new URL('?rig-qa=1',root).href;
const out=process.env.TERRA_SCREENSHOTS || await mkdtemp(join(tmpdir(),'terra-zero-'));
await mkdir(out,{recursive:true});
await page.route('**/__checkpoint',route=>route.fulfill({body:'<!doctype html><title>Test checkpoint</title>',contentType:'text/html'}));
async function saved(){
  return page.evaluate(()=>{
    dispatchEvent(new Event('pagehide'));
    return JSON.parse(localStorage.getItem('terra-zero-save'));
  });
}
async function shot(name){await page.screenshot({path:join(out,name+'.png')});}
async function place(state,player,truck=state.truck){
  await page.goto(root+'__checkpoint');
  await page.evaluate(state=>localStorage.setItem('terra-zero-save',JSON.stringify(state)),{...state,settings:{...state.settings,graphics:"low"},player,truck,driving:false});
  await page.goto(gameURL);
  await page.getByRole('button',{name:'Continue Game'}).click();
  await page.locator('#overlay').waitFor({state:'hidden'});
}
async function ready(){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.waitForFunction(()=>window.terraRigSample?.phase==='ready'&&!window.terraRigSample.action,null,{timeout:12000});
}
async function press(key){
  const wasDriving=key==='v'?await page.evaluate(()=>window.terraRigSample?.driving??false):false;
  await page.keyboard.press(key);
  if(key==='v')await page.waitForFunction(was=>window.terraRigSample?.driving!==was&&window.terraRigSample?.phase==='ready',wasDriving,{timeout:12000});
  else await ready();
  return saved();
}
try{
  await page.goto(gameURL);
  await page.getByRole('heading',{name:/TERRA.*ZERO/}).waitFor();
  await page.waitForTimeout(850);
  await shot('01-title');
  await page.getByRole('button',{name:'Start New Game'}).click();
  await page.getByRole('button',{name:'Skip introduction'}).click();
  await page.waitForTimeout(350);
  await shot('02-home');
  const before=await saved();
  await page.keyboard.down('w');
  await page.waitForTimeout(1650);
  await page.keyboard.up('w');
  const after=await saved();
  assert.ok(after.player[1]>before.player[1]+1, JSON.stringify([before.player,after.player]));
  await page.mouse.move(550,360);
  await page.mouse.down();
  await page.mouse.move(640,380,{steps:5});
  await page.mouse.up();
  assert.notEqual((await saved()).cameraYaw,after.cameraYaw);
  await place(newGame(),[-8.45,18]);
  assert.equal((await press('v')).driving,true);
  await page.keyboard.down('w');
  await page.waitForTimeout(1500);
  await page.keyboard.up('w');
  assert.ok((await saved()).truck[1]<18);
  await page.keyboard.down('Space');
  await page.waitForFunction(()=>Math.abs(window.terraRigSample?.speed)<.8);
  await page.keyboard.up('Space');
  assert.equal((await press('v')).driving,false);
  await place({...newGame(),cameraYaw:0},[-14,17.7]);
  await page.keyboard.down('w');
  await page.waitForTimeout(700);
  await page.keyboard.up('w');
  assert.ok((await saved()).player[1]>=16.55,'the house blocks walking into its footprint');
  console.log('Browser movement, orbit, house collision, enter, drive, brake and exit passed');

  const mapBefore=await saved();
  await page.getByRole('button',{name:'Open world map'}).click();
  await page.getByRole('heading',{name:'World map'}).waitFor();
  const canvas=page.getByLabel('Interactive map of Elder Creek');
  const bounds=await canvas.boundingBox();
  const scale=Math.min(bounds.width,bounds.height)/(LIMIT*2+12);
  const target=points.fuel.position;
  await canvas.click({position:{x:bounds.width/2+target[0]*scale,y:bounds.height/2+target[1]*scale}});
  await page.getByRole('status').filter({hasText:'Route to Creek Fuel'}).waitFor();
  assert.equal((await saved()).waypoint.name,points.fuel.name);
  assert.ok((await saved()).world.time-mapBefore.world.time<2);
  await shot('05-interactive-map');
  await page.keyboard.press('m');
  await page.locator('#overlay').waitFor({state:'hidden'});

  await place(newGame(),points.outfitters.position);
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'Rent Utility pickup'}).click();
  const rented=await saved();
  assert.equal(rented.vehicle,'truck');
  assert.equal(rented.vehicles.truck.rented,true);
  assert.equal(rented.money,14);

  await place(newGame(),[-18,21]);
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'Accept delivery'}).click();
  let delivery=await saved();
  await place(delivery,points.grocer.position);
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'Collect Mira’s parcel'}).click();
  delivery=await saved();
  await place(delivery,[-18,21]);
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'Hand over parcel'}).click();
  delivery=await saved();
  assert.equal(delivery.money,36);
  assert.equal(delivery.community.reputation,3);

  await place(newGame(),points.allotment.position);
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'Prepare soil with hoe'}).click();
  await page.getByRole('button',{name:/Wheat/}).click();
  await page.getByRole('button',{name:'Water crop'}).click();
  await ready();
  let farm=await saved();
  assert.equal(farm.community.plot.crop,'wheat');
  assert.ok(farm.community.plot.moisture>=62);
  farm.community.plot.growth=100;
  await place(farm,points.allotment.position);
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'Harvest',exact:true}).click();
  await ready();
  farm=await saved();
  assert.equal(farm.community.produce.wheat,6);
  await place(farm,points.grocer.position);
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'Sell all produce'}).click();
  farm=await saved();
  assert.equal(farm.money,33);

  const dark=newGame();
  dark.world.time=360;
  dark.world.seasonTime=970;
  await place(dark,[15,-43], [19,-44]);
  await page.locator('#season').filter({hasText:'Winter'}).waitFor();
  await shot('06-winter-night');
  console.log('Map, waypoint persistence, dealership rental, grocery contract and farming UI passed');

  for(const [road,z] of [[false,5],[true,0]]){
    const checkpoint=newGame();
    checkpoint.world.road=road;
    checkpoint.heading=Math.PI/2;
    await place(checkpoint,[28.5,z+1.7],[28.5,z]);
    assert.equal((await press('v')).driving,true);
    await page.keyboard.down('w');
    await page.waitForTimeout(3000);
    await page.keyboard.up('w');
    const crossed=(await saved()).truck[0];
    assert.ok(road?crossed>39:crossed<31.5,`bridge access road=${road}, x=${crossed}`);
    if(road)await shot('07-bridge-crossing');
  }

  const drift=newGame();
  drift.vehicle='truck';
  drift.vehicles.truck=newVehicle('truck');
  drift.heading=Math.PI/2;
  await place(drift,[-58,-21.8],[-58,-24]);
  assert.equal((await press('v')).driving,true);
  await page.keyboard.down('w');
  await page.waitForTimeout(1550);
  await page.keyboard.down('a');
  await page.keyboard.down('Space');
  await page.waitForTimeout(1600);
  await page.keyboard.up('Space');
  await page.keyboard.up('a');
  await page.keyboard.up('w');
  await page.locator('#drift').filter({hasText:/Drift [1-9]/}).waitFor({timeout:8000});
  console.log('Physical water barrier, restored bridge crossing and four-wheel drift scoring passed');

  let campaign=newGame();
  for(const [index,point] of litter.entries()){
    await place(campaign,point);
    campaign=await press('e');
    assert.equal(campaign.carry,'litter');
    assert.equal(campaign.litterIndex,index);
    await place(campaign,locations.recycle);
    campaign=await press('e');
    assert.equal(campaign.carry,null);
  }
  assert.equal(campaign.mission,1);
  while(campaign.mission<missions.length){
    const mission=campaign.mission;
    const step=missions[mission].steps[campaign.step];
    const pos=locations[step.where]||locations.depot;
    if(step.type==='load'&&heavyCargo.has(step.item)&&campaign.vehicle==='bike'){
      campaign.vehicle='truck';
      campaign.vehicles.truck=newVehicle('truck');
      campaign.money-=6;
    }
    const t=step.type==='load'||step.type==='unload'?[pos[0]+2.6,pos[1]]:campaign.truck;
    if(step.type==='harvest')campaign.world.crop=92;
    await place(campaign,pos,t);
    const previous=campaign.step;
    campaign=await press(step.key||'e');
    if(step.type==='choice'){
      await page.getByRole('button',{name:mission===6?'Wind':'Reserve',exact:true}).click();
      campaign=await saved();
    }
    assert.ok(campaign.mission>mission||campaign.step===previous+1,`mission ${mission}, step ${previous}`);
  }
  await page.getByRole('heading',{name:'Sustainable Future'}).waitFor();
  await shot('04-ending');
  await page.getByRole('button',{name:'Open Future Lens'}).click();
  const beforeLens=await saved();
  await page.getByRole('button',{name:'30 days'}).click();
  await page.getByRole('button',{name:'Compare commercial plaza'}).click();
  assert.deepEqual(await saved(),beforeLens);
  await page.getByRole('button',{name:'7 days'}).click();
  await shot('03-future-lens');
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.keyboard.press('Escape');
  await page.getByRole('heading',{name:'Paused'}).waitFor();
  const paused=await saved();
  await page.keyboard.down('w');
  await page.waitForTimeout(200);
  await page.keyboard.up('w');
  assert.deepEqual((await saved()).player,paused.player);
  await page.getByRole('button',{name:'Save progress'}).click();
  await page.getByRole('button',{name:'Progress saved'}).waitFor();
  await page.reload();
  await page.getByRole('button',{name:'Continue Game'}).click();
  await page.locator('#overlay').waitFor({state:'hidden'});
  assert.equal((await saved()).mission,8);
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Restart campaign'}).click();
  await page.getByRole('heading',{name:'Start over?'}).waitFor();
  await page.getByRole('button',{name:'Start New Game'}).click();
  await page.getByRole('button',{name:'Skip introduction'}).click();
  assert.equal((await saved()).mission,0);
  assert.deepEqual(error,[]);
  console.log('Browser campaign actions at positioned checkpoints, Future Lens isolation, pause, save, continue and restart passed without console errors');
  const sample = await page.evaluate(async()=>{
    const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const first=await raf();
    let current=first;
    const spans=[];
    while(current-first<3500){
      const next=await raf();
      spans.push(next-current);
      current=next;
    }
    spans.sort((a,b)=>a-b);
    return {fps:spans.length*1000/(current-first),median:spans[Math.floor(spans.length/2)],p95:spans[Math.floor(spans.length*.95)]};
  });
  console.log('Headless SwiftShader frame rate:',sample.fps.toFixed(1),'FPS at 1000×650 · median',sample.median.toFixed(1),'ms · p95',sample.p95.toFixed(1),'ms');
  console.log('Screenshots saved to',out);
}finally{
  await browser.close();
}
