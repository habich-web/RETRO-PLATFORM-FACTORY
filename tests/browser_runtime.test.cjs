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
   if(key==='createLinearGradient')return ()=>({addColorStop(){}});
   if(['fillRect','fillText','beginPath','moveTo','lineTo','fill','stroke'].includes(key))return ()=>{};
   return target[key];
  },
  set(target,key,value){target[key]=value;return true}
 });
 const canvas=makeNode();canvas.getContext=()=>ctx;
 for(const id of ['#profile','#theme','#seed','#pause','#play-seed','#generate','#status'])nodes.set(id,makeNode());
 nodes.set('#game',canvas);
 nodes.get('#profile').value='precision';nodes.get('#theme').value='forest';
 const touch=['ArrowLeft','ArrowRight','Space'].map(key=>{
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
assert.equal(b.read('won'),true,'Reaching portal should complete stage');
assert.ok(b.storage.size>0,'Best time saved when stage is completed');
console.log('PASS: Node DOM/canvas smoke, seed replay, keyboard/touch controls, pause, 60/120Hz integration, portal and best time');
