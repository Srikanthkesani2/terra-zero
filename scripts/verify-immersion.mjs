import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { newGame } from '../src/systems/SaveSystem.js';
import { newVehicle } from '../src/systems/VehicleSystem.js';
import { startIncident } from '../src/systems/IncidentSystem.js';
import { points } from '../src/world/Layout.js';

const run=promisify(execFile);
const output=process.env.TERRA_SCREENSHOTS||await mkdtemp(join(tmpdir(),'terra-immersion-'));
await mkdir(output,{recursive:true});
const root=new URL('/',process.env.TERRA_TEST_URL||'http://127.0.0.1:4173').href;
const game=new URL('?rig-qa=1',root).href;
const browser=await chromium.launch({executablePath:process.env.TERRA_CHROMIUM,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1100,height:700}});
const session=await page.context().newCDPSession(page);
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',entry=>{if(entry.type()==='error')errors.push(entry.text());});
const sample=()=>page.evaluate(()=>window.terraRigSample);
const stateNow=()=>page.evaluate(()=>{
  dispatchEvent(new Event('pagehide'));
  return JSON.parse(localStorage.getItem('terra-zero-save'));
});
const photo=name=>page.screenshot({path:join(output,name+'.png')});
const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:16000});

async function checkpoint(state,player=state.player,truck=state.truck,graphics='low'){
  await page.goto(root+'__immersion');
  await page.evaluate(value=>localStorage.setItem('terra-zero-save',JSON.stringify(value)),
    {...state,player,truck,settings:{...state.settings,graphics}});
  await page.goto(game);
  await page.getByRole('button',{name:'Continue Game'}).click();
  await wait(()=>window.terraRigSample?.phase==='ready');
  await page.locator('#overlay').waitFor({state:'hidden'});
}
async function orbit(targetYaw){
  let remaining=(targetYaw-(await sample()).yaw)/-.006;
  while(Math.abs(remaining)>2){
    const move=Math.max(-420,Math.min(420,remaining));
    await page.mouse.move(550,375);
    await page.mouse.down();
    await page.mouse.move(550+move,375,{steps:4});
    await page.mouse.up();
    remaining-=move;
  }
  await page.waitForTimeout(430);
}
async function capture(name,action){
  if(!process.env.TERRA_RECORD){await action();return;}
  const frames=[];
  const onFrame=({data,sessionId,metadata})=>{
    frames.push({data,time:metadata.timestamp});
    session.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  };
  session.on('Page.screencastFrame',onFrame);
  try{
    await session.send('Page.startScreencast',{format:'jpeg',quality:79,maxWidth:1000,maxHeight:638,everyNthFrame:1});
    await action();
  }finally{
    await session.send('Page.stopScreencast');
    session.off('Page.screencastFrame',onFrame);
  }
  assert.ok(frames.length>=6,`insufficient frames for ${name}`);
  const cache=await mkdtemp(join(tmpdir(),'terra-recording-'));
  const lines=[];
  for(let i=0;i<frames.length;i++){
    const file=join(cache,i+'.jpg');
    await writeFile(file,Buffer.from(frames[i].data,'base64'));
    lines.push(`file '${file}'`);
    const dt=Math.max(.035,Math.min(.6,(frames[i+1]?.time||frames[i].time+.15)-frames[i].time));
    lines.push(`duration ${dt.toFixed(4)}`);
  }
  lines.push(`file '${join(cache,(frames.length-1)+'.jpg')}'`);
  const list=join(cache,'frames.txt');
  await writeFile(list,lines.join('\n'));
  await run('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',list,'-an',
    '-r','24','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p',
    '-movflags','+faststart',join(output,name+'.mp4')]);
}

