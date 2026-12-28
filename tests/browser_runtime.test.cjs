'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const PlatformFactory=require('../generator.js');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g)];
const inline=scripts[scripts.length-1];
assert.ok(inline,'Browser gameplay script must be present');

function boot(reducedMotion=false,query='',storageDenied=false){
 const events=new Map(),storage=new Map(),nodes=new Map();
 function makeNode(value=''){
  const listeners=new Map(),captured=new Set();
  return {value,textContent:'',tagName:'BUTTON',dataset:{},style:{},classList:{toggle(){}},listeners,
   setPointerCapture(id){captured.add(id)},hasPointerCapture(id){return captured.has(id)},releasePointerCapture(id){captured.delete(id)},getBoundingClientRect(){return {left:0,top:0}},
   setAttribute(name,value){this[name]=String(value)},
   addEventListener(type,fn){listeners.set(type,fn)},
   fire(type,data={}){return listeners.get(type)?.({preventDefault(){},pointerId:1,...data})}};
 }
 const ctx=new Proxy({},{
  get(target,key){
   if(Object.hasOwn(target,key))return target[key];
   if(key==='createLinearGradient')return ()=>({addColorStop(){}});
   if(['fillRect','fillText','beginPath','moveTo','lineTo','fill','stroke'].includes(key))return ()=>{};
   return target[key];
  },
  set(target,key,value){target[key]=value;return true}
 });
 const canvas=makeNode();canvas.getContext=()=>ctx;
 for(const id of ['#profile','#theme','#seed','#mode','#hero-class','#map-toggle','#next','#resume','#pause','#music-toggle','#music-volume','#effects-toggle','#effects-volume','#play-seed','#generate','#status','#frame-profile','#frame-profile-restart'])nodes.set(id,makeNode());
 for(const id of ['#mobile-control-mode','#modern-touch-controls','.touch-controls.legacy','#mobile-stick','#stick-base','#stick-knob','#mobile-action'])nodes.set(id,makeNode());
 nodes.get('#frame-profile-restart').hidden=true;
 nodes.get('#mobile-control-mode').value='modern';
 nodes.set('#game',canvas);
 nodes.get('#profile').value='precision';nodes.get('#theme').value='forest';nodes.get('#mode').value='campaign';nodes.get('#hero-class').value='strider';
 const touch=['ArrowLeft','ArrowRight','Space','ShiftLeft'].map(key=>{
  const n=makeNode();n.dataset.key=key;return n;
 });
 let nextFrame=null,frameRequests=0,pendingId=null;
 const window={location:{search:query},setTimeout(){},matchMedia:()=>({matches:reducedMotion}),addEventListener:(name,fn)=>events.set(name,fn)};
 const document={
  hidden:false,
  querySelector:(selector)=>nodes.get(selector),
  querySelectorAll:(selector)=>selector==='[data-key]'?touch:[],
  addEventListener:(name,fn)=>events.set('document:'+name,fn)
 };
 const sandbox={window,document,PlatformFactory,Date,Math,console,
  requestAnimationFrame(fn){pendingId=frameRequests++;nextFrame=fn;return pendingId},
  cancelAnimationFrame(id){if(id===pendingId){nextFrame=null;pendingId=null}},
  localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,val)=>storage.set(key,val)}
 };
 if(storageDenied)Object.defineProperty(sandbox,'localStorage',{get(){throw new Error('storage access denied')}});
 vm.createContext(sandbox);vm.runInContext(inline[1],sandbox,{filename:'index.html'});
 function read(expression){return vm.runInContext(expression,sandbox)}
 let time=0;
 function frames(hz,count){for(let i=0;i<count;i++){assert.ok(nextFrame,'animation loop stopped');time+=1000/hz;const fn=nextFrame;nextFrame=null;pendingId=null;fn(time)}}
 function key(code){events.get('keydown')({code,repeat:false,preventDefault(){}})}
 return {read,frames,key,events,nodes,touch,storage,window,document,get frameRequests(){return frameRequests},get pendingFrame(){return nextFrame!==null}};
}

// Opt-in local RAF interval profile: no synthetic samples are claimed as physical-device evidence.
{
 const normal=boot(false,'?seed=18484&theme=forest');
 const measured=boot(false,'?seed=18484&theme=forest&qa-frame-profile=1');
 const snapshot=()=>JSON.parse(measured.read('JSON.stringify(window.PlatformFrameTimingEvidence.snapshot())'));
 assert.equal(normal.read('typeof window.PlatformFrameTimingEvidence'),'undefined');
 assert.equal(normal.nodes.get('#frame-profile-restart').hidden,true);
 assert.equal(normal.nodes.get('#frame-profile-restart').listeners.has('click'),false);
 assert.equal(measured.nodes.get('#frame-profile-restart').hidden,false);
 measured.frames(60,12);normal.frames(60,12);
 assert.equal(snapshot().sample_count,11);assert.equal(snapshot().statistics,null);
 assert.equal(measured.read('JSON.stringify({world,hero,frame,elapsedFrames})'),
  normal.read('JSON.stringify({world,hero,frame,elapsedFrames})'),'Profiling must not alter gameplay');
 measured.key('KeyP');measured.frames(30,8);assert.equal(snapshot().sample_count,0);
 measured.key('KeyP');measured.frames(60,121);
 let result=snapshot();assert.equal(result.complete,true);assert.equal(result.sample_count,120);
 assert.ok(Math.abs(result.statistics.median_ms-1000/60)<1e-8);
 assert.ok(Math.abs(result.statistics.p95_ms-1000/60)<1e-8);
 assert.equal(result.gpu_time_verified,false);assert.equal(result.physical_device_verified,false);
 assert.equal(result.context.seed,18484);
 measured.frames(30,20);assert.deepEqual(snapshot(),result,'A completed sample is frozen');
 const marker='Frame profile (browser callbacks only; no GPU timing):\n';
 assert.ok(measured.nodes.get('#frame-profile').textContent.startsWith(marker));
 assert.deepEqual(JSON.parse(measured.nodes.get('#frame-profile').textContent.slice(marker.length)),result);
 const gameBefore=measured.read('JSON.stringify({world,hero,frame,elapsedFrames,paused})');
 measured.nodes.get('#frame-profile-restart').fire('click');
 assert.equal(snapshot().sample_count,0);
 assert.equal(snapshot().context,null);
 assert.equal(snapshot().statistics,null);
 assert.equal(measured.read('JSON.stringify({world,hero,frame,elapsedFrames,paused})'),gameBefore);
 measured.frames(30,121);
 assert.ok(Math.abs(snapshot().statistics.median_ms-1000/30)<1e-8);
 assert.equal(snapshot().sample_count,120);
 measured.key('KeyT');assert.equal(snapshot().sample_count,0);
 measured.frames(60,10);
 measured.document.hidden=true;measured.events.get('document:visibilitychange')();
 assert.equal(snapshot().sample_count,0);
 measured.document.hidden=false;measured.events.get('document:visibilitychange')();measured.key('KeyP');
 measured.frames(30,121);assert.ok(Math.abs(snapshot().statistics.median_ms-1000/30)<1e-8);
 measured.events.get('resize')();assert.equal(snapshot().sample_count,0);
 measured.frames(60,5);measured.read('frameProfileRecord(NaN)');assert.equal(snapshot().sample_count,0);
 measured.frames(60,6);measured.read('cameraMotionPreference.matches=true');measured.frames(60,1);
 assert.equal(snapshot().sample_count,0);assert.equal(snapshot().context.reduced_motion,true);
 measured.frames(60,5);measured.key('KeyM');measured.frames(60,1);
 assert.equal(snapshot().sample_count,0);assert.equal(snapshot().context.map_visible,true);
}
console.log('PASS: bounded opt-in callback profile, context isolation, pause/visibility resets and gameplay isolation');

// Route map legend and markers must differ by shape, not just color.
{
 const game=boot();
 const before=game.read('JSON.stringify({world,hero,camera})');
 const result=JSON.parse(game.read(`(()=>{
  const names=['fillRect','moveTo','lineTo','fillText'],saved=names.map(n=>ctx[n]);
  const shapes=[];let calls=[];
  try{
   for(const name of names)ctx[name]=(...args)=>calls.push([name,...args]);
   for(const kind of ['secret','spikes','checkpoint','exit']){
    calls=[];drawRouteMarker(kind,10,20,10,12);shapes.push(calls);
   }
   calls=[];drawMinimap();
   return JSON.stringify({shapes,labels:calls.filter(c=>c[0]==='fillText').map(c=>c[1])});
  }finally{names.forEach((name,i)=>ctx[name]=saved[i]);}
 })()`));
 assert.equal(new Set(result.shapes.map(s=>JSON.stringify(s))).size,4,'Four distinct monochrome silhouettes');
 for(const label of ['STAGE ROUTE','SECRET','SPIKES','CHECKPOINT','EXIT'])assert.ok(result.labels.includes(label));
 assert.equal(game.read('JSON.stringify({world,hero,camera})'),before,'Map rendering must not mutate gameplay');
}
console.log('PASS: route map has four distinct silhouettes and a matching legend');

