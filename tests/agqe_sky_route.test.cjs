const assert=require('node:assert/strict');
const {generate}=require('../generator.js');
const {skyRouteEvidence,transferEvidence}=require('../tools/agqe_transfer_evidence.cjs');
for(const seed of [1,42,12345]){
 const stage=generate(seed),before=structuredClone(stage),rev='a'.repeat(40);
 const report=skyRouteEvidence(stage,rev),direct=transferEvidence(stage,rev);
 assert.deepEqual(report.attempts,direct.attempts);
 assert.deepEqual(stage,before);
 assert.deepEqual(report,skyRouteEvidence(stage,rev));
 assert.equal(report.recoveries.length,direct.attempts.filter(a=>a.landingSurface?.kind==='sky').length);
 for(const a of report.recoveries){
  assert.ok(stage.skyLedges[a.viaSky]);
  assert.equal(typeof a.reached,'boolean');
  assert.equal(a.reached,a.reason==='Landed on target');
 }
 assert.equal(report.promotion_authorized,false);
}