try{
  await page.route('**/__immersion',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Verification checkpoint</title>'}));
  const bike=newGame();
  bike.world.time=110;
  await checkpoint(bike,[-1.58,35],[0,35],'medium');
  await orbit(.92);
  for(let i=0;i<4;i++)await page.mouse.wheel(0,-180);
  await capture('01-mount-ride-turn',async()=>{
    await page.keyboard.press('v');
    await wait(()=>terraRigSample.phase==='mounting'&&terraRigSample.transitProgress>.28&&terraRigSample.transitProgress<.86);
    assert.equal((await sample()).driving,false);
    await photo('11-motorcycle-mount');
    await wait(()=>terraRigSample.phase==='ready'&&terraRigSample.driving);
    await orbit(Math.PI/2);
    await photo('12-seated-rider-side');
    const stationary=await sample();
    assert.ok(Math.max(...stationary.handErrors)<.035);
    assert.ok(Math.max(...stationary.footErrors)>.20,'stationary rider plants one foot');
    await orbit(0);
    await photo('13-seated-rider-rear');
    await orbit(Math.PI);
    await photo('14-seated-rider-front');
    await page.keyboard.down('w');
    await wait(()=>terraRigSample.speed>3);
    const moving=await sample();
    assert.ok(Math.max(...moving.handErrors)<.04);
    assert.ok(Math.max(...moving.footErrors)<.035);
    assert.ok(moving.hip.every((y,i)=>Math.abs(y-moving.seat[i])<.025));
    assert.ok(moving.wheels.every(wheel=>wheel>0));
    await page.keyboard.down('a');
    await wait(()=>Math.abs(terraRigSample.lean)>.18);
    const turn=await sample();
    assert.ok(Math.max(...turn.handErrors)<.045,JSON.stringify(turn));
    assert.ok(Math.max(...turn.footErrors)<.04);
    await photo('15-motorcycle-lean');
    await page.keyboard.up('a');
    await page.keyboard.up('w');
  });
  await page.keyboard.down('Space');
  await wait(()=>Math.abs(terraRigSample.speed)<.6);
  await page.keyboard.up('Space');
  await page.keyboard.press('v');
  await wait(()=>terraRigSample.phase==='dismounting');
  await wait(()=>terraRigSample.phase==='ready'&&!terraRigSample.driving);
  console.log('Visible mounting and dismounting, grip and foot contacts, hip placement, wheel travel and chassis lean passed.');

  const tractor=newGame();
  tractor.vehicle='tractor';
  tractor.vehicles.tractor=newVehicle('tractor');
  tractor.heading=Math.PI;
  tractor.world.time=113;
  await checkpoint(tractor,[20.7,39.95],[19,39.95],'medium');
  await page.keyboard.press('v');
  await wait(()=>terraRigSample.driving&&terraRigSample.phase==='ready');
  await orbit(Math.PI*.48);
  const fieldDriver=await sample();
  assert.ok(Math.max(...fieldDriver.handErrors)<.075,JSON.stringify(fieldDriver.handErrors));
  await photo('16-tractor-driver');
  await capture('02-tractor-ploughing',async()=>{
    await page.keyboard.down('f');
    await page.keyboard.down('w');
    await wait(()=>window.terraRigSample?.fieldCells>0);
    assert.ok((await stateNow()).community.plot.tilled.length>0,'the mounted plough must change a reached strip');
    await photo('17-tractor-ploughing');
    await page.waitForTimeout(550);
    await page.keyboard.up('w');
    await page.keyboard.up('f');
  });

  const pickup=newGame();
  pickup.vehicle='truck';
  pickup.vehicles.truck=newVehicle('truck');
  pickup.heading=0;
  pickup.cargo='market materials';
  pickup.world.time=110;
  await checkpoint(pickup,[-2.25,23],[0,23],'medium');
  await page.keyboard.press('v');
  await wait(()=>terraRigSample.driving&&terraRigSample.phase==='ready');
  await orbit(-Math.PI/2);
  const driver=await sample();
  assert.ok(Math.max(...driver.handErrors)<.073,JSON.stringify(driver.handErrors));
  assert.equal((await stateNow()).cargo,'market materials');
  await photo('18-pickup-driver-cargo');

  const rain=newGame();
  rain.world.time=127;
  rain.world.seasonTime=617;
  rain.cameraYaw=.63;
  await checkpoint(rain,[15,-6],[19,-5],'medium');
  await wait(()=>terraRigSample.weather==='Storm');
  await capture('03-weather-and-streets',async()=>{
    assert.ok((await sample()).people>=2);
    await page.keyboard.down('w');
    await page.waitForTimeout(1050);
    await page.keyboard.up('w');
    await photo('19-commercial-rain');
    await page.waitForTimeout(850);
  });
  const snow=newGame();
  snow.world.time=397;
  snow.world.seasonTime=930;
  snow.cameraYaw=Math.PI*.73;
  await checkpoint(snow,[15,-44],[19,-45],'medium');
  await wait(()=>terraRigSample.weather==='Snow'&&terraRigSample.lamps>0);
  await photo('20-snow-and-streetlights');
  console.log('Tractor ground contact, driver positioning, pickup cargo, populated rain scene and snowy streetlighting passed.');

  const boundary=newGame();
  boundary.settings.timeScale=12;
  boundary.world.time=297;
  boundary.world.seasonTime=597;
  await checkpoint(boundary);
  await wait(()=>terraRigSample.season==='Monsoon'&&terraRigSample.clock>=300&&terraRigSample.lamps>0);
  await page.keyboard.press('Escape');
  await page.getByRole('heading',{name:'Paused'}).waitFor();
  const paused=await stateNow();
  await page.waitForTimeout(1000);
  assert.equal((await stateNow()).world.time,paused.world.time);
  await page.getByRole('button',{name:'Settings'}).click();
  await page.getByText(/TERRA ZERO 3\.0\.0 · Git/).waitFor();
  await photo('21-version-settings');

  const before=newGame();
  before.world.time=126;
  before.cameraYaw=-Math.PI/2;
  await checkpoint(before,[25,2],[17,7],'medium');
  await photo('22-world-before');
  const after=structuredClone(before);
  Object.assign(after.world,{market:true,road:true,power:'wind',park:true,garden:100,watered:true,irrigation:true});
  after.mission=8;
  await checkpoint(after,[25,2],[17,7],'medium');
  await photo('23-world-after');
  await page.keyboard.press('m');
  await page.getByRole('searchbox',{name:'Find a location'}).fill('ranger');
  await page.locator('#destination').selectOption('ranger');
  await page.locator('#map-status').filter({hasText:'Route to North Bank Ranger Station'}).waitFor();
  await photo('25-shop-search-gps');
  await page.keyboard.press('Escape');
  await page.keyboard.press('t');
  await page.getByRole('heading',{name:'Future Lens'}).waitFor();
  await photo('24-future-lens');
  const peaceful=newGame();
  peaceful.community.incident={...startIncident(),phase:'confront'};
  await checkpoint(peaceful,[12,-7.45]);
  await page.keyboard.press('e');
  assert.equal((await stateNow()).community.incident.phase,'recover');
  await page.keyboard.press('e');
  await wait(()=>terraRigSample.action==='pickup');
  await wait(()=>!terraRigSample.action);
  const parcel=await stateNow();
  assert.equal(parcel.community.incident.phase,'return');
  await checkpoint(parcel,points.grocer.position);
  await page.keyboard.press('e');
  await wait(()=>terraRigSample.action==='drop');
  await wait(()=>!terraRigSample.action);
  const delivered=await stateNow();
  assert.equal(delivered.community.incident,null);
  assert.equal(delivered.community.reputation,3);
  assert.equal(delivered.money,36);
  assert.deepEqual(errors,[]);
  console.log('Accelerated automatic transitions, independent clocks, pause and release version passed. Screenshots:',output);
}finally{
  await browser.close();
}
