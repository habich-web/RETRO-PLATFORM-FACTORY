const assert=require('node:assert/strict');
const {generate}=require('../generator.js');
const {strategyEvidence,multiHopEvidence}=require('../tools/agqe_transfer_evidence.cjs');
for(const seed of [1,42,12345]){
 const stage=generate(seed),before=structuredClone(stage),rev='a'.repeat(40);
 const baseline=multiHopEvidence(stage,rev),report=strategyEvidence(stage,rev);
 assert.deepEqual(report.routes,baseline.routes);
 assert.deepEqual(stage,before);
 assert.deepEqual(report,strategyEvidence(stage,rev));
 assert.equal(report.trials.length,baseline.routes.filter(r=>!r.reached).length*4);
 for(const trial of report.trials){
  assert.ok([0,4,8,12].includes(trial.dashFrames));
  assert.ok(trial.via.length<=4);
  if(trial.dashFrames===0)assert.equal(trial.reached,false);
 }
 console.log('AGQE strategies',JSON.stringify({seed,trials:report.trials}));
}

// Ensure every unresolved route has exactly one trial per strategy.
for(const seed of [1,42,12345]){
 const report=strategyEvidence(generate(seed),'a'.repeat(40));
 for(const route of report.routes.filter(r=>!r.reached)){
  const trials=report.trials.filter(t=>t.from===route.from&&t.to===route.to);
  assert.deepEqual(trials.map(t=>t.dashFrames),[0,4,8,12]);
  assert.ok(trials.every(t=>Number.isSafeInteger(t.frames)&&t.frames>0));
 }
}
