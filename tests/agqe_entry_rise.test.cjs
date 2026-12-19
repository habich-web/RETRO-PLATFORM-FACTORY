const assert=require('node:assert/strict');
const {generate,skyRoutes,canJump,PROFILES}=require('../generator.js');
const {strategyEvidence}=require('../tools/agqe_transfer_evidence.cjs');
const totals=[0,16,32,48,64].map(entryRise=>({entryRise,covered:0,attempted:0,skyLinks:0,baselineSkyLinks:0,gained:[],lost:[]}));
for(let seed=1;seed<=32;seed++){
 const stage=generate(seed),before=structuredClone(stage);
 assert.deepEqual(skyRoutes(seed,stage.platforms),stage.skyLedges);
 const baseline=strategyEvidence(structuredClone(stage),'a'.repeat(40));
 const covered=(r,a)=>a.landed||r.routes.some(b=>b.from===a.from&&b.to===a.to&&(b.reached||r.trials.some(c=>c.from===b.from&&c.to===b.to&&c.reached)));
 for(const t of totals){
  const copy=structuredClone(stage);
  copy.skyLedges=skyRoutes(seed,copy.platforms,{entryRise:t.entryRise});
  assert.equal(copy.skyLedges.length,stage.skyLedges.length);
  assert.deepEqual(copy.skyLedges.filter(p=>p.start!==0),stage.skyLedges.filter(p=>p.start!==0));
  const report=strategyEvidence(copy,'a'.repeat(40));
  for(const a of report.attempts){
   const old=baseline.attempts[a.from];
   const before=covered(baseline,old),after=covered(report,a);
   if(before!==after)t[after?'gained':'lost'].push({seed,from:a.from,to:a.to});
  }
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
assert.throws(()=>skyRoutes(1,generate(1).platforms,{entryRise:65}));
for(const t of totals)assert.equal(t.covered-totals[0].covered,t.gained.length-t.lost.length);
console.log('AGQE paired entry rise',JSON.stringify(totals));