// Spike artwork should match the hazard's collision rectangle at the camera offset.
{
 const game=boot();
 const before=game.read('JSON.stringify({world,hero,camera})');
 const samples=JSON.parse(game.read(`(()=>{
  const original=rect,move=ctx.moveTo,line=ctx.lineTo,savedCamera=camera;
  camera=37.25;
  const rows=[];
  try{
   for(const h of [world.hazards[0],{x:100,y:300,w:25,h:13}]){
    const paths=[],bases=[];
    rect=(x,y,w,h,c)=>bases.push([x,y,w,h]);
    ctx.moveTo=(x,y)=>paths.push([x,y]);
    ctx.lineTo=(x,y)=>paths.push([x,y]);
    drawSpikeHazard(h);
    rows.push({h,camera,paths,bases});
   }
   return JSON.stringify(rows);
  }finally{rect=original;ctx.moveTo=move;ctx.lineTo=line;camera=savedCamera;}
 })()`));
 for(const {h,camera,paths,bases} of samples){
  const left=h.x-camera,right=left+h.w,bottom=h.y+h.h;
  assert.equal(paths.length,Math.ceil(h.w/11)*3);
  assert.ok(paths.every(([x,y])=>x>=left-1e-8&&x<=right+1e-8&&y>=h.y&&y<=bottom));
  assert.equal(paths[1][1],h.y,'Spike top is the collision top');
  assert.equal(paths.at(-1)[0],right,'Final spike stops at hazard edge');
  assert.deepEqual(bases,[[h.x,bottom-Math.min(5,h.h),h.w,Math.min(5,h.h)]]);
 }
 assert.equal(game.read('JSON.stringify({world,hero,camera})'),before,'Draw must not mutate gameplay');
 game.read('draw()');
}
console.log('PASS: spike silhouette matches collision bounds');
// Fixed checkpoint symbols remain distinct without color or animation.
{
 const game=boot();
 const snapshot=game.read('JSON.stringify({world,hero,checkpointIndex})');
 const samples=JSON.parse(game.read(`(()=>{
  const original=rect;const rows=[];
  try{
   for(const active of [false,true]){
    const calls=[];rect=(x,y,w,h,c)=>calls.push([x,y,w,h,c]);
    drawCheckpointFlag({flagX:100,y:300},active);
    rows.push({active,calls});
   }
   return JSON.stringify(rows);
  }finally{rect=original;}
 })()`));
 const [inactive,active]=samples;
 assert.notDeepEqual(inactive.calls.map(x=>x.slice(0,4)),active.calls.map(x=>x.slice(0,4)),
  'Checkpoint state must remain distinguishable without color');
 for(const sample of samples){
  assert.ok(sample.calls.some(x=>x[4]==='#23213b'),'Dark border present');
  assert.ok(sample.calls.some(x=>x[4]==='#fff5d5'),'Light state marker present');
  assert.ok(sample.calls.every(([x,y,w,h])=>x>=99&&x+w<=126&&y>=234&&y+h<=300),
    'Checkpoint illustration remains bounded');
 }
 assert.equal(game.read('JSON.stringify({world,hero,checkpointIndex})'),snapshot,'Visuals must not mutate gameplay');
 game.read('draw()');
}
console.log('PASS: outlined checkpoint flag state symbols are static and visual-only');
// Adaptive camera contract: bounded, deterministic and respectful of reduced motion.
{
 // Backgrounding must also cancel captured legacy touch buttons and release their pointer ownership.
{
 const mobile=boot();
 const left=mobile.touch.find(button=>button.dataset.key==='ArrowLeft');
 left.fire('pointerdown',{pointerId:17});
 assert.ok(mobile.read("keys.has('ArrowLeft')"),'Touch press must activate its movement key');
 assert.ok(left.hasPointerCapture(17),'Touch button must capture its active pointer');
 mobile.read('document.hidden=true');
 mobile.events.get('document:visibilitychange')();
 assert.equal(mobile.read('pointerCodes.size'),0,'Backgrounding clears touch pointer ownership');
 assert.equal(mobile.read('keys.size'),0,'Backgrounding clears the held touch movement key');
 assert.equal(left.hasPointerCapture(17),false,'Backgrounding releases the captured touch pointer');
}

// Hidden tabs must not acquire new touch pointers or queue actions.
{
 const mobile=boot();
 mobile.read('document.hidden=true');
 mobile.events.get('document:visibilitychange')();
 const stick=mobile.nodes.get('#mobile-stick'),action=mobile.nodes.get('#mobile-action');
 stick.fire('pointerdown',{pointerId:21,clientX:10,clientY:10});
 stick.fire('pointermove',{pointerId:21,clientX:60,clientY:10});
 action.fire('pointerdown',{pointerId:22,clientX:10,clientY:10});
 action.fire('pointermove',{pointerId:22,clientX:60,clientY:10});
 action.fire('pointerup',{pointerId:22});
 mobile.touch[1].fire('pointerdown',{pointerId:23});
 assert.equal(mobile.read('stickPointer'),null);
 assert.equal(mobile.read('actionPointer'),null);
 assert.equal(mobile.read('keys.size'),0);
 assert.equal(mobile.read('pointerCodes.size'),0);
 assert.equal(mobile.read('pendingTap'),false);
 assert.equal(mobile.read('pendingSwipe'),0);
 assert.equal(stick.hasPointerCapture(21),false);
 assert.equal(action.hasPointerCapture(22),false);
 assert.equal(mobile.touch[1].hasPointerCapture(23),false);
}

// Background/resume must preserve one RAF chain, clear held input and require explicit resume.
{
 const resumed=boot();
 assert.equal(resumed.frameRequests,1,'Startup creates exactly one animation-frame chain');
 resumed.key('ArrowRight');
 resumed.read('document.hidden=true');
 resumed.events.get('document:visibilitychange')();
 assert.equal(resumed.pendingFrame,false,'Backgrounding cancels pending frame, including ID zero');
 assert.equal(resumed.read('keys.size'),0,'Backgrounding clears held controls');
 assert.equal(resumed.read('paused'),true,'Backgrounding pauses gameplay');
 resumed.key('ArrowRight');
 resumed.key('KeyP');
 assert.equal(resumed.read('keys.size'),0,'Hidden keydown must not restore movement');
 assert.equal(resumed.read('paused'),true,'Hidden keydown must not resume gameplay');
 resumed.read('document.hidden=false');
 resumed.events.get('document:visibilitychange')();
 assert.equal(resumed.pendingFrame,true,'Returning schedules a frame');
 const resumedRequests=resumed.frameRequests;
 resumed.events.get('document:visibilitychange')();
 assert.equal(resumed.frameRequests,resumedRequests,'Repeated visible event must not duplicate scheduling');
 assert.equal(resumed.read('paused'),true,'Returning to the tab must not unexpectedly unpause gameplay');
 resumed.key('KeyP');
 assert.equal(resumed.read('paused'),false,'Player can explicitly resume after returning');
 const before=resumed.frameRequests;
 resumed.frames(60,5);
 assert.equal(resumed.frameRequests-before,5,'Each resumed frame schedules exactly one successor; no duplicate RAF loops');
}

const game=boot();
 const hero={x:420,w:32,vx:8};
 // The simulated browser runs in a separate VM. Set its hero explicitly.
 game.read('Object.assign(hero,'+JSON.stringify(hero)+')');
 const normal=game.read('PlatformFactory.followCamera(200,hero,2400,800)');
 const repeated=game.read('PlatformFactory.followCamera(200,hero,2400,800)');
 const reduced=game.read('PlatformFactory.followCamera(200,hero,2400,800,{reducedMotion:true})');
 const snapped=game.read('PlatformFactory.followCamera(200,hero,2400,800,{snap:true})');
 assert.ok(normal>reduced,'Rightward motion must lead the reduced-motion camera');
 assert.equal(snapped,180,'Snap uses the centered target plus capped lookahead');
 game.read('hero.vx=-8');
 assert.equal(game.read('PlatformFactory.followCamera(200,hero,2400,800,{reducedMotion:true})'),reduced,
  'Reversing velocity must not shift the reduced-motion target');
 assert.ok(game.read('PlatformFactory.followCamera(200,hero,2400,800)')<reduced,
  'Leftward motion must lead in the opposite direction');
 assert.equal(normal,repeated,'Camera output must be deterministic for identical inputs');
 assert.ok(normal>=0&&normal<=1600,'Camera must stay inside world bounds');
 assert.ok(reduced>=0&&reduced<=1600,'Reduced-motion camera must stay inside world bounds');
 assert.ok(Math.abs(reduced-snapped)<=800,'Reduced-motion camera must remain bounded around the hero');
 assert.equal(game.read('PlatformFactory.followCamera(900,{x:20,w:32,vx:-8},400,800)'),0,
  'Camera must clamp to zero for a viewport wider than the world');
 assert.equal(game.read('PlatformFactory.followCamera(100,{x:20,w:0,vx:0},2400,800)'),100,
  'Invalid hero geometry must not move the camera');
}
// Decorative weather must freeze for reduced-motion users without freezing physics.
for(const reduced of [false,true]){
 const game=boot(reduced);
 game.read('globalThis.weatherFrames=[];globalThis.originalWeather=PlatformFactory.weatherParticle');
 // The shared generator is restored even if the assertion fails.
 try{
  game.read('PlatformFactory.weatherParticle=(...args)=>{weatherFrames.push(args[2]);return originalWeather(...args)}');
  game.frames(60,5);
  assert.ok(game.read('weatherFrames.length')>0,'Weather must still render');
  assert.equal(game.read('weatherFrames.every(value=>value===0)'),reduced,'Only reduced-motion weather should stay static');
  assert.ok(game.read('elapsedFrames')>0,'Reduced motion must not freeze gameplay');
 }finally{game.read('PlatformFactory.weatherParticle=originalWeather')}
}
// Reduced motion suppresses decorative pickup bob and particle bursts, not game state.
for(const reduced of [false,true]){
 const game=boot(reduced);
 game.read('frame=13;particles=[]');
 for(const [rate,amplitude] of [[.07,3],[.08,4],[.045,5]]){
  const y=game.read(`pickupVisualY(220,100,${rate},${amplitude})`);
  assert.equal(y,reduced?220:220+Math.sin(13*rate+100)*amplitude,'Pickup bob follows motion preference');
 }
 const before=game.read('JSON.stringify({hero,world,score})');
 game.read("burst(100,220,'#ffecaa',5)");
 assert.equal(game.read('particles.length'),reduced?0:5,'Only decorative bursts are suppressed');
 assert.equal(game.read('JSON.stringify({hero,world,score})'),before,'Visual helpers cannot change gameplay state');
 game.frames(60,5);
 assert.ok(game.read('elapsedFrames')>0,'Physics must continue under both motion preferences');
 // A live preference change takes effect without restarting the run.
 game.read('cameraMotionPreference.matches=true;particles=[]');
 game.read("burst(100,220,'#ffecaa',5)");
 assert.equal(game.read('particles.length'),0);
 assert.equal(game.read('pickupVisualY(220,100,.07,3)'),220);
}
const a=boot();
assert.equal(a.read('world.hazards.length'),5);
assert.equal(a.read('showMap'),false);
a.key('KeyM');assert.equal(a.read('showMap'),true,'M toggles the navigation map');
a.frames(60,2);
a.nodes.get('#map-toggle').fire('click');
assert.equal(a.read('showMap'),false,'Map button hides the same stage map');
assert.equal(a.read('world.relics.length'),3);
a.nodes.get('#seed').value='123456';
a.nodes.get('#play-seed').fire('click');
assert.equal(a.read('seed'),123456,'Seed input must reproduce a stage');
const before=a.read('JSON.stringify(world.platforms)');
a.key('KeyT');
assert.equal(a.read('JSON.stringify(world.platforms)'),before,'T must restart the same geometry');
a.nodes.get('#seed').value='-2';a.nodes.get('#play-seed').fire('click');
assert.equal(a.read('seed'),123456,'Invalid seed must not replace level');
a.frames(60,70);
const elapsed=a.read('elapsedFrames');
assert.ok(elapsed>=66&&elapsed<=70,'Physics must advance ~60 fixed steps per second');
a.key('KeyP');
assert.equal(a.read('paused'),true);
a.frames(60,25);
assert.equal(a.read('elapsedFrames'),elapsed,'Paused stage time must not advance');
a.key('KeyP');assert.equal(a.read('paused'),false);
a.touch[1].fire('pointerdown');
a.frames(60,10);
a.touch[1].fire('pointerup');
assert.ok(a.read('hero.x')>80,'Onscreen right button must move the hero');
a.read('void 0');
const b=boot();b.nodes.get('#seed').value='123456';b.nodes.get('#play-seed').fire('click');
const c=boot();c.nodes.get('#seed').value='123456';c.nodes.get('#play-seed').fire('click');
b.key('KeyD');c.key('KeyD');
b.frames(60,61);c.frames(120,121);
assert.ok(Math.abs(b.read('hero.x')-c.read('hero.x'))<10,'Gameplay speed must not double at 120Hz');
b.read('hero.x=world.finish-30;hero.y=world.platforms[world.platforms.length-1].y-42;hero.vy=0;hero.vx=0;hero.onGround=true');
b.frames(60,2);
assert.equal(b.read('won'),false,'Sentinel must seal the portal until defeated');
// The boss needs three distinct stomp events (each with a recovery window).
assert.equal(b.read("PlatformFactory.strikeBoss(world.boss,'stomp')"),'hit');
assert.equal(b.read("PlatformFactory.strikeBoss(world.boss,'stomp')"),null,'Boss cooldown must reject duplicate hit');
b.read('world.boss.hitCooldown=0');
assert.equal(b.read("PlatformFactory.strikeBoss(world.boss,'stomp')"),'hit');
b.read('world.boss.hitCooldown=0');
assert.equal(b.read("PlatformFactory.strikeBoss(world.boss,'stomp')"),'defeated');
b.read('hero.x=world.finish-30;hero.y=PlatformFactory.portalBounds(world).y-70;hero.vx=0;hero.vy=0;');
b.frames(60,2);
assert.equal(b.read('won'),false,'Crossing the portal X coordinate above its opening must not complete the stage');
b.read('hero.x=world.finish-30;hero.y=world.platforms.at(-1).y-42;hero.vx=0;hero.vy=0;');
b.frames(60,2);
assert.equal(b.read('won'),true,'Defeated sentinel must open the portal');
assert.ok(b.storage.size>0,'Best time saved when stage is completed');
assert.equal(b.read('medal'),'BRONZE','Ordinary completion should award a bronze medal');
assert.equal(b.read('campaignLevel'),0,'First world must be campaign stage zero');
assert.equal(b.nodes.get('#next').disabled,false,'Next button unlocks after Sentinel defeat');
const checkpoint=b.storage.get('platform-v07-campaign-checkpoint');
assert.ok(checkpoint,'Winning world one must persist resumable progress');
assert.equal(JSON.parse(checkpoint).level,1,'Resume checkpoint points to second world');
b.key('KeyN');
assert.equal(b.read('campaignLevel'),1,'N must enter world two');
assert.equal(b.read('world.theme'),'ember','Campaign rotates into Ember Canyons');
assert.equal(b.read('rootSeed'),123456,'Campaign retains original seed');
assert.equal(b.read('seed'),PlatformFactory.campaignStageSeed(123456,1));
assert.equal(b.read('won'),false,'Next world must start in playable state');
assert.equal(b.nodes.get('#next').disabled,true,'Next world button resets after transition');
b.key('KeyT');
assert.equal(b.read('campaignLevel'),1,'Retry must restart current world, not campaign');
b.read('world.boss.defeated=true;hero.x=world.finish-30;hero.y=world.platforms.at(-1).y-42;hero.vx=0;hero.vy=0;');
b.frames(60,2);
assert.equal(b.read('won'),true,'World two win condition');
b.key('KeyN');
assert.equal(b.read('campaignLevel'),2,'N must reach final world');
assert.equal(b.read('world.theme'),'twilight','Third world rotates to Twilight Peaks');
b.read('world.boss.defeated=true;hero.x=world.finish-30;hero.y=world.platforms.at(-1).y-42;hero.vx=0;hero.vy=0;');
b.frames(60,2);
assert.equal(b.read('won'),true,'Third world concludes campaign');
assert.equal(b.read('nextStage()'),false,'Final win cannot create a fourth level');
assert.ok(b.nodes.get('#status').textContent.includes('CAMPAIGN CLEARED'));
assert.equal(b.read('campaignTotals().retries'),0);
const restore=boot();
restore.storage.set('platform-v07-campaign-checkpoint',checkpoint);
restore.nodes.get('#resume').fire('click');
assert.equal(restore.read('campaignLevel'),1,'A fresh tab must resume at saved stage');
assert.equal(restore.read('rootSeed'),123456);
assert.equal(restore.read('world.theme'),'ember');
assert.equal(restore.read('won'),false);
{
 const timing=boot();
 timing.read('bestTime=null');
 for(const value of ['NaN','Infinity','-1','0','"5"']){
  timing.read('saveBest('+value+')');
  assert.equal(timing.read('bestTime'),null);
 }
 timing.read('saveBest(12.5)');
 assert.equal(timing.read('bestTime'),12.5);
 timing.read('saveBest(15)');
 assert.equal(timing.read('bestTime'),12.5);
 const key=timing.read('bestKey()');
 assert.equal(timing.storage.get(key),'12.5');
 timing.read('saveBest(NaN)');
 assert.equal(timing.storage.get(key),'12.5');
 timing.read('saveBest(10)');
 assert.equal(timing.storage.get(key),'10');
}
// Storage corruption or denial must not prevent a playable fresh session.
for(const raw of ['{', 'null', '[]', JSON.stringify({...JSON.parse(checkpoint),version:999}), JSON.stringify({...JSON.parse(checkpoint),level:99}), JSON.stringify({...JSON.parse(checkpoint),rootSeed:-1}),JSON.stringify({...JSON.parse(checkpoint),health:999}),JSON.stringify({...JSON.parse(checkpoint),stats:{...JSON.parse(checkpoint).stats,frames:0.5}}),JSON.stringify({...JSON.parse(checkpoint),profile:'constructor'})]){
 const fresh=boot();
 fresh.storage.set('platform-v07-campaign-checkpoint',raw);
 const seedBefore=fresh.read('seed');
 assert.equal(fresh.read('resumeCampaign()'),false);
 assert.equal(fresh.read('seed'),seedBefore);
 assert.equal(fresh.storage.get('platform-v07-campaign-checkpoint'),raw);
 fresh.frames(60,3);
 assert.ok(fresh.read('elapsedFrames')>0);
}
{
 const denied=boot();
 denied.read("localStorage.getItem=()=>{throw new Error('storage denied')};localStorage.setItem=()=>{window.writeAttempts=(window.writeAttempts||0)+1;throw new Error('quota exceeded')}");
 assert.equal(denied.read('resumeCampaign()'),false);
 assert.equal(denied.read('campaignCount'),3);
 assert.equal(denied.read('campaignLevel'),0);
 denied.read('window.writeAttempts=0');
 denied.read('saveCampaignCheckpoint()');
 assert.equal(denied.read('window.writeAttempts'),1,'Checkpoint must attempt storage even when quota is exhausted');
 denied.frames(60,3);
 assert.ok(denied.read('elapsedFrames')>0);
}
// Browsers can deny the localStorage property itself before the first script runs.
{
 const deniedAtBoot=boot(false,'',true);
 assert.equal(deniedAtBoot.read('bestTime'),null,'Unavailable storage must not produce a best time');
 assert.equal(deniedAtBoot.read('campaignLevel'),0);
 assert.equal(deniedAtBoot.read('resumeCampaign()'),false);
 assert.equal(deniedAtBoot.pendingFrame,true,'Unavailable storage must not prevent startup');
 deniedAtBoot.frames(60,4);
 assert.ok(deniedAtBoot.read('elapsedFrames')>0,'Fresh gameplay remains playable without storage');
 assert.equal(deniedAtBoot.storage.size,0);
}
const single=boot();
single.nodes.get('#mode').value='single';
single.nodes.get('#mode').fire('change');
assert.equal(single.read('campaignCount'),1);
single.read('world.boss.defeated=true;hero.x=world.finish-30;hero.y=world.platforms.at(-1).y-42;hero.vx=0;hero.vy=0;');
single.frames(60,3);
assert.equal(single.read('won'),true);
assert.equal(single.read('nextStage()'),false,'Single stage mode must not advance campaign');
const d=boot();
assert.equal(d.read('hero.health'),3);
d.read("hurt('test strike',false)");
assert.equal(d.read('hero.health'),2,'A hit costs one heart');
d.read("hurt('test strike',false)");
assert.equal(d.read('hero.health'),2,'Invulnerability prevents multi-hit');
d.read('hero.invuln=0');
d.read("hurt('test strike',false)");
d.read('hero.invuln=0');
d.read("hurt('test strike',false)");
assert.equal(d.read('hero.health'),3,'Third hit restores hearts after checkpoint respawn');
assert.equal(d.read('deaths'),1,'Third hit must count as retry');
// Exercise all themed device paths through an actual simulated game frame.
for(const [theme,kind] of [['forest','mushroom'],['ember','vent'],['twilight','updraft']]){
 const t=boot();
 t.nodes.get('#theme').value=theme;t.nodes.get('#theme').fire('change');
 assert.equal(t.read('world.biomeDevices[0].kind'),kind);
 t.read('hero.invuln=0;hero.vy=1;hero.onGround=true;hero.support=world.platforms[1];'+
  'hero.x=world.biomeDevices[0].x+3;hero.y=world.platforms[1].y-hero.h;');
 if(kind==='ember')t.read('world.biomeDevices[0].phase=0;frame=0');
 t.frames(60,3);
 assert.ok(Number.isFinite(t.read('hero.x'))&&Number.isFinite(t.read('hero.y')));
}
// Dash via keyboard and onscreen pointer has real movement and cooldown.
const z=boot();
const startX=z.read('hero.x');
z.key('ShiftLeft');z.frames(60,4);
assert.ok(z.read('hero.x')>startX+20,'Keyboard dash should move player quickly');
assert.ok(z.read('hero.dashCooldown')>60,'Strider dash should enforce shorter class-specific cooldown');
z.events.get('keyup')({code:'ShiftLeft'});
z.touch[3].fire('pointerdown');z.frames(60,4);z.touch[3].fire('pointerup');
assert.ok(z.read('hero.dashCooldown')>50,'Touch dash must use same class cooldown');
// Health pickup should heal and disappear; at full health it remains available.
z.read('hero.health=1;hero.invuln=0;hero.dashFrames=0;hero.dashCooldown=0;hero.vx=0;'+
 'hero.x=world.hearts[0].x-10;hero.y=world.hearts[0].y-10;hero.vy=0;');
