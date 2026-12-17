'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const PlatformFactory=require('../generator.js');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const inline=html.match(/<script>\s*([\s\S]*?)<\/script>/);
assert.ok(inline,'Browser gameplay script must be present');

function boot(){
 const events=new Map(),storage=new Map(),nodes=new Map();
 function makeNode(value=''){
  const listeners=new Map();
  return {value,textContent:'',tagName:'BUTTON',dataset:{},listeners,
   addEventListener(type,fn){listeners.set(type,fn)},
   fire(type,data={}){listeners.get(type)?.({preventDefault(){},pointerId:1,...data})}};
 }
 const ctx=new Proxy({},{
  get(target,key){
   if(key in target)return target[key];
   if(key==='createLinearGradient')return ()=>({addColorStop(){}});
   if(['fillRect','fillText','beginPath','moveTo','lineTo','fill','stroke'].includes(key))return ()=>{};
   return target[key];
  },
  set(target,key,value){target[key]=value;return true}
 });
 const canvas=makeNode();canvas.getContext=()=>ctx;
 for(const id of ['#profile','#theme','#seed','#mode','#hero-class','#map-toggle','#next','#resume','#pause','#play-seed','#generate','#status'])nodes.set(id,makeNode());
 nodes.set('#game',canvas);
 nodes.get('#profile').value='precision';nodes.get('#theme').value='forest';nodes.get('#mode').value='campaign';nodes.get('#hero-class').value='strider';
 const touch=['ArrowLeft','ArrowRight','Space','ShiftLeft'].map(key=>{
  const n=makeNode();n.dataset.key=key;n.setPointerCapture=()=>{};return n;
 });
 let nextFrame=null;
 const window={addEventListener:(name,fn)=>events.set(name,fn)};
 const document={
  hidden:false,
  querySelector:(selector)=>nodes.get(selector),
  querySelectorAll:(selector)=>selector==='[data-key]'?touch:[],
  addEventListener:(name,fn)=>events.set('document:'+name,fn)
 };
 const sandbox={window,document,PlatformFactory,Date,Math,console,
  requestAnimationFrame(fn){nextFrame=fn},
  localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,val)=>storage.set(key,val)}
 };
 vm.createContext(sandbox);vm.runInContext(inline[1],sandbox,{filename:'index.html'});
 function read(expression){return vm.runInContext(expression,sandbox)}
 let time=0;
 function frames(hz,count){for(let i=0;i<count;i++){assert.ok(nextFrame,'animation loop stopped');time+=1000/hz;nextFrame(time)}}
 function key(code){events.get('keydown')({code,repeat:false,preventDefault(){}})}
 return {read,frames,key,events,nodes,touch,storage};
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

// Complete the first seed-42 bridge with ordinary movement and jump inputs.
{
 const {read,key,events}=boot();
 const release=code=>events.get('keyup')({code});
 read('reset(42)');
 key('ArrowRight');
 read('for(let i=0;i<25;i++)update()');
 for(let i=0;i<5;i++){
  key('Space');read('update()');release('Space');
  if(i===4){read('for(let j=0;j<23;j++)update()');release('ArrowRight');}
  read('for(let j=0;j<70&&!hero.onGround;j++)update();draw()');
  assert.equal(read('world.ledges.indexOf(hero.support)'),i);
  if(i===2)assert.ok(read('world.ledges[2].claimed&&score>=10'));
 }
 assert.ok(read('world.ledges[1].timer<0'));
 release('ArrowRight');key('ArrowDown');
 read('for(let i=0;i<19;i++)update()');
 assert.ok(read('hero.y+hero.h>world.ledges[4].y'));
 console.log('Bridge traversal, reward, collapse and drop passed');
}

// Compare emitted pixel commands, keeping the simulation frozen.
{
 const {read}=boot();
 read('reset(42);globalThis.ops=[];ctx.fillRect=(...args)=>ops.push([ctx.fillStyle,...args])');
 const render=code=>read('ops.length=0;'+code+';JSON.stringify(ops)');
 const before=read('JSON.stringify([world,hero])');
 assert.equal(render('draw()'),render('draw()'));
 assert.equal(read('JSON.stringify([world,hero])'),before);
 const scenes=['forest','twilight','ember'].map(t=>render("world.theme='"+t+"';skyline()"));
 assert.equal(new Set(scenes).size,3);
 const poses=new Set();
 for(const id of ['strider','bulwark','skybound']){
  read("hero.heroClass='"+id+"'");
  for(const [onGround,vx,vy,dash] of [[true,0,0,0],[true,4,0,0],[false,3,-8,0],[false,3,7,0],[true,4,0,6]]){
   poses.add(render('Object.assign(hero,{onGround:'+onGround+',vx:'+vx+',vy:'+vy+',dashFrames:'+dash+'});frame=8;drawAdventurer()'));
  }
 }
 assert.equal(poses.size,15);
 assert.notEqual(render('hero.facing=1;drawAdventurer()'),render('hero.facing=-1;drawAdventurer()'));
 console.log('15 hero poses, facing, biome scenery and render isolation passed');
}
