'use strict';
const assert=require('node:assert/strict');
const {generate,validateStage,PROFILES,THEMES,touchesHazard,collectRelics}=require('../generator.js');
let stages=0;
for(const profile of Object.keys(PROFILES))for(const theme of Object.keys(THEMES)){
 for(let seed=0;seed<100;seed++){
  const stage=generate(seed,profile,theme);stages++;
  assert.deepEqual(stage,generate(seed,profile,theme),'Seed replay changed geometry');
  assert.deepEqual(validateStage(stage),{ok:true,issues:[]},'Stage invariants at '+profile+'/'+theme+'/'+seed);
  assert.equal(stage.hazards.length,5,'Missing spike islands');
  assert.equal(stage.relics.length,3,'Missing sky relics');
  assert.equal(stage.decorations.length,stage.platforms.length);
  for(const h of stage.hazards){
   const owner=stage.platforms[h.platformIndex];
   assert.ok(h.x>owner.x+70&&h.x+h.w<owner.x+owner.w);
   assert.equal(h.y+h.h,owner.y,'Spikes should sit on their platform');
   const touching={x:h.x+5,y:h.y-30,w:28,h:42};
   assert.equal(touchesHazard(touching,h),true,'Grounded overlapping hero must hit spikes');
   assert.equal(touchesHazard({...touching,x:h.x+h.w},h),false,'Adjacent hero should be safe');
  }
  for(const cp of stage.checkpoints){
   const safe={x:cp.x,y:cp.y-42,w:28,h:42};
   assert.equal(stage.hazards.some(h=>touchesHazard(safe,h)),false,'Checkpoint spawn must be safe');
  }
  for(const relic of stage.relics){
   const player={x:relic.x-12,y:relic.y-14,w:28,h:42};
   assert.equal(collectRelics(stage,player),1,'A relic must be collectible');
   assert.equal(collectRelics(stage,player),0,'A relic must be one-shot');
   assert.equal(relic.got,true);
  }
  assert.equal(collectRelics(stage,{x:-500,y:-500,w:28,h:42}),0);
 }
}
for(const mutation of [
 stage=>{stage.hazards[0].x=-1},
 stage=>{stage.hazards[0].w=1000},
 stage=>{stage.hazards[0].y=NaN},
 stage=>{stage.relics[0].y=0},
 stage=>{stage.relics[0].x=-20}
]){
 const stage=generate(1337);mutation(stage);
 assert.equal(validateStage(stage).ok,false,'Corrupt hazards or relics must fail validation');
}
assert.equal(touchesHazard({x:1,y:1,w:0,h:10},{x:0,y:0,w:8,h:8}),false);
assert.equal(touchesHazard({x:NaN,y:1,w:10,h:10},{x:0,y:0,w:8,h:8}),false);
console.log('PASS: '+stages+' v0.4 generated stages, hazards, optional relics, checkpoint safety and deterministic replay');
