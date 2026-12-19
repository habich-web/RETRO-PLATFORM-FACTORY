const assert=require('node:assert/strict');
const {generate,skyRoutes,canJump,PROFILES}=require('../generator.js');
const {strategyEvidence}=require('../tools/agqe_transfer_evidence.cjs');
const totals=[0,8,16,24,32].map(clearance=>({clearance,covered:0,attempted:0,skyLinks:0,baselineSkyLinks:0}));
for(let seed=1;seed<=32;seed++){
 const stage=generate(seed),before=structuredClone(stage);
 assert.deepEqual(skyRoutes(seed,stage.platforms),stage.skyLedges);
 for(const t of totals){
  const copy=structuredClone(stage);
  copy.skyLedges=skyRoutes(seed,copy.platforms,{extraClearance:t.clearance});
  assert.equal(copy.skyLedges.length,stage.skyLedges.length);
  const report=strategyEvidence(copy,'a'.repeat(40));
  t.attempted+=report.attempts.length;
  t.covered+=report.attempts.filter(a=>a.landed).length+report.routes.filter(a=>a.reached||report.trials.some(b=>b.from===a.from&&b.to===a.to&&b.reached)).length;
  for(let i=1;i<copy.skyLedges.length;i++){
   if(copy.skyLedges[i].start!==copy.skyLedges[i-1].start)continue;
   t.skyLinks+=Number(canJump(copy.skyLedges[i-1],copy.skyLedges[i],PROFILES[copy.profile]));
   t.baselineSkyLinks+=Number(canJump(stage.skyLedges[i-1],stage.skyLedges[i],PROFILES[copy.profile]));
  }
 }
 assert.deepEqual(stage,before);
}
assert.throws(()=>skyRoutes(1,generate(1).platforms,{extraClearance:-1}));
console.log('AGQE paired sky clearance',JSON.stringify(totals));