z.frames(60,3);
assert.equal(z.read('hero.health'),2,'World heart pickups should heal player');
assert.equal(z.read('world.hearts[0].got'),true,'Used heart should disappear');
// Dash through a Sentinel pulse parries it; ordinary pulse contact costs a heart.
z.read('hero.x=world.boss.min-40;hero.y=world.boss.y+15;hero.vx=0;hero.vy=0;hero.invuln=0;'+
 'hero.dashFrames=6;hero.dashDir=1;hero.dashCooldown=90;'+
 'world.boss.shots=[{x:hero.x+6,y:hero.y,w:17,h:13,vx:-4.8}];');
const parryScore=z.read('score');
z.frames(60,2);
assert.equal(z.read('score'),parryScore+1,'Dash must parry energy projectile');
assert.equal(z.read('world.boss.shots.length'),0,'Parried projectile removed');
z.read('hero.x=world.boss.min-40;hero.y=world.boss.y+15;hero.vx=0;hero.vy=0;hero.invuln=0;'+
 'hero.dashFrames=0;world.boss.shots=[{x:hero.x+6,y:hero.y,w:17,h:13,vx:-4.8}];');
z.frames(60,2);
assert.equal(z.read('hero.health'),1,'Normal energy projectile must damage player');
// Real browser-gameplay script integration: hero selection, movement and
// guarded checkpoints. The mock canvas renders but doesn't test aesthetics.
const sky=boot();
sky.nodes.get('#hero-class').value='skybound';sky.nodes.get('#hero-class').fire('change');
assert.equal(sky.read('hero.heroClass'),'skybound');
assert.equal(sky.read('hero.maxAirJumps'),1);
sky.frames(60,4); // settle on the starting platform
sky.key('Space');sky.frames(60,5);
sky.events.get('keyup')({code:'Space'});sky.frames(60,3);
sky.key('Space');sky.frames(60,2);
assert.equal(sky.read('hero.airJumps'),1,'Skybound can make a genuine second midair jump');
assert.ok(sky.read('hero.vy')<0,'Double jump produces an upward impulse');
sky.events.get('keyup')({code:'Space'});
const bul=boot();
bul.nodes.get('#hero-class').value='bulwark';bul.nodes.get('#hero-class').fire('change');
assert.equal(bul.read('hero.health'),5);
bul.read("hurt('test hit',false)");
assert.equal(bul.read('hero.health'),4);
bul.read('hero.health=0');
bul.read("die('test respawn',false)");
assert.equal(bul.read('hero.health'),5,'Bulwark returns with five health after a retry');
const str=boot();
assert.equal(str.read('hero.dashRecovery'),70);
assert.equal(str.read('hero.dashDuration'),13);
str.read('hero.x=world.caches[0].x-7;hero.y=world.caches[0].y-14;'+
 'hero.vy=0;hero.vx=0;hero.dashFrames=6;hero.dashDir=1;');
const beforeCache=str.read('score');
str.frames(60,2);
assert.equal(str.read('world.caches[0].opened'),true,'Dash opens a hidden cache');
assert.equal(str.read('score'),beforeCache+7,'Secret cache grants exactly seven points');
str.frames(60,4);
assert.equal(str.read('score'),beforeCache+7,'Opened cache never scores again');
// Player class must survive inter-level transitions and local-storage restore.
const saved=boot();
saved.nodes.get('#hero-class').value='bulwark';saved.nodes.get('#hero-class').fire('change');
saved.read('world.boss.defeated=true;hero.x=world.finish-30;hero.y=world.platforms.at(-1).y-42;hero.vx=0;hero.vy=0;');
saved.frames(60,4);
assert.equal(saved.read('won'),true);
const checkpointV08=saved.storage.get('platform-v07-campaign-checkpoint');
assert.ok(checkpointV08);
assert.equal(JSON.parse(checkpointV08).heroClass,'bulwark');
saved.key('KeyN');
assert.equal(saved.read('hero.heroClass'),'bulwark','Next level retains chosen class');
assert.equal(saved.read('hero.maxHealth'),5);
const restored=boot();
restored.storage.set('platform-v07-campaign-checkpoint',checkpointV08);
restored.nodes.get('#resume').fire('click');
assert.equal(restored.read('hero.heroClass'),'bulwark','Resume restores selected hero');
assert.equal(restored.read('hero.maxHealth'),5);
assert.equal(restored.read('campaignLevel'),1);
// Real browser-game script: contract awards the bonus after the required
// actions and never repeats; combo multipliers change scoring only on chains.
const mission=boot();
const kind=mission.read('world.contract.kind');
mission.read("world.shards.slice(0,12).forEach(s=>s.got=true);"+
 "world.relics.slice(0,2).forEach(r=>r.got=true);"+
 "world.caches.slice(0,2).forEach(c=>c.opened=true);runStats.stomps=3;");
assert.ok(['shards','relics','caches','stomps'].includes(kind));
const missionScore=mission.read('score');
mission.frames(60,3);
assert.equal(mission.read('world.contract.completed'),true,
 'Browser runtime must award the seeded challenge');
assert.equal(mission.read('score'),missionScore+12);
mission.frames(60,3);
assert.equal(mission.read('score'),missionScore+12,'Bonus never duplicates');
const comboGame=boot();
for(let i=1;i<=2;i++){
 comboGame.read("hero.x=world.boss.min-110;hero.y=world.boss.y+15;"+
  "hero.vx=0;hero.vy=0;hero.invuln=0;hero.dashFrames=6;hero.dashDir=1;"+
  "hero.dashCooldown=90;world.boss.shots=[{x:hero.x+6,y:hero.y,w:17,h:13,vx:-4.8}];");
 comboGame.frames(60,2);
 assert.equal(comboGame.read('combo.count'),i,'Consecutive projectile parries multiply');
}
assert.equal(comboGame.read('runStats.parries'),2);
assert.equal(comboGame.read('score'),3,'First parry scores 1, second scores 2');
comboGame.read('hero.invuln=0;hero.health=3;');
comboGame.read("hurt('test damage',false)");
assert.equal(comboGame.read('combo.count'),0,'Taking damage breaks combo');
console.log('PASS: simulated browser campaign, three heroes, challenge completion, combo scoring and controls');

const multi=boot(),rightButton=multi.touch[1];
const heldRight=()=>multi.read("keys.has('ArrowRight')");
rightButton.fire('pointerdown',{pointerId:1});
rightButton.fire('pointerdown',{pointerId:2});
rightButton.fire('pointerup',{pointerId:1});
assert.ok(heldRight(),'second finger retains movement');
multi.key('ArrowRight');
rightButton.fire('lostpointercapture',{pointerId:2});
assert.ok(heldRight(),'keyboard retains movement');
rightButton.fire('pointerdown',{pointerId:3});
multi.events.get('keyup')({code:'ArrowRight'});
assert.ok(heldRight(),'releasing keyboard preserves touch');
rightButton.fire('pointercancel',{pointerId:3});
assert.equal(heldRight(),false);
for(const action of ['togglePause(true)','reset(42)','blur']){
 multi.key('ArrowRight');rightButton.fire('pointerdown');
 if(action==='blur')multi.events.get('blur')();else multi.read(action);
 assert.equal(multi.read('keys.size+pointerCodes.size+keyboardCodes.size'),0);
}
console.log('PASS: independent keyboard and multitouch ownership');

