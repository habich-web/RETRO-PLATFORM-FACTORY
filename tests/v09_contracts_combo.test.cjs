'use strict';
const assert=require('node:assert/strict');
const {
 generate,validateStage,makeContract,contractProgress,completeContract,
 advanceCombo,weatherParticle,PROFILES,THEMES,CONTRACTS
}=require('../generator.js');
let worlds=0;
const seen=new Set();
for(const profile of Object.keys(PROFILES))for(const theme of Object.keys(THEMES)){
 for(let seed=0;seed<240;seed++){
  const stage=generate(seed,profile,theme);worlds++;
  assert.deepEqual(validateStage(stage),{ok:true,issues:[]});
  assert.deepEqual(stage.contract,makeContract(seed,theme));
  seen.add(stage.contract.kind);
  assert.deepEqual(contractProgress(stage,{stomps:0}),
   {value:0,target:stage.contract.target,completed:false});
  assert.equal(completeContract(stage,{stomps:0}),0);
  const c=stage.contract;
  if(c.kind==='shards')for(const s of stage.shards.slice(0,c.target-1))s.got=true;
  if(c.kind==='relics')for(const x of stage.relics.slice(0,c.target-1))x.got=true;
  if(c.kind==='caches')for(const x of stage.caches.slice(0,c.target-1))x.opened=true;
  const stats={stomps:c.kind==='stomps'?c.target-1:0};
  assert.equal(completeContract(stage,stats),0,'Contract must not award early');
  if(c.kind==='shards')stage.shards[c.target-1].got=true;
  if(c.kind==='relics')stage.relics[c.target-1].got=true;
  if(c.kind==='caches')stage.caches[c.target-1].opened=true;
  if(c.kind==='stomps')stats.stomps++;
  assert.equal(completeContract(stage,stats),12,'Completion pays once');
  assert.equal(completeContract(stage,stats),0,'Completion must not repeat');
  assert.equal(stage.contract.completed,true);
  assert.deepEqual(validateStage(stage),{ok:true,issues:[]},
    'Completing contracts must not corrupt stage data');
  const weather=weatherParticle(seed,theme,seed+125,4);
  assert.deepEqual(weather,weatherParticle(seed,theme,seed+125,4),
   'No non-deterministic atmospheric frames');
  assert.ok(weather.x>=0&&weather.x<960&&weather.y>=0&&weather.y<540);
  assert.ok(weather.alpha>0&&weather.alpha<=1);
  assert.ok(['rain','embers','snow'].includes(weather.type));
 }
}
assert.deepEqual([...seen].sort(),CONTRACTS.map(c=>c.kind).sort());
for(const modify of [
 st=>{st.contract.target=999},
 st=>{st.contract.kind='cheat'},
 st=>{st.contract.reward=-1},
 st=>{st.contract.label='bad'},
 st=>{st.contract=null},
]){
 const broken=generate(45);modify(broken);
 assert.equal(validateStage(broken).ok,false);
}
assert.throws(()=>makeContract(-1,'forest'),/Invalid contract/);
assert.throws(()=>makeContract(1,'unknown'),/Invalid contract/);
assert.equal(weatherParticle(1,'unknown',10,1),null);
assert.equal(weatherParticle(1,'forest',-1,-1),null);
assert.equal(weatherParticle(1,'forest',0,2,0,500),null);
for(const [theme,type] of [['forest','rain'],['ember','embers'],['twilight','snow']]){
 const a=weatherParticle(13,theme,55,0);
 const b=weatherParticle(13,theme,56,0);
 assert.equal(a.type,type);
 assert.notDeepEqual([a.x,a.y],[b.x,b.y],'Weather must move between frames');
}
const chain={count:0,lastFrame:-10000,best:0};
assert.equal(advanceCombo(chain,1),1);
assert.equal(advanceCombo(chain,120),2);
assert.equal(advanceCombo(chain,121),3);
assert.equal(advanceCombo(chain,141),4);
assert.equal(advanceCombo(chain,161),5);
assert.equal(advanceCombo(chain,181),5,'Combo never exceeds x5');
assert.equal(chain.best,5);
assert.equal(advanceCombo(chain,310),1,'Expired streak resets');
assert.equal(chain.best,5,'Best combo survives streak reset');
assert.equal(advanceCombo(chain,-1),0);
console.log('PASS: '+worlds+' deterministic challenge worlds; once-only rewards; seeded weather; five-hit combo bounds');

for(const theme of ['forest','ember','twilight']){
 const at=(frame,index)=>weatherParticle(987,theme,frame,index,320,180);
 const delta=(frame,index)=>(at(frame+1,index).x-at(frame,index).x+480)%320-160;
 assert.ok(Math.abs(delta(0,0)-delta(120,0))>.01,'Wind changes over time');
 assert.ok(Math.abs(delta(0,0)-delta(0,1))>.01,'Particles drift independently');
 for(let i=0;i<42;i++){
  const initial=at(123,i);
  for(let f=0;f<720;f+=7){
   const q=at(f,i);
   assert.ok(q.x>=0&&q.x<320&&q.y>=0&&q.y<180);
   assert.ok(Math.abs(delta(f,i))<2,'No sudden gust jumps across wraps');
  }
  assert.deepEqual(at(123,i),initial,'Redrawing an earlier frame is deterministic');
 }
}
