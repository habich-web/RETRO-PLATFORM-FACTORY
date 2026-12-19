const assert=require('node:assert/strict');
const {generate,simulatePlatformTransfer}=require('../generator.js');
const {transferEvidence}=require('../tools/agqe_transfer_evidence.cjs');
const stage=generate(12345),revision='a'.repeat(40),before=structuredClone(stage);
const report=transferEvidence(stage,revision);
assert.equal(report.attempts.length,stage.platforms.length-1);
assert.deepEqual(stage,before);
assert.deepEqual(report,transferEvidence(stage,revision));
for(const a of report.attempts){
 const copy=structuredClone(stage);
 const expected=simulatePlatformTransfer(copy,copy.profile,copy.platforms[a.from],copy.platforms[a.to]);
 assert.equal(a.landed,expected.ok);
 assert.equal(a.frames,expected.frames);
 assert.deepEqual(a.landingSurface,expected.landingSurface??null);
 if(a.landed)assert.equal(a.landingSurface.kind,'target');
}
assert.equal(report.promotion_authorized,false);
assert.throws(()=>transferEvidence(stage,'invalid'));