// Damage interrupts active dash and stale jump assistance; invulnerable hits do not.
const impact=boot();
impact.read('hero.dashFrames=8;hero.dashCooldown=50;hero.coyoteFrames=5;hero.jumpBufferFrames=6;hero.invuln=0;');
impact.read("hurt('dash impact',false)");
assert.equal(impact.read('hero.dashFrames+hero.coyoteFrames+hero.jumpBufferFrames'),0);
assert.equal(impact.read('hero.dashCooldown'),50,'Damage must not grant a free dash');
assert.equal(impact.read('hero.vy'),-6,'Damage retains knockback');
impact.read('hero.dashFrames=4;');
assert.equal(impact.read("hurt('ignored impact',false)"),false);
assert.equal(impact.read('hero.dashFrames'),4);
impact.read("die('fall during dash',false)");
assert.equal(impact.read('hero.dashFrames'),0,'Respawn must not continue an old dash');
assert.equal(impact.read('hero.vx'),0);
console.log('PASS: damage and respawn interrupt dash momentum');

// Retrying a stage restores its entry health, not damage or healing from the discarded attempt.
const retryHealth=boot();
retryHealth.read('hero.health=1');retryHealth.key('KeyT');
assert.equal(retryHealth.read('hero.health'),3,'Retry restores initial stage health');
retryHealth.read('loadLevel(1,2);hero.health=3');retryHealth.key('KeyT');
assert.equal(retryHealth.read('hero.health'),2,'Retry cannot farm healing across attempts');
assert.equal(retryHealth.read('campaignLevel'),1);
retryHealth.read('hero.health=1');retryHealth.key('KeyT');
assert.equal(retryHealth.read('hero.health'),2,'Repeated retry retains stage entry health');
console.log('PASS: stage retry restores entry health');

// Two simultaneous modern touch pointers must keep movement and action ownership independent.
const dual=boot(),dualStick=dual.nodes.get('#mobile-stick'),dualAction=dual.nodes.get('#mobile-action');
dualStick.fire('pointerdown',{pointerId:41,clientX:50,clientY:50});
dualStick.fire('pointermove',{pointerId:41,clientX:95,clientY:50});
dualAction.fire('pointerdown',{pointerId:42,clientX:50,clientY:50});
assert.ok(dual.read("keys.has('ArrowRight')"),'Movement pointer remains active while action pointer is held');
dualAction.fire('pointercancel',{pointerId:42});
assert.ok(dual.read("keys.has('ArrowRight')"),'Cancelling action pointer must not cancel movement pointer');
assert.equal(dual.read('actionPointer'),null);
dualStick.fire('pointerup',{pointerId:41});
assert.equal(dual.read("keys.has('ArrowRight')"),false,'Movement releases when its own pointer ends');
dualAction.fire('pointerdown',{pointerId:43,clientX:50,clientY:50});
dualStick.fire('pointerdown',{pointerId:44,clientX:50,clientY:50});
dualStick.fire('pointermove',{pointerId:44,clientX:95,clientY:50});
dualAction.fire('pointerup',{pointerId:43});
assert.equal(dual.read('pendingTap'),true,'A valid action tap survives simultaneous movement');
assert.ok(dual.read("keys.has('ArrowRight')"),'Movement remains held after action tap release');
dualStick.fire('pointercancel',{pointerId:44});
assert.equal(dual.read("keys.has('ArrowRight')"),false);
console.log('PASS: independent simultaneous modern movement and action pointers');

const modern=boot(),stick=modern.nodes.get('#mobile-stick'),action=modern.nodes.get('#mobile-action');
stick.fire('pointerdown',{clientX:50,clientY:50});stick.fire('pointermove',{clientX:90,clientY:50});assert.ok(modern.read("keys.has('ArrowRight')"));modern.key('ArrowRight');stick.fire('pointercancel');assert.ok(modern.read("keys.has('ArrowRight')"),'Keyboard ownership survives touch cancellation');modern.events.get('keyup')({code:'ArrowRight'});assert.equal(modern.read("keys.has('ArrowRight')"),false);action.fire('pointerdown',{clientX:50,clientY:50});action.fire('pointermove',{clientX:95,clientY:50});assert.ok(modern.read("keys.has('ShiftLeft')"));action.fire('pointerup');assert.equal(modern.read("keys.has('ShiftLeft')"),false);

// A quick left swipe must retain its direction even after release.
const swipe=boot(),zone=swipe.nodes.get('#mobile-action');
zone.fire('pointerdown',{clientX:90,clientY:50});zone.fire('pointermove',{clientX:40,clientY:50});zone.fire('pointerup');
assert.equal(swipe.read('pendingSwipe'),-1);swipe.frames(60,4);assert.equal(swipe.read('hero.dashDir'),-1);
const tap=boot(),tapZone=tap.nodes.get('#mobile-action');tapZone.fire('pointerdown',{clientX:50,clientY:50});tapZone.fire('pointerup');assert.equal(tap.read('pendingTap'),true);tap.frames(60,4);assert.equal(tap.read('pendingTap'),false);
const blur=boot(),blurStick=blur.nodes.get('#mobile-stick');blurStick.fire('pointerdown',{clientX:50,clientY:50});blurStick.fire('pointermove',{clientX:90,clientY:50});blur.events.get('blur')();assert.equal(blur.read('stickPointer'),null);assert.equal(blur.read("keys.has('ArrowRight')"),false);

// Switching either touch layout must cancel every old pointer, not keyboard ownership.
const switching=boot(),mode=switching.nodes.get('#mobile-control-mode');
const floating=switching.nodes.get('#mobile-stick'),base=switching.nodes.get('#stick-base'),knob=switching.nodes.get('#stick-knob');
mode.value='legacy';mode.fire('change');
switching.touch[1].fire('pointerdown',{pointerId:7});switching.touch[2].fire('pointerdown',{pointerId:8});
switching.key('ArrowRight');
mode.value='modern';mode.fire('change');
assert.equal(switching.read('pointerCodes.size'),0);
assert.equal(switching.touch[1].hasPointerCapture(7),false);assert.equal(switching.touch[2].hasPointerCapture(8),false);
assert.equal(switching.read("keys.has('Space')"),false);
assert.equal(switching.read("keys.has('ArrowRight')"),true,'Mode switch must preserve actual keyboard ownership');
switching.events.get('keyup')({code:'ArrowRight'});
assert.equal(switching.read('keys.size'),0);
floating.getBoundingClientRect=()=>({left:25,top:10});
floating.fire('pointerdown',{pointerId:9,clientX:75,clientY:45});
assert.deepEqual([base.style.left,base.style.top,knob.style.left,knob.style.top],['50px','35px','50px','35px']);
floating.fire('pointermove',{pointerId:9,clientX:100,clientY:70});
assert.equal(knob.style.left,'75px');assert.equal(knob.style.top,'35px');
assert.equal(switching.read("keys.has('ArrowRight')"),true);
mode.value='legacy';mode.fire('change');
assert.equal(floating.hasPointerCapture(9),false);assert.equal(switching.read('keys.size'),0);
assert.deepEqual([base.style.left,base.style.top,knob.style.left,knob.style.top],['50%','50%','50%','50%']);
floating.fire('pointermove',{pointerId:9,clientX:120,clientY:45});assert.equal(switching.read('keys.size'),0,'Stale pointer must not re-enable movement');

for(const cancelType of ['pointercancel','lostpointercapture']){
 const cancelled=boot(),zone=cancelled.nodes.get('#mobile-action');
 zone.fire('pointerdown',{clientX:80,clientY:50});zone.fire('pointermove',{clientX:20,clientY:50});
 assert.equal(cancelled.read('pendingSwipe'),-1);zone.fire(cancelType);
 assert.equal(cancelled.read('pendingSwipe'),0);assert.equal(cancelled.read('pendingTap'),false);
 cancelled.frames(60,4);assert.equal(cancelled.read('hero.dashFrames'),0);
}
const hidden=boot();hidden.read('togglePause(true)');hidden.key('ArrowRight');hidden.read('document.hidden=true');
hidden.events.get('document:visibilitychange')();assert.equal(hidden.read('keys.size'),0,'Hidden paused tab must clear input as well');
console.log('PASS: touch mode handover, floating visual alignment and cancelled gesture cleanup');

const backdrop=boot();
assert.equal(backdrop.read('backdropSample(42,2)'),backdrop.read('backdropSample(42,2)'));
assert.notEqual(backdrop.read('backdropSample(42,2)'),backdrop.read('backdropSample(43,2)'));
assert.notEqual(backdrop.read('backdropSample(42,2)'),backdrop.read('backdropSample(42,3)'));
assert.ok(backdrop.read('backdropSample(-2,2)>=0 && backdropSample(-2,2)<1'));
backdrop.read('camera=100000;draw()');

const enemyArt=boot();
enemyArt.read('draw()');

const poses=boot();
for(const id of ['strider','skybound','bulwark']){
 poses.nodes.get('#hero-class').value=id;poses.nodes.get('#hero-class').fire('change');
 assert.equal(poses.read('heroAnimation.heroId'),id);
 assert.equal(poses.read('hero.w+","+hero.h'),'28,42');
 const variants=[
  ['hero.onGround=true;hero.vx=0;hero.invuln=0;hero.dashFrames=0;hero.landTicks=0','idle'],
  ['hero.vx=2;hero.gait=heroAnimation.stepPixels*2','run'],
  ['hero.onGround=false;hero.vy=-3','rise'],['hero.vy=4','fall'],
  ['hero.onGround=true;hero.landTicks=4','land'],
  ['hero.dashFrames=4;hero.dashDir=-1','dash'],
  ['hero.dashFrames=0;hero.invuln=85;hero.landTicks=0','hurt']
 ];
 for(const [setup,expected] of variants){
  poses.read(setup);
  assert.equal(poses.read('PlatformFactory.sampleHeroPose(heroAnimation,hero,frame).state'),expected);
  const snapshot=poses.read('JSON.stringify(hero)');
  poses.read('drawHeroSprite(hero,heroAnimation,frame)');
  assert.equal(poses.read('JSON.stringify(hero)'),snapshot,'Painting must not mutate physics');
  assert.equal(poses.read('ctx.globalAlpha'),1);
 }
 poses.read("die('test',false)");
 assert.equal(poses.read('hero.gait+hero.landTicks'),0,'Respawn resets visual motion');
}
console.log('PASS: actual gameplay renderer draws seven visual poses for all three classes');

// Terrain decoration must render in every biome, including narrow platforms and distant cameras.
const terrainArt=boot();
for(const theme of ['forest','ember','twilight']){
 terrainArt.read("world.theme="+JSON.stringify(theme)+";world.platforms=[{x:0,y:300,w:7,h:8},{x:30,y:320,w:85,h:60}];camera=0;draw()");
 terrainArt.read('camera=100000;draw()');
}

const scenery=boot();
for(const theme of ['forest','ember','twilight']){
 scenery.read("world.theme="+JSON.stringify(theme)+";world.decorations=[{type:0,x:100,y:300,height:50},{type:1,x:160,y:300},{type:2,x:220,y:300}];camera=0;frame=0;draw();frame=16;draw();camera=100000;draw()");
}

const wind=boot();
wind.read("world.biomeDevices=[{kind:'updraft',x:hero.x-100,y:hero.y-100,w:300,h:300}];hero.vy=-12;hero.onGround=false;hero.support=null;update()");
assert.ok(wind.read('hero.vy < -7'),'Updraft must not brake a strong jump');

const motionGuard=boot();
assert.equal(motionGuard.read("(()=>{const e={kind:'hopper',x:10,min:0,max:100,dir:1,y:20,originY:20,phase:NaN};return !PlatformFactory.advanceEnemy(e,10)&&e.x===10&&e.y===20})()"),true);
assert.equal(motionGuard.read("(()=>{const e={kind:'glider',x:10,min:0,max:100,dir:1,y:20,originY:20,phase:0};return PlatformFactory.advanceEnemy(e,10)&&Number.isFinite(e.y)&&e.x>10})()"),true);

const patrolEdges=boot();
assert.equal(patrolEdges.read("(()=>{const e={x:99,min:0,max:100,dir:1};PlatformFactory.advanceEnemy(e,0);return e.x===100&&e.dir===-1})()"),true);
assert.equal(patrolEdges.read("(()=>{const e={x:50,min:0,max:100,dir:0};PlatformFactory.advanceEnemy(e,0);return e.x>50&&e.dir===1})()"),true);
assert.equal(patrolEdges.read("(()=>{const e={x:10,min:10,max:10,dir:-1};PlatformFactory.advanceEnemy(e,0);return e.x===10})()"),true);

const dashGuard=boot();
assert.equal(dashGuard.read("(()=>{const h={dashFrames:5,dashDir:NaN,vx:2,vy:0};return !PlatformFactory.stepDash(h)&&h.vx===2&&h.dashFrames===0})()"),true);
assert.equal(dashGuard.read("(()=>{const h={dashFrames:2,dashDir:-1,vx:0,vy:2,dashCooldown:NaN};return PlatformFactory.stepDash(h)&&h.vx===-11.5&&h.dashCooldown===0})()"),true);

assert.equal(dashGuard.read("(()=>{const h={dashFrames:2,dashDir:1};return PlatformFactory.stepDash(h)&&h.vy===0})()"),true);

