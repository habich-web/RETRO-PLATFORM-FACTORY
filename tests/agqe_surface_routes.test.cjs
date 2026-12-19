const assert=require('node:assert/strict');
const {generate}=require('../generator.js');
const {surfaceRouteEvidence,aimEvidence}=require('../tools/agqe_transfer_evidence.cjs');
for(const seed of [1,42,12345]){
 const stage=generate(seed),before=structuredClone(stage),rev='a'.repeat(40);
 const baseline=aimEvidence(stage,rev),report=surfaceRouteEvidence(stage,rev);
 assert.deepEqual(report.aimTrials,baseline.aimTrials);
 assert.deepEqual(stage,before);
 assert.deepEqual(report,surfaceRouteEvidence(stage,rev));
 const unresolved=baseline.routes.filter(r=>!r.reached&&!baseline.trials.some(t=>t.from===r.from&&t.to===r.to&&t.reached)&&!baseline.aimTrials.some(t=>t.from===r.from&&t.to===r.to&&t.reached));
 assert.equal(report.surfaceTrials.length,unresolved.length);
 for(const t of report.surfaceTrials){
  assert.ok(t.via.length<=5);
  assert.equal(new Set(t.via.map(v=>v.kind+':'+v.index)).size,t.via.length);
  assert.ok(!t.via.some(v=>v.kind==='static'&&v.index===t.from));
 }
 assert.equal(report.promotion_authorized,false);
 console.log('AGQE surface trials',JSON.stringify({seed,trials:report.surfaceTrials}));
}

// Every recorded intermediate surface must exist in the generated stage.
for(const seed of [1,42,12345]){
 const stage=generate(seed),report=surfaceRouteEvidence(stage,'a'.repeat(40));
 for(const trial of report.surfaceTrials)for(const v of trial.via){
  const list={static:stage.platforms,moving:stage.movingPlatforms,sky:stage.skyLedges}[v.kind];
  assert.ok(Number.isInteger(v.index)&&v.index>=0&&list&&list[v.index]);
 }
}
