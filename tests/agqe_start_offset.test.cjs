const assert=require('node:assert/strict');
const {generate,simulatePlatformTransfer}=require('../generator.js');
const {continuousEvidence}=require('../tools/agqe_transfer_evidence.cjs');
const recovered=[],unresolved=[];let baseline=0,attempted=0;
for(let seed=1;seed<=256;seed++){
 const stage=generate(seed),report=continuousEvidence(stage,'a'.repeat(40));
 for(const a of report.witnesses){
  attempted++;
  if(a.witness){baseline++;continue;}
  let win=null;
  search:for(const startOffset of [8,16,24,32,48,64,96])for(const landingAim of ['near','center','far'])for(let dashFrames=0;dashFrames<=12;dashFrames++){
   const s=structuredClone(stage);
   const options={maxFrames:300,skyHops:4,landingAim,dashFrames,startOffset};
   const result=simulatePlatformTransfer(s,s.profile,s.platforms[a.from],s.platforms[a.to],options);
   if(result.ok){win={...options,frames:result.frames};break search;}
  }
  (win?recovered:unresolved).push({seed,from:a.from,to:a.to,witness:win});
 }
}
assert.ok(baseline>=3817);
console.log('AGQE start offset batch',JSON.stringify({attempted,baseline,covered:baseline+recovered.length,recovered,unresolved}));
