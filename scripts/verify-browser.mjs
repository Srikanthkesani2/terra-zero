import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { newGame } from '../src/systems/SaveSystem.js';
import { missions, locations, litter } from '../src/systems/MissionSystem.js';

const browser=await chromium.launch({executablePath:process.env.TERRA_CHROMIUM,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1000,height:650}});
const error=[];
page.on('pageerror',e=>console.error('PAGE ERROR',e));
page.on('pageerror',e=>error.push(e.message));
page.on('console',m=>{if(m.type()==='error')error.push(m.text());});
const root=new URL('/',process.env.TERRA_TEST_URL || 'http://127.0.0.1:4173').href;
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
  await page.goto(root);
  await page.getByRole('button',{name:'Continue Game'}).click();
  await page.locator('#overlay').waitFor({state:'hidden'});
}
async function press(key){
  await page.keyboard.press(key);
  return saved();
}
try{
  await page.goto(root);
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
  await place(newGame(),[-7,20]);
  assert.equal((await press('v')).driving,true);
  await page.keyboard.down('w');
  await page.waitForTimeout(1500);
  await page.keyboard.up('w');
  assert.ok((await saved()).truck[1]<18);
  await page.keyboard.down('Space');
  await page.waitForTimeout(950);
  await page.keyboard.up('Space');
  assert.equal((await press('v')).driving,false);
  await place({...newGame(),cameraYaw:0},[-14,17.4]);
  await page.keyboard.down('w');
  await page.waitForTimeout(700);
  await page.keyboard.up('w');
  assert.ok((await saved()).player[1]>=16.85,'the house blocks walking into its footprint');
  console.log('Browser movement, orbit, house collision, enter, drive, brake and exit passed');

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
    const first=await raf();let current=first,count=0;
    while(current-first<1500){current=await raf();count++;}
    return count*1000/(current-first);
  });
  console.log('Headless SwiftShader frame rate:',sample.toFixed(1),'FPS at 1000×650');
  console.log('Screenshots saved to',out);
}finally{
  await browser.close();
}
