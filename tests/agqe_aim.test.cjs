const assert=require('node:assert/strict');
const {generate,simulatePlatformTransfer}=require('../generator.js');
const {aimEvidence,strategyEvidence}=require('../tools/agqe_transfer_evidence.cjs');
for(const seed of [1,42,12345]){
 const stage=generate(seed),before=structuredClone(stage),rev='a'.repeat(40);
 const baseline=strategyEvidence(stage,rev),report=aimEvidence(stage,rev);
 assert.deepEqual(report.trials,baseline.trials);
 assert.deepEqual(stage,before);
 assert.deepEqual(report,aimEvidence(stage,rev));
 for(const route of report.routes.filter(r=>!r.reached&&!report.trials.some(t=>t.from===r.from&&t.to===r.to&&t.reached))){
  assert.deepEqual(report.aimTrials.filter(t=>t.from===route.from&&t.to===route.to).map(t=>t.landingAim),['near','center','far']);
 }
 const a=structuredClone(stage),b=structuredClone(stage);
 assert.deepEqual(simulatePlatformTransfer(a,a.profile,a.platforms[0],a.platforms[1]),simulatePlatformTransfer(b,b.profile,b.platforms[0],b.platforms[1],{landingAim:'near'}));
 console.log('AGQE aim trials',JSON.stringify({seed,trials:report.aimTrials}));
}

// Reject unknown aim modes without mutating the stage.
{
 const stage=generate(1),before=structuredClone(stage);
 const result=simulatePlatformTransfer(stage,stage.profile,stage.platforms[0],stage.platforms[1],{landingAim:'invalid'});
 assert.equal(result.ok,false);
 assert.equal(result.frames,0);
 assert.deepEqual(stage,before);
}