const routeMarkers=boot();
routeMarkers.read('drawMinimap();world.movingPlatforms=[];drawMinimap()');

const ridgeArt=boot();
for(const theme of ['forest','ember','twilight']){ridgeArt.read('world.theme='+JSON.stringify(theme)+';camera=0;draw();camera=100000;draw()');}

const carrierArt=boot();
carrierArt.read('world.skyLedges=[{x:100,y:200,w:32,h:8,timer:1,fragile:true},{x:140,y:200,w:4,h:2,timer:1,fragile:false}];world.movingPlatforms=[{x:200,y:300,w:60,h:14},{x:280,y:300,w:8,h:4}];frame=0;draw();frame=12;draw()');

assert.equal(dashGuard.read("(()=>{const h={dashFrames:Infinity,dashCooldown:Infinity};return PlatformFactory.activateDash(h,1)&&h.dashFrames===11})()"),true);
assert.equal(dashGuard.read("(()=>{const h={dashFrames:1.5,dashDir:1,vy:0};return !PlatformFactory.stepDash(h)&&h.dashFrames===0})()"),true);
assert.equal(dashGuard.read("(()=>{const h={dashFrames:0,dashCooldown:5};return !PlatformFactory.activateDash(h,1)&&h.dashCooldown===5})()"),true);

const healingCap=boot();
assert.equal(healingCap.read("(()=>{const h={x:0,y:0,w:20,h:20,health:2.5,maxHealth:3};const s={hearts:[{x:10,y:10},{x:10,y:10}]};return PlatformFactory.collectHearts(s,h)===1&&h.health===3&&!s.hearts[1].got})()"),true);

const cacheGuard=boot();
assert.equal(cacheGuard.read("(()=>{const h={x:0,y:0,w:20,h:20,dashFrames:Infinity};const s={caches:[{x:0,y:0,w:20,h:20}]};return PlatformFactory.breakCaches(s,h)===0&&!s.caches[0].opened})()"),true);
assert.equal(cacheGuard.read("(()=>{const h={x:0,y:0,w:20,h:20,dashFrames:1.5};const s={caches:[{x:0,y:0,w:20,h:20}]};return PlatformFactory.breakCaches(s,h)===0&&!s.caches[0].opened})()"),true);
assert.equal(cacheGuard.read("(()=>{const h={x:0,y:0,w:20,h:20,dashFrames:2};const s={caches:[{x:0,y:0,w:20,h:20}]};return PlatformFactory.breakCaches(s,h)===1&&PlatformFactory.breakCaches(s,h)===0})()"),true);

assert.equal(cacheGuard.read("(()=>{const c={count:Infinity,best:NaN,lastFrame:1};return PlatformFactory.advanceCombo(c,2)===1&&c.best===1})()"),true);
assert.equal(cacheGuard.read("(()=>{const c={count:5,best:9,lastFrame:1};return PlatformFactory.advanceCombo(c,2)===5&&c.best===5})()"),true);
assert.equal(cacheGuard.read("(()=>{const c={count:3,best:4,lastFrame:1};return PlatformFactory.advanceCombo(c,122)===1&&c.best===4})()"),true);

const carrierGuard=boot();
assert.equal(carrierGuard.read("(()=>{const m={x:10,y:20,w:40,originX:10,speed:1,phase:NaN,range:20};const h={x:15,y:0,w:10,h:20,onGround:true,support:m};PlatformFactory.advanceMovingPlatforms({length:200,movingPlatforms:[m]},h,1);return h.x===15&&m.x===10})()"),true);
assert.equal(carrierGuard.read("(()=>{const m={x:10,y:20,w:40,originX:10,speed:1,phase:0,range:20};const h={x:15,y:0,w:10,h:20,onGround:true,support:m};PlatformFactory.advanceMovingPlatforms({length:200,movingPlatforms:[m]},h,1);return m.x>10&&Math.abs(h.x-m.x-5)<1e-8})()"),true);

const landmarkArt=boot();
for(const theme of ['forest','ember','twilight']){landmarkArt.read('world.theme='+JSON.stringify(theme)+';camera=0;draw();camera=100000;draw()');}
assert.equal(landmarkArt.read('ctx.globalAlpha'),1);

// Cancelled gestures must not trigger a dash; switching layouts releases hidden controls.
for(const type of ['pointercancel','lostpointercapture']){
 const g=boot(),zone=g.nodes.get('#mobile-action');
 zone.fire('pointerdown',{clientX:50,clientY:50});zone.fire('pointermove',{clientX:95,clientY:50});zone.fire(type);
 assert.equal(g.read('pendingSwipe'),0);g.frames(60,4);assert.equal(g.read('hero.dashCooldown'),0);
}
const layout=boot();layout.touch[1].fire('pointerdown',{pointerId:8});layout.key('ArrowLeft');
layout.nodes.get('#mobile-control-mode').value='modern';layout.nodes.get('#mobile-control-mode').fire('change');
assert.equal(layout.read("keys.has('ArrowRight')"),false);assert.equal(layout.read("keys.has('ArrowLeft')"),true);

// Capture the actual game's rectangle stream, not a second implementation.
for(const theme of ['forest','ember','twilight']){
 const matrix=enemyArt.read(`(()=>{const original=rect, palette=PlatformFactory.THEMES[${JSON.stringify(theme)}];
  const capture=(e,t)=>{const painted=[];rect=(x,y,w,h,c)=>painted.push([x-e.x,y-e.y,w,h,c]);
   try{const before=JSON.stringify(e);drawEnemySprite(e,palette,t);
    if(JSON.stringify(e)!==before)throw Error('Enemy animation modified physics');
    return painted;}finally{rect=original;}};
  return JSON.stringify(['runner','hopper','glider'].map(kind=>{
   const e={kind,x:100,y:100,originY:100,dir:1,phase:.35};
   const a=capture(e,0),b=capture({...e,x:115,y:80},14),again=capture(e,0);
   const mirror=capture({...e,dir:-1},0);
   return {a,b,again,mirror,dead:capture({...e,defeated:true},0)};
  }));})()`);
 const poses=JSON.parse(matrix);
 const signatures=poses.map(p=>JSON.stringify(p.a.map(r=>r.slice(0,4))));
 assert.equal(new Set(signatures).size,3,'Enemy silhouette must differ without color');
 for(const p of poses){
  assert.deepEqual(p.a,p.again,'Animation must be deterministic');
  assert.notDeepEqual(p.a,p.b,'Archetype must animate');
  assert.deepEqual(p.a.map(([x,y,w,h,c])=>[34-x-w,y,w,h,c]),p.mirror,'Facing must mirror exactly');
  assert.ok(p.a.concat(p.b).every(r=>r.slice(0,4).every(Number.isFinite)&&r[2]>0&&r[3]>0));
  assert.deepEqual(p.dead,[],'Defeated enemy must stay hidden');
 }
}
console.log('PASS: 3 procedural enemy archetypes across 3 themes, stable hitboxes and mirrored poses');

// Real painter geometry: fixed seed recipe and true attack-state timing.
const proceduralBoss=boot();
for(const variant of ['forest','ember','twilight']){
 const matrix=JSON.parse(proceduralBoss.read(`(()=>{const variant=${JSON.stringify(variant)},style=bossArtRecipe(18484,variant);
  const original=rect;const base={variant,x:200,y:160,w:56,h:58,health:3,maxHealth:3,hitCooldown:0,attackTimer:0,shots:[]};
  const states=[['patrol',{}],['windup',{attackTimer:145}],['release',{shots:[{x:193}]}],['hurt',{health:2,hitCooldown:15}]];
  return JSON.stringify({seedStyle:style,repeat:bossArtRecipe(18484,variant),
   variations:Array.from({length:64},(_,i)=>bossArtRecipe(i,variant)),
   boundary:[bossVisualPose({...base,attackTimer:130},0,style).state,bossVisualPose({...base,attackTimer:131},0,style).state,
    bossVisualPose({...base,health:1,attackTimer:71},0,style).state,bossVisualPose({...base,health:2,hitCooldown:5,attackTimer:115},0,style).state],
   poses:states.map(([expected,patch])=>{const e={...base,...patch}, before=JSON.stringify(e),painted=[];
    rect=(x,y,w,h,c)=>painted.push([x-e.x,y-e.y,w,h,c]);try{drawBossSprite(e,20,style);}finally{rect=original;}
    if(JSON.stringify(e)!==before)throw Error('boss visual mutated state');
    return {expected,actual:bossVisualPose(e,20,style).state,painted};}),
   defeated:(()=>{let calls=0;rect=()=>calls++;try{drawBossSprite({...base,defeated:true},20,style);}finally{rect=original;}return calls;})()});})()`));
 assert.deepEqual(matrix.seedStyle,matrix.repeat);
 assert.ok(new Set(matrix.variations.map(x=>JSON.stringify(x))).size>16,'many deterministic boss appearance recipes');
 assert.deepEqual(matrix.boundary,['patrol','windup','windup','windup'],'windup uses actual health-scaled attack period and remains visible during hit recovery');
 assert.equal(matrix.defeated,0);
 assert.equal(new Set(matrix.poses.map(x=>JSON.stringify(x.painted.map(r=>r.slice(0,4))))).size,4,'visually distinct boss states');
 for(const pose of matrix.poses){assert.equal(pose.actual,pose.expected);assert.ok(pose.painted.every(r=>r.slice(0,4).every(Number.isFinite)&&r[2]>0&&r[3]>0));}
}
console.log('PASS: seeded boss appearances and four telegraphed poses for all three variants');

// Damage/recovery cues remain visible without periodic opacity changes in reduced motion.
{
 const game=boot();
 const result=JSON.parse(game.read(`(()=>{
  const original=rect,savedAlpha=ctx.globalAlpha,rows=[];
  const boss={variant:'forest',x:200,y:160,w:56,h:58,health:3,maxHealth:3,hitCooldown:15,attackTimer:0,shots:[]};
  const recipe=bossArtRecipe(18484,boss.variant);
  hero.invuln=75;hero.dashFrames=0;
  const before=JSON.stringify({hero,boss});
  try{
   for(const reduced of [false,true]){
    cameraMotionPreference.matches=reduced;
    for(const frame of [0,4]){
     const heroAlpha=[],bossAlpha=[];
     rect=()=>heroAlpha.push(ctx.globalAlpha);drawHeroSprite(hero,heroAnimation,frame);
     rect=()=>bossAlpha.push(ctx.globalAlpha);drawBossSprite(boss,frame,recipe);
     rows.push({reduced,frame,heroAlpha:heroAlpha[0],bossAlpha:bossAlpha[0],restored:ctx.globalAlpha});
    }
   }
   cameraMotionPreference.matches=true;hero.invuln=0;boss.hitCooldown=0;
   const healthy=[];rect=()=>healthy.push(ctx.globalAlpha);
   drawHeroSprite(hero,heroAnimation,0);drawBossSprite(boss,0,recipe);
   return JSON.stringify({rows,unchanged:before===JSON.stringify({hero:{...hero,invuln:75},boss:{...boss,hitCooldown:15}}),healthy});
  }finally{rect=original;ctx.globalAlpha=savedAlpha;}
 })()`));
 assert.deepEqual(result.rows.map(r=>[r.heroAlpha,r.bossAlpha]),[[.45,.55],[1,1],[.8,.8],[.8,.8]]);
 assert.ok(result.rows.every(r=>r.restored===1));
 assert.ok(result.unchanged);assert.ok(result.healthy.every(alpha=>alpha===1));
}
console.log('PASS: live reduced-motion preference replaces recovery flashing with steady visual cues');

// Integrated real draw dispatch: all painters coexist on each generated theme.
// Drawing cannot change the gameplay state, including active mobile gestures.
for(const theme of ['forest','ember','twilight']){
 const g=boot();
 g.nodes.get('#theme').value=theme;g.nodes.get('#seed').value='18484';g.nodes.get('#play-seed').fire('click');
 const result=JSON.parse(g.read(`(()=>{const original=[drawHeroSprite,drawEnemySprite,drawBossSprite];
  let heroCalls=0,enemyCalls=0,bossCalls=0;
  const before=JSON.stringify({hero,world,frame});
  drawHeroSprite=(...args)=>{heroCalls++;original[0](...args)};
  drawEnemySprite=(...args)=>{enemyCalls++;original[1](...args)};
  drawBossSprite=(...args)=>{bossCalls++;original[2](...args)};
  try{draw();return JSON.stringify({heroCalls,enemyCalls,bossCalls,expectedEnemies:world.enemies.length,
   unchanged:before===JSON.stringify({hero,world,frame}),alpha:ctx.globalAlpha});}
  finally{[drawHeroSprite,drawEnemySprite,drawBossSprite]=original;}
 })()`));
 assert.equal(result.heroCalls,1);assert.equal(result.enemyCalls,result.expectedEnemies);
 assert.equal(result.bossCalls,1);assert.equal(result.unchanged,true);assert.equal(result.alpha,1);
}
console.log('PASS: integrated draw dispatch across all three themes, visual-only gameplay state');


