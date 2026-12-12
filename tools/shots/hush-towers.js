/* Hush tower art (#35): first start a local server from the repo root.
   URL=http://localhost:8017/ CHROME=/path/to/chrome PLAYWRIGHT=/path/to/playwright OUT=/tmp node tools/shots/hush-towers.js
   Repeat with argument 'fallback' to withhold the atlas. Camera placement is staged; rendered frames are real. */
'use strict';
const { chromium }=require(process.env.PLAYWRIGHT || 'playwright');
const assert=require('node:assert/strict'), path=require('node:path');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME || '/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 try {
 const p=await b.newPage({viewport:{width:1280,height:720}}), errors=[];
 p.on('pageerror', e=>errors.push(e.message));
 const block=process.argv[2]==='fallback';
 if(block)await p.route('**/art/flats/tower.webp',r=>r.abort());
 await p.goto(process.env.URL || 'http://localhost:8017/',{waitUntil:'load'});
 await p.evaluate(()=>{LL.cfg.mute=true; LL.cfg.low=true;});
 await p.locator('#bPlay').click();
 await p.waitForFunction(()=>LL.sim.W?.player&&document.querySelector('#title').hidden);
 if (!block) await p.waitForFunction(()=>LL.gfx._flats().includes('tower:loaded'));
 else {await p.waitForFunction(()=>LL.gfx._flats().includes('tower:no')); assert.deepEqual(errors,[]); console.log('Fallback: tower texture could not load; still starts and renders.');return}
 for (const [look,kind] of [['snow','guardian'],['ink','warden'],['snow','patron']]) {
  await p.evaluate(({look,kind})=>{
   const S=LL.sim, R=LL.gfx, W=S.W, target=W.structs.find(x=>x.kind===kind&&x.team===1&&(kind==='patron'||x.lane===1));
   assertTarget(target); function assertTarget(t){if(!t)throw Error('no '+kind);}
   S.setLens(look); R.setLook(look);
   const u=W.player;u.x=target.x+3;u.z=target.z-(kind==='patron'?14:11);u.hp=u.maxHp;u.alive=true;
   const v=LL.dbg.view;v.yaw=Math.atan2(target.x-u.x,target.z-u.z);v.pitch=0.06;u.yaw=v.yaw;
  },{look,kind});
  await p.waitForTimeout(900);
  await p.screenshot({path:path.join(process.env.OUT || '/tmp','hush-'+look+'-'+kind+'.jpg'),type:'jpeg',quality:86});
 }
 assert.deepEqual(errors,[]);
 console.log('Painted atlas loaded, Cobalt Snow and Inkblot Noir captured; no page errors.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
