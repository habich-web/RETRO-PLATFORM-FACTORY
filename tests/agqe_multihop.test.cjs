const assert=require('node:assert/strict');
const {generate}=require('../generator.js');
const {multiHopEvidence,skyRouteEvidence}=require('../tools/agqe_transfer_evidence.cjs');
for(const seed of [1,42,12345]){
 const stage=generate(seed),before=structuredClone(stage),rev='a'.repeat(40);
 const report=multiHopEvidence(stage,rev),baseline=skyRouteEvidence(stage,rev);
 assert.deepEqual(report.attempts,baseline.attempts);
 assert.deepEqual(stage,before);
 assert.deepEqual(report,multiHopEvidence(stage,rev));
 assert.equal(report.routes.length,baseline.recoveries.length);
 for(const [i,route] of report.routes.entries()){
  assert.ok(route.via.length<=4);
  assert.equal(new Set(route.via).size,route.via.length);
  assert.equal(route.via[0],baseline.recoveries[i].viaSky);
  if(baseline.recoveries[i].reached)assert.equal(route.reached,true);
 }
 assert.equal(report.promotion_authorized,false);
 console.log('AGQE multi-hop',JSON.stringify({seed,routes:report.routes}));
}