// Camera follows both travel directions, remains bounded during dash/resize,
// respects reduced motion and snaps back to the checkpoint after a death.
const {followCamera}=PlatformFactory;
for(const width of [320,480,960]){
 const hero={x:1800,w:28,vx:8};
 const centered=hero.x+hero.w/2-width/2;
 const right=followCamera(centered,hero,4000,width);
 const left=followCamera(centered,{...hero,vx:-8},4000,width);
 assert.ok(right>centered&&left<centered,'lookahead follows actual velocity');
 assert.equal(followCamera(centered,hero,4000,width,{reducedMotion:true}),centered,'reduced motion disables lookahead');
 const teleported=followCamera(0,hero,4000,width);
 assert.ok(teleported<=hero.x&&teleported+width>=hero.x+hero.w,'hero stays visible after long camera displacement');
 assert.equal(followCamera(100,{x:0,w:28,vx:-8},4000,width,{snap:true}),0);
 assert.equal(followCamera(100,{x:3972,w:28,vx:8},4000,width,{snap:true}),4000-width);
 assert.equal(followCamera(100,hero,200,width),0,'short stage does not scroll');
 assert.ok(Number.isFinite(followCamera(NaN,{...hero,vx:NaN},4000,width)));
}
const cameraRun=boot();
cameraRun.read('camera=world.length-960;hero.x=world.length-100;checkpointIndex=0;die("test camera respawn",false)');
assert.equal(cameraRun.read('camera'),0,'checkpoint respawn resets camera immediately');
cameraRun.read('hero.x=1800;hero.vx=8;camera=hero.x+hero.w/2-480;updateCamera()');
assert.ok(cameraRun.read('camera>hero.x+hero.w/2-480'),'gameplay uses velocity lookahead');
const calmCamera=boot(true);
calmCamera.read('hero.x=1800;hero.vx=8;camera=hero.x+hero.w/2-480;updateCamera()');
assert.equal(calmCamera.read('camera'),calmCamera.read('hero.x+hero.w/2-480'),'runtime honors reduced-motion preference');
console.log('PASS: responsive directional camera, bounded viewport, reduced motion and checkpoint snap');

// Campaign checkpoint schema: old saves remain readable, corrupt or future
// schemas must not mutate a running game or destroy the previous checkpoint.
const saveKey='platform-v07-campaign-checkpoint';
const validSave=JSON.parse(checkpointV08);
assert.equal(validSave.version,1,'New saves declare their schema version');
const legacySave={...validSave,health:3,stats:{...validSave.stats}};
delete legacySave.version;delete legacySave.heroClass;delete legacySave.stats.caches;delete legacySave.stats.contracts;
const legacyRun=boot();
legacyRun.storage.set(saveKey,JSON.stringify(legacySave));
assert.equal(legacyRun.read('resumeCampaign()'),true,'Unversioned campaign remains playable');
assert.equal(legacyRun.read('hero.heroClass'),'strider');
assert.equal(legacyRun.read('campaignStats.caches'),0);
assert.equal(legacyRun.read('campaignStats.contracts'),0);
assert.equal(legacyRun.storage.get(saveKey),JSON.stringify(legacySave),'Read migration does not overwrite legacy checkpoint');
legacyRun.read('saveCampaignCheckpoint()');
assert.equal(JSON.parse(legacyRun.storage.get(saveKey)).version,1,'Next checkpoint is written in current schema');

const badSaves=[
 null,[],{}, {...validSave,version:2},{...validSave,version:'1'},
 {...validSave,heroClass:'constructor'},{...validSave,heroClass:['bulwark']},
 {...validSave,profile:['precision']},{...validSave,rootTheme:['forest']},
 {...validSave,heroClass:'strider',health:5},{...validSave,stats:[]},
 {...validSave,stats:{...validSave.stats,caches:'5'}},
 {...validSave,stats:{...validSave.stats,contracts:null}},
 {...validSave,stats:{...validSave.stats,score:1.5}},
 {...validSave,stats:{...validSave.stats,relics:-1}},
 {...validSave,stats:{score:1,relics:0,retries:0,frames:0}}
];
const corruptRun=boot();
const beforeCorrupt=corruptRun.read('JSON.stringify({seed,rootSeed,campaignLevel,hero,campaignStats,world})');
for(const invalid of [...badSaves.map(value=>JSON.stringify(value)),'{not json']){
 corruptRun.storage.set(saveKey,invalid);
 assert.equal(corruptRun.read('resumeCampaign()'),false,'Reject invalid checkpoint');
 assert.equal(corruptRun.read('JSON.stringify({seed,rootSeed,campaignLevel,hero,campaignStats,world})'),beforeCorrupt,'Invalid save cannot replace active run');
 assert.equal(corruptRun.storage.get(saveKey),invalid,'Never silently overwrite a rejected checkpoint');
}
console.log('PASS: versioned campaign saves, legacy migration and corrupt/future schema isolation');

// Opt-in attempt telemetry: the same runtime input/physics/portal code, not a
// full automated playthrough. Staged hazard/portal fixtures isolate events.
const qa=boot(false,'?seed=123456&qa-evidence=1');
const control=boot(false,'?seed=123456');
assert.equal(control.read('typeof window.PlatformAttemptEvidence'),'undefined','Ordinary play must not enable recording');
const qaSnapshot=instance=>JSON.parse(instance.read('JSON.stringify(window.PlatformAttemptEvidence.snapshot())'));
const step=(instance,n)=>instance.read('for(let i=0;i<'+n+';i++)update()');
const release=(instance,code)=>instance.events.get('keyup')({code,preventDefault(){}});
for(const run of [qa,control]){
 step(run,8);assert.equal(run.read('hero.onGround'),true);
 run.key('Space');step(run,1);step(run,6);release(run,'Space');step(run,60);
}
assert.equal(qa.read('JSON.stringify({hero,world,frame,score})'),control.read('JSON.stringify({hero,world,frame,score})'),'Recording must not change simulation state');
let evidence=qaSnapshot(qa);
assert.equal(evidence.active.jumps,1);assert.equal(evidence.active.landings,1);
assert.equal(evidence.attempts.length,0,'Active attempts must not be exported as complete');
qa.key('KeyP');step(qa,12);assert.equal(qaSnapshot(qa).active.frames,evidence.active.frames);qa.key('KeyP');
assert.throws(()=>qa.read('window.PlatformAttemptEvidence.csv(window.PlatformAttemptEvidence.snapshot().active.context)'),/Finish the active attempt/);
qa.read("hero.invuln=0;hurt('test damage',false);hurt('invulnerable contact',false)");
assert.equal(qaSnapshot(qa).active.collisions,1,'Only actual damaging contacts count');
qa.read('hero.y=H+201;hero.vy=1;hero.onGround=false;hero.support=null;update()');
evidence=qaSnapshot(qa);assert.equal(evidence.active.falls,1);
assert.equal(evidence.active.landings,1,'Respawn is not a successful jump landing');
// A sealed portal and reaching the X coordinate are not completion.
qa.read('hero.x=world.finish-30;hero.y=world.platforms.at(-1).y-42;hero.vx=0;hero.vy=0;update()');
assert.equal(qa.read('won'),false);assert.equal(qaSnapshot(qa).attempts.length,0);
qa.read('world.boss.defeated=true;hero.x=world.finish-30;hero.y=PlatformFactory.portalBounds(world).y-70;update()');
assert.equal(qa.read('won'),false);
qa.read('hero.x=world.finish-30;hero.y=world.platforms.at(-1).y-42;hero.vx=0;hero.vy=0;update();update()');
assert.equal(qa.read('won'),true);
evidence=qaSnapshot(qa);assert.equal(evidence.attempts.length,1);assert.equal(evidence.active,null);
assert.equal(evidence.attempts[0].completed,1);assert.equal(evidence.attempts[0].reason,'portal');
const qaContext=evidence.attempts[0].context;
const qaCSV=()=>qa.read('window.PlatformAttemptEvidence.csv('+JSON.stringify(qaContext)+')');
assert.equal(qaCSV().trim().split('\n').length,2);
assert.match(qaCSV(),/attempt-1,1,1,1,1,1/);
qa.read('window.PlatformAttemptEvidence.snapshot().attempts[0].completed=0');
assert.equal(qaSnapshot(qa).attempts[0].completed,1,'Snapshot must be a copy');
qa.key('KeyT');step(qa,1);qa.key('KeyT'); // a real retry closes an unfinished attempt.
assert.equal(qaSnapshot(qa).attempts[1].completed,0);
assert.equal(qaSnapshot(qa).attempts[1].reason,'stage-replaced');
qa.read('reset(123457)'); // zero-step stage replacements are not attempts
step(qa,1);qa.read('window.PlatformAttemptEvidence.finishIncomplete()');
evidence=qaSnapshot(qa);
assert.equal(evidence.attempts.length,3);assert.equal(evidence.attempts[2].completed,0);
assert.equal(evidence.attempts[2].reason,'stopped');
assert.equal(qaCSV().trim().split('\n').length,3,'Export must not mix different seeds');
assert.throws(()=>qa.read('window.PlatformAttemptEvidence.csv({seed:123456})'),/Explicit attempt context/);
const qaSky=boot(false,'?seed=123456&hero=skybound&qa-evidence=1');
step(qaSky,8);qaSky.key('Space');step(qaSky,1);release(qaSky,'Space');step(qaSky,3);
qaSky.key('Space');step(qaSky,1);release(qaSky,'Space');step(qaSky,70);
const skyRow=qaSnapshot(qaSky).active;
assert.equal(skyRow.jumps,2,'Successful mid-air jump counts separately');
assert.equal(skyRow.landings,1,'Two impulses in the same flight yield only one landing');
const qaLimit=boot(false,'?seed=123456&qa-evidence=1');
qaLimit.read('for(let i=0;i<257;i++){update();retryStage()}');
assert.equal(qaSnapshot(qaLimit).overflow,true);
assert.equal(qaSnapshot(qaLimit).attempts.length,256);
assert.throws(()=>qaLimit.read('window.PlatformAttemptEvidence.csv(window.PlatformAttemptEvidence.snapshot().attempts[0].context)'),/capacity exceeded/);
console.log('PASS: opt-in real simulation event telemetry, portal-only completion, context isolation, bounded attempts and unchanged gameplay');
const qaStanding=boot(false,'?qa-evidence=1&seed=18484&theme=forest&hero=strider');
for(let attempt=0;attempt<10;attempt++){
 step(qaStanding,8);assert.equal(qaStanding.read('hero.onGround'),true);
 for(let j=0;j<3;j++){
  qaStanding.key('Space');step(qaStanding,1);release(qaStanding,'Space');
  assert.equal(qaStanding.read('hero.onGround'),false);
  for(let n=0;n<100&&!qaStanding.read('hero.onGround');n++)step(qaStanding,1);
  assert.equal(qaStanding.read('hero.onGround'),true);
 }
 qaStanding.read('window.PlatformAttemptEvidence.finishIncomplete()');
 if(attempt<9){qaStanding.key('KeyT');release(qaStanding,'KeyT');}
}
const standingRows=qaSnapshot(qaStanding).attempts;
assert.equal(standingRows.length,10);
assert.ok(standingRows.every(row=>row.reason==='stopped'&&row.completed===0&&row.jumps===3&&
 row.landings===3&&row.falls===0&&row.collisions===0),'Controlled Chrome probe input sequence must finish ten valid incomplete attempts');
console.log('PASS: controlled input sequence records thirty actual simulation jumps and landings across ten incomplete attempts');

// Full-stage attempts use normal inputs from spawn, not staged actor state.
const playtester=require('../tools/platform_playtester.js');
function runBot(seed,theme,options){
 const game=boot(false,'?qa-evidence=1&seed='+seed+'&theme='+theme+'&hero=strider');
 const held=new Set();
 const result=playtester.runAttempt({
  observe(){
   const s=game.read('({hero,world,frame,won,checkpointIndex,deaths,physics:PlatformFactory.PROFILES[world.profile]})');
   return playtester.observation(s.hero,s.world,s.frame,s.won,s.checkpointIndex,s.deaths,s.physics);
  },
  applyInputs(inputs){
   for(const key of [...held])if(!inputs.includes(key)){release(game,key);held.delete(key);}
   for(const key of inputs)if(!held.has(key)){game.key(key);held.add(key);}
  },
  step(){step(game,1);},
  finishIncomplete(){game.read('window.PlatformAttemptEvidence.finishIncomplete()');}
 },options);
 const snapshot=qaSnapshot(game);
 assert.equal(held.size,0,'The bot must release all held keys');
 assert.equal(snapshot.active,null);
 assert.equal(snapshot.attempts.length,1);
 const row=snapshot.attempts[0];
 assert.equal(row.completed,Number(result.completed));
 assert.equal(result.completed,game.read('won'));
 assert.equal(row.reason,result.completed?'portal':'stopped');
 assert.equal(row.frames,result.steps);
 if(result.completed){
  assert.equal(game.read('world.boss.defeated'),true);
  assert.equal(result.bossHealth,0);
  assert.ok(row.jumps>0&&row.landings>0);
 }
 const csv=game.read('window.PlatformAttemptEvidence.csv('+JSON.stringify(row.context)+')');
 assert.equal(csv.trim().split('\n').length,2);
 return {result,row,csv};
}
const forestBot=runBot(18484,'forest');
assert.equal(forestBot.result.status,'COMPLETED');
assert.deepEqual(runBot(18484,'forest'),forestBot,'Identical seed, context and policy must replay exactly');
const emberBot=runBot(42,'ember');
assert.equal(emberBot.result.status,'COMPLETED');
const earlyBot=runBot(18484,'forest',{maxFrames:10,stuckFrames:10,maxDeaths:8});
assert.equal(earlyBot.result.status,'FRAME_LIMIT');
assert.equal(earlyBot.result.steps,10);
assert.equal(earlyBot.row.completed,0);
const hardBot=runBot(42,'forest');
assert.ok(['STUCK','FRAME_LIMIT','DEATH_LIMIT','COMPLETED'].includes(hardBot.result.status));
assert.ok(hardBot.result.steps<=5000);
assert.throws(()=>playtester.runAttempt({}, {maxFrames:12001}),/budget/);
const invalidStart=playtester.runAttempt({observe:()=>null,applyInputs:()=>{},step:()=>assert.fail('invalid start must not step'),finishIncomplete:()=>assert.fail('invalid start must not finalize')});
assert.equal(invalidStart.status,'INVALID_START');
console.log('PASS: input-only bot defeats bosses and reaches actual portals in two stages; deterministic replay, incomplete timeout and bounded harder seed');
console.log('Playtester outcomes:',JSON.stringify([forestBot.result,emberBot.result,hardBot.result,earlyBot.result]));

