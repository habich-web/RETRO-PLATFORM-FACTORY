const assert=require('node:assert/strict');
const {generate,simulatePlatformTransfer}=require('../generator.js');
const {continuousEvidence}=require('../tools/agqe_transfer_evidence.cjs');
let attempted=0,covered=0;const unresolved=[];
for(let seed=1;seed<=1024;seed++){
 const stage=generate(seed),before=structuredClone(stage);
 const report=continuousEvidence(stage,'a'.repeat(40));
 assert.deepEqual(stage,before);
 assert.equal(report.promotion_authorized,false);
 for(const a of report.witnesses){
  attempted++;
  if(!a.witness){unresolved.push({seed,from:a.from,to:a.to});continue;}
  const s=structuredClone(stage),{frames,...options}=a.witness;
  const result=simulatePlatformTransfer(s,s.profile,s.platforms[a.from],s.platforms[a.to],{maxFrames:300,...options});
  assert.equal(result.ok,true);assert.equal(result.frames,frames);covered++;
  if(seed<=32)assert.ok(a.witness);
 }
 if(seed<=256)assert.ok(report.witnesses.every(a=>a.witness));
}
console.log('AGQE continuous witness batch',JSON.stringify({attempted,covered,unresolved}));

assert.equal(attempted,15360);
assert.equal(covered,15360,'Full 1024-seed witness coverage regressed');