for(const reduced of [false,true]){
 const fog=boot(reduced);
 for(const theme of ['forest','ember','twilight']){
  const sample=(tick,offset)=>fog.read(`(()=>{
   world.theme='${theme}';frame=${tick};camera=${offset};seed=987;
   const before=JSON.stringify({world,hero,frame,seed,camera});
   const calls=[],brush={globalAlpha:.8,fillStyle:'original',
    fillRect(x,y,w,h){calls.push([x,y,w,h,this.fillStyle,this.globalAlpha])}};
   drawValleyMist(brush);
   return JSON.stringify([calls,brush.globalAlpha,brush.fillStyle,
    before===JSON.stringify({world,hero,frame,seed,camera})]);
  })()`);
  const start=sample(0,0);
  assert.equal(start,sample(0,0));
  assert.equal(start===sample(120,0),reduced);
  for(const offset of [0,500,100000]){
   const [calls,alpha,color,unchanged]=JSON.parse(sample(60,offset));
   assert.ok(calls.length>0&&calls.length<=56);
   assert.ok(calls.every(([x,y,w,h,tint,a])=>Number.isFinite(x)&&y>0&&y+h<470&&w>0&&h>0&&a>0&&a<=.1));
   assert.equal(alpha,.8);assert.equal(color,'original');assert.ok(unchanged);
  }
 }
}
console.log('PASS: bounded seed-stable mist, reduced motion and render isolation');


// The backdrop/terrain art stream is independent from gameplay randomness.
// A graphics-seed change must alter the visual sample while preserving the
// complete generated gameplay layout and all runtime state.
{
 const game=boot();
 game.nodes.get('#seed').value='246810';game.nodes.get('#play-seed').fire('click');
 const baseline=game.read(`(()=>({
  gameplay:JSON.stringify({platforms:world.platforms,shards:world.shards,enemies:world.enemies,
   hazards:world.hazards,movingPlatforms:world.movingPlatforms,relics:world.relics,
   hearts:world.hearts,caches:world.caches,boss:world.boss}),
  sample:backdropSample(17,4),graphicsSeed:world.graphicsSeed,seed
 }))()`);
 const changed=game.read(`(()=>{world.graphicsSeed=(world.graphicsSeed+1)>>>0;
  return {gameplay:JSON.stringify({platforms:world.platforms,shards:world.shards,enemies:world.enemies,
   hazards:world.hazards,movingPlatforms:world.movingPlatforms,relics:world.relics,
   hearts:world.hearts,caches:world.caches,boss:world.boss}),
   sample:backdropSample(17,4),graphicsSeed:world.graphicsSeed,seed};
 })()`);
 assert.notEqual(changed.sample,baseline.sample,'A different graphics seed must change backdrop detail');
 assert.equal(changed.gameplay,baseline.gameplay,'Backdrop seed must not change generated gameplay');
 assert.equal(changed.seed,baseline.seed,'Backdrop seed must not replace the gameplay seed');
 assert.equal(game.read('backdropSample(17,4)'),changed.sample,'Identical graphics seed and sample coordinates must replay');
}
console.log('PASS: independent graphics-seed backdrop replay and gameplay isolation');

 // Rendering every hero class must leave the complete gameplay state unchanged.
 for(const heroClass of ['strider','skybound','bulwark']){
  const game=boot(false,'?seed=42&hero='+heroClass);
  assert.equal(game.read('hero.heroClass'),heroClass);
  assert.equal(game.read(`(()=>{const states=[
    ['idle',{}],['run',{vx:2}],['rise',{onGround:false,vy:-2}],
    ['fall',{onGround:false,vy:2}],['land',{landTicks:6}],
    ['dash',{dashFrames:5}],['hurt',{invuln:90}]
   ];
   for(const [state,props] of states){
    Object.assign(hero,{vx:0,vy:0,onGround:true,landTicks:0,dashFrames:0,invuln:0},props);
    const before=JSON.stringify(hero);
    for(let t=0;t<32;t++){
     if(PlatformFactory.sampleHeroPose(heroAnimation,hero,t).state!==state)return false;
     drawHeroSprite(hero,heroAnimation,t);
    }
    if(before!==JSON.stringify(hero)||hero.w!==28||hero.h!==42)return false;
   }
   return true;
  })()`),true);
 }
 console.log('PASS: all three hero render paths preserve gameplay state and hitbox');

// A viewport change releases captured touch input without regenerating the stage.
{
 const game=boot();
 const left=game.touch.find(button=>button.dataset.key==='ArrowLeft');
 const seed=game.read('seed');
 left.fire('pointerdown',{pointerId:31});
 assert.ok(left.hasPointerCapture(31));
 game.events.get('resize')();
 assert.equal(left.hasPointerCapture(31),false);
 assert.equal(game.read('pointerCodes.size'),0);
 assert.equal(game.read("keys.has('ArrowLeft')"),false);
 assert.equal(game.read('seed'),seed);
 const before=game.read('elapsedFrames');
 game.frames(60,5);
 assert.ok(game.read('elapsedFrames')>before);
}

 // Render-only viewport culling: world state and partially visible edges stay intact.
{
 const game=boot(false,'?seed=42&theme=forest');
 const results=JSON.parse(game.read(`(()=>{
  const names=['caches','checkpoints','hazards','shards','hearts','relics'];
  const originals=names.map(n=>world[n]),methods=['fillRect','beginPath','moveTo','lineTo','fill','stroke'];
  const saved=methods.map(n=>ctx[n]),oldCamera=camera,oldMap=showMap;
  const samples=[
   {x:0,y:300,w:28,h:28,opened:true},
   {flagX:0,y:350},
   {x:0,y:340,w:25,h:13},
   {x:0,y:300,got:false},{x:0,y:300,got:false},{x:0,y:300,got:false}
  ];
  let calls=[];
  function trace(){
   calls=[];const before=JSON.stringify({world,hero,frame,score,camera});
   draw();
   if(before!==JSON.stringify({world,hero,frame,score,camera}))throw new Error('render mutated state');
   return JSON.stringify(calls);
  }
  try{
   methods.forEach(n=>ctx[n]=(...args)=>calls.push([n,...args]));
   camera=100000;showMap=false;
   const offscreen=trace();
   names.forEach(n=>world[n]=[]);
   const empty=trace(),edges=[];
   names.forEach((n,i)=>world[n]=[{...samples[i],[n==='checkpoints'?'flagX':'x']:camera+W+100}]);
   const farRight=trace();names.forEach(n=>world[n]=[]);
   for(let i=0;i<names.length;i++){
    const n=names[i],sample=samples[i],key=n==='checkpoints'?'flagX':'x';
    // Origin just beyond either viewport edge, but the art still intersects it.
    const left={...sample,[key]:camera-1};
    const right={...sample,[key]:camera+W+(n==='hazards'||n==='checkpoints'?-1:1)};
    world[n]=[left];const leftVisible=trace()!==empty;
    world[n]=[right];const rightVisible=trace()!==empty;
    world[n]=[];edges.push({name:n,leftVisible,rightVisible});
   }
   return JSON.stringify({offscreen:offscreen===empty&&farRight===empty,edges});
  }finally{
   names.forEach((n,i)=>world[n]=originals[i]);
   methods.forEach((n,i)=>ctx[n]=saved[i]);camera=oldCamera;showMap=oldMap;
  }
 })()`));
 assert.equal(results.offscreen,true,'Offscreen objects must submit no canvas commands');
 assert.ok(results.edges.every(e=>e.leftVisible&&e.rightVisible),JSON.stringify(results.edges));
}
console.log('PASS: offscreen static objects skip canvas commands; both edges and simulation state preserved');


// Moving and animated world art uses current visual bounds, not spawn positions.
{
 const game=boot(false,'?seed=42&theme=forest');
 const result=JSON.parse(game.read(`(()=>{
  const names=['skyLedges','movingPlatforms','springs','biomeDevices'];
  const original=names.map(n=>world[n]),oldCamera=camera,oldMap=showMap,oldFrame=frame;
  const methods=['fillRect','beginPath','moveTo','lineTo','fill','stroke'],saved=methods.map(n=>ctx[n]);
  const samples=[
   ['skyLedges',{x:0,y:240,w:64,h:14,timer:1,fragile:true},64,0],
   ['movingPlatforms',{x:0,y:260,w:64,h:14,originX:-10000},64,0],
   ['springs',{x:0,y:345,w:28,h:14},28,0],
   ['biomeDevices',{kind:'mushroom',x:0,y:310,w:36,h:12,used:false},39,-3],
   ['biomeDevices',{kind:'vent',x:0,y:300,w:32,h:54,phase:0},32,0],
   ['biomeDevices',{kind:'updraft',x:0,y:230,w:56,h:130},56,0]
  ];
  let count=0;
  function trace(){
   count=0;const before=JSON.stringify({world,hero,frame,camera,score});
   draw();
   if(before!==JSON.stringify({world,hero,frame,camera,score}))throw Error('draw changed simulation');
   return count;
  }
  try{
   methods.forEach(n=>ctx[n]=()=>count++);
   showMap=false;camera=100000;
   names.forEach(n=>world[n]=[]);
   const rows=[];
   for(const tick of [0,90]){
    frame=tick;
    const empty=trace();
    for(const [name,sample,right,left] of samples){
     const positions=[camera-right-10,camera-right+1,camera+W-left-1,camera+W-left+10];
     const object={...sample};world[name]=[object];
     const calls=positions.map(x=>{object.x=x;return trace()-empty});
     world[name]=[];
     rows.push({name:sample.kind||name,tick,calls});
    }
    const ledge={...samples[0][1],x:camera+50,timer:-1};
    world.skyLedges=[ledge];
    if(trace()!==empty)throw Error('expired ledge rendered');
    world.skyLedges=[];
   }
   return JSON.stringify(rows);
  }finally{
   names.forEach((n,i)=>world[n]=original[i]);methods.forEach((n,i)=>ctx[n]=saved[i]);
   camera=oldCamera;showMap=oldMap;frame=oldFrame;
  }
 })()`));
 for(const row of result){
  assert.equal(row.calls[0],0,JSON.stringify(row));
  assert.ok(row.calls[1]>0&&row.calls[2]>0,JSON.stringify(row));
  assert.equal(row.calls[3],0,JSON.stringify(row));
 }
 console.log('PASS: animated object drawing outside viewport is skipped; edge/reentry and active/inactive frames preserved',JSON.stringify(result));
}

// Audio is opt-in and unavailable audio must not interrupt gameplay.
{
 const game=boot();
 assert.equal(game.read('musicEnabled'),false);
 assert.equal(game.read('musicContext'),null);
 assert.equal(game.read('musicVolume'),100);
 assert.equal(game.read('effectsEnabled'),false);
 assert.equal(game.read('normalizeMusicVolume(null)'),100);
 assert.equal(game.read('normalizeMusicVolume("bad")'),100);
 assert.equal(game.read('normalizeMusicVolume(-1)'),0);
 assert.equal(game.read('normalizeMusicVolume(200)'),100);
 const volume=game.nodes.get('#music-volume');
 volume.value='35';volume.fire('input');
 assert.equal(game.read('musicVolume'),35);
 assert.equal(game.read('effectsVolume'),100);
 const effects=game.nodes.get('#effects-volume');effects.value='20';effects.fire('input');
 assert.equal(game.read('effectsVolume'),20);
 assert.equal(game.read('musicVolume'),35);
 assert.equal(game.read("localStorage.getItem(MUSIC_VOLUME_KEY)"),'35');
 game.nodes.get('#music-toggle').fire('click');
 assert.equal(game.read('musicEnabled'),false);
 assert.equal(game.nodes.get('#music-toggle')['aria-pressed'],'false');
 game.nodes.get('#effects-toggle').fire('click');
 assert.equal(game.read('effectsEnabled'),false);
 assert.equal(game.nodes.get('#effects-toggle')['aria-pressed'],'false');
 game.frames(60,2);
}

// Exercise actual music lifecycle with a bounded fake Web Audio device.
(async()=>{
 const game=boot();let voices=0,stops=0,disconnects=0;
 game.window.AudioContext=class {
  constructor(){this.state='running';this.currentTime=0;this.destination={};}
  async resume(){}
  createOscillator(){voices++;return {frequency:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},start(){},stop(){stops++},disconnect(){disconnects++}};}
  createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){disconnects++}};}
 };
 const button=game.nodes.get('#music-toggle');
 await button.fire('click');
 assert.equal(button['aria-pressed'],'true');
 game.read('musicTick()');game.read('musicTick()');
 assert.equal(voices,1);
 game.read('hero.x=world.boss.min;musicTick()');assert.equal(voices,1);
 game.read('musicContext.currentTime=musicNext;musicTick()');assert.equal(voices,2);
 assert.equal(game.read('musicMotif.bpm'),144);
 game.read('world.boss.defeated=true;musicTick()');assert.equal(voices,2);
 game.read('musicContext.currentTime=musicNext;musicTick()');assert.equal(voices,3);
 assert.equal(game.read('musicMotif.bpm'),96);
 game.read("playSoundCue('jump')");assert.equal(voices,3,'Music alone must not enable effects');
 const effectsButton=game.nodes.get('#effects-toggle');
 await effectsButton.fire('click');assert.equal(effectsButton['aria-pressed'],'true');
 game.document.hidden=true;game.events.get('document:visibilitychange')();
 assert.equal(game.read('musicVoice'),null);assert.ok(disconnects>=2);
 game.document.hidden=false;game.events.get('document:visibilitychange')();
 assert.equal(game.read('paused'),true);
 game.read('musicTick()');assert.equal(voices,3,'Returning to tab must not bypass pause');
 game.read('togglePause(false)');game.read('musicTick()');assert.equal(voices,4);
 game.read("playSoundCue('jump')");assert.equal(voices,5);
 assert.ok(game.read('cueVoice!==null'));
 game.read("playSoundCue('jump')");assert.equal(voices,6);
 game.read('togglePause(true)');assert.equal(game.read('cueVoice'),null);
 game.read("playSoundCue('jump')");assert.equal(voices,6);
 game.read('togglePause(false)');
 game.read("playSoundCue('jump')");assert.equal(voices,7);
 game.read("hero.invuln=10;hurt('test',false)");assert.equal(voices,7);
 game.read("hero.invuln=0;hero.health=3;hurt('test',false)");assert.equal(voices,8);
 assert.equal(game.read('hero.health'),2);
 const effectsControl=game.nodes.get('#effects-volume');
 effectsControl.value='0';effectsControl.fire('input');
 assert.equal(game.read('cueVoice'),null,'Muting effects stops the active cue');
 game.read("playSoundCue('jump')");assert.equal(voices,8,'Muted effects allocate no voice');
 effectsControl.value='50';effectsControl.fire('input');
 game.read("playSoundCue('jump')");assert.equal(voices,9,'Unmuting restores playback');
 // An old oscillator's delayed ended callback must not clear its replacement.
 const oldCue=game.read('cueVoice');
 game.read("playSoundCue('pickup')");
 const replacement=game.read('cueVoice');
 assert.notEqual(replacement,oldCue);
 oldCue.onended();
 assert.equal(game.read('cueVoice'),replacement);
 assert.equal(game.storage.get('platform-effects-volume'),'50');
 // Backgrounding while a cue is active must release it and prevent playback.
 game.document.hidden=true;game.events.get('document:visibilitychange')();
 assert.equal(game.read('cueVoice'),null);
 const hiddenVoices=voices;
 game.read("playSoundCue('jump')");assert.equal(voices,hiddenVoices);
 game.document.hidden=false;game.events.get('document:visibilitychange')();
 assert.equal(game.read('paused'),true);
 game.read('togglePause(false)');
 game.read("playSoundCue('jump')");assert.ok(game.read('cueVoice!==null'));
 game.read('loadLevel(campaignLevel)');
 assert.equal(game.read('cueVoice'),null,'Stage replacement releases the cue');
 assert.equal(game.read('cueGain'),null);
 game.read("playSoundCue('jump')");assert.ok(game.read('cueVoice!==null'));
 game.events.get('blur')();
 assert.equal(game.read('cueVoice'),null,'Window blur releases the cue');
 assert.equal(game.read('cueGain'),null);
 game.read('togglePause(false)');
 game.read("playSoundCue('jump')");assert.ok(game.read('cueVoice!==null'));
 console.log('PASS: cue replacement, stale completion, storage, hidden tab, stage replacement and blur');
 const activeCue=game.read('cueVoice');
 await button.fire('click');assert.equal(game.read('musicVoice'),null);
 assert.equal(button['aria-pressed'],'false');
 assert.equal(game.read('cueVoice'),activeCue,'Music off must not stop effects');
 game.read('musicTick()');assert.equal(game.read('cueVoice'),activeCue);
 const effectsOnlyVoices=voices;
 game.read("playSoundCue('pickup')");assert.equal(voices,effectsOnlyVoices+1);
 game.read('musicTick()');assert.equal(voices,effectsOnlyVoices+1,'Effects alone allocate no music voice');
 await button.fire('click');game.read('musicTick()');assert.ok(game.read('musicVoice!==null'));
 const activeMusic=game.read('musicVoice');
 await effectsButton.fire('click');assert.equal(game.read('cueVoice'),null);
 assert.equal(effectsButton['aria-pressed'],'false');
 assert.equal(game.read('musicVoice'),activeMusic,'Effects off must not stop music');
 await button.fire('click');assert.equal(game.read('musicVoice'),null);
 assert.ok(stops>=2);
 // A late resume completion cannot re-enable a channel that was toggled off.
 let completeResume;
 game.read('musicContext.state="suspended"');
 game.read('musicContext').resume=()=>new Promise(resolve=>{completeResume=resolve;});
 const enabling=effectsButton.fire('click');
 await effectsButton.fire('click');
 completeResume();await enabling;
 assert.equal(effectsButton['aria-pressed'],'false');assert.equal(game.read('effectsEnabled'),false);
 console.log('PASS: independent explicit audio toggles and stale resume isolation');
})().catch(error=>{console.error(error);process.exitCode=1;});

// Run the actual early startup diagnostic, before the gameplay script.
{
 const diagnostic=scripts[0][1];
 function startup(hasFactory=true,hasCanvas=true){
  const panel={style:{display:'none'},textContent:''},events=new Map(),timers=[];
  const window={addEventListener:(type,fn)=>events.set(type,fn),setTimeout:fn=>timers.push(fn)};
  if(hasFactory)window.PlatformFactory={};
  const document={getElementById:id=>id==='startup-diagnostic'?panel:id==='game'?{getContext:()=>hasCanvas?{}:null}:null};
  vm.runInNewContext(diagnostic,{window,document});
  return {panel,events,finish:()=>timers.forEach(fn=>fn())};
 }
 let t=startup();t.finish();assert.equal(t.panel.style.display,'none');
 t=startup(false);
 const missing={target:{tagName:'SCRIPT',getAttribute:()=> 'generator.js'}};
 t.events.get('error')(missing);t.events.get('error')(missing);
 t.events.get('error')({message:'PlatformFactory is not defined',filename:'file:///private/index.html',lineno:128});
 t.finish();assert.equal(t.panel.style.display,'block');
 assert.equal(t.panel.textContent.match(/Could not load script/g).length,1);
 assert.match(t.panel.textContent,/PlatformFactory is unavailable/);
 assert.match(t.panel.textContent,/Keep index.html and generator.js together/);
 assert.doesNotMatch(t.panel.textContent,/file:\/\/\/private/);
 t=startup(true,false);t.finish();assert.match(t.panel.textContent,/2D canvas is unavailable/);
 t=startup();t.events.get('unhandledrejection')({reason:new Error('example')});t.finish();
 assert.match(t.panel.textContent,/Unhandled promise rejection: example/);
 console.log('Startup diagnostic regression passed');
}

// Keyboard-focused toolbar buttons must keep native Space activation.
// Pointer-focused toolbar controls retain the original gameplay Space binding.
{
 const game=boot();
 const dispatch=(target,code='Space')=>{
  let prevented=false;
  game.events.get('keydown')({target,code,repeat:false,preventDefault(){prevented=true;}});
  return prevented;
 };
 const release=()=>game.events.get('keyup')({code:'Space'});
 for(const id of ['play-seed','generate','pause','music-toggle','effects-toggle','map-toggle','next','resume']){
  const target={tagName:'BUTTON',id,matches:selector=>selector==='.toolbar button:focus-visible'};
  assert.equal(dispatch(target),false,id+' must preserve native Space activation');
  assert.equal(game.read("keys.has('Space')"),false,id+' must not also jump');
  release();
 }
 const pointerButton={tagName:'BUTTON',id:'pause',matches:()=>false};
 assert.equal(dispatch(pointerButton),true,'Pointer-focused control retains gameplay Space');
 assert.equal(game.read("keys.has('Space')"),true);
 release();
 assert.equal(dispatch({tagName:'CANVAS'}),true,'Game retains Space jump');
 assert.equal(game.read("keys.has('Space')"),true);
 release();
 assert.equal(game.read("keys.has('Space')"),false);
 console.log('PASS: focused toolbar Space activation and gameplay Space isolation');
}

// Exercise the browser's real checkpoint/death/retry lifecycle as one contract.
// Positioning is an explicit test fixture, not a claim of input-only play.
{
 const cases=[['forest',42,'strider'],['ember',18484,'skybound'],['twilight',12345,'bulwark']];
 for(const [theme,seed,heroClass] of cases){
  const game=boot(false,'?theme='+theme+'&seed='+seed+'&hero='+heroClass+'&gfxseed=91');
  const initial=game.read('JSON.stringify({world,hero,heroAnimation,camera,score,frame,checkpointIndex,deaths,stageStartHealth})');
  // Reach checkpoint 2 on its real static platform; the update must unlock it.
  game.read(`(()=>{
   const cp=world.checkpoints[1],p=world.platforms[cp.platformIndex];
   Object.assign(hero,{x:cp.flagX,y:cp.y-hero.h,vx:0,vy:0,onGround:true,support:p});
   update();
  })()`);
  assert.equal(game.read('checkpointIndex'),1,theme+' checkpoint activation');
  // Fixture for already collected items and an opened cache. Death preserves
  // world progress and charges the existing three-point penalty.
  game.read("world.shards[0].got=true;world.relics[0].got=true;world.caches[0].opened=true;score=12");
  game.read("hero.x=world.length-100;hero.y=H+201;hero.onGround=false;hero.support=null;hero.vx=0;hero.vy=1;update()");
  assert.equal(game.read('deaths'),1,theme+' actual fall respawn');
  assert.equal(game.read('checkpointIndex'),1);
  assert.equal(game.read('hero.x'),game.read('world.checkpoints[1].x'));
  assert.equal(game.read('hero.y+hero.h'),game.read('world.checkpoints[1].y'));
  assert.equal(game.read('hero.support===world.platforms[world.checkpoints[1].platformIndex]'),true);
  assert.equal(game.read('hero.health'),game.read('hero.maxHealth'));
  assert.equal(game.read('score'),9);
  assert.equal(game.read('world.shards[0].got&&world.relics[0].got&&world.caches[0].opened'),true);
  assert.ok(game.read('camera')>=0&&game.read('camera')<=game.read('world.length-W'));
  // Keyboard retry is distinct from death: rebuild the same deterministic world.
  game.key('KeyT');
  assert.equal(game.read('JSON.stringify({world,hero,heroAnimation,camera,score,frame,checkpointIndex,deaths,stageStartHealth})'),initial,
    theme+' retry restores the exact original stage and all mutable objects');
 }
 console.log('PASS: checkpoint activation, actual fall respawn and exact stage retry in three biomes/classes');
}

// The route map is a toggle: stable label, one shared visual/accessibility state.
{
 const game=boot();
 const map=game.nodes.get('#map-toggle');
 assert.match(html,/<button id="map-toggle" aria-pressed="false">Map \(M\)<\/button>/);
 game.key('KeyM');
 assert.equal(game.read('showMap'),true);
 assert.equal(map['aria-pressed'],'true');
 game.events.get('keydown')({code:'KeyM',repeat:true,preventDefault(){}});
 assert.equal(game.read('showMap'),true,'Repeated M must not toggle the map');
 assert.equal(map['aria-pressed'],'true');
 map.fire('click');
 assert.equal(game.read('showMap'),false);
 assert.equal(map['aria-pressed'],'false');
 map.fire('click');
 game.key('KeyT');
 assert.equal(game.read('showMap'),true,'Existing map preference survives stage retry');
 assert.equal(map['aria-pressed'],'true');
 game.key('KeyM');
 assert.equal(game.read('showMap'),false);
 assert.equal(map['aria-pressed'],'false');
 console.log('PASS: map toggle accessibility state, keyboard repeat and stage retry');
}
