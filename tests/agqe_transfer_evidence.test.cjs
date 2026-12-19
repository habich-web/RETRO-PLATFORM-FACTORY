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
 const expected=simulatePlatformTransfer(copy,copy.profile,copy.platforms[a.from],copy.platforms[a.to],{landingDiagnostics:true});
 assert.equal(a.landed,expected.ok);
 const legacy=structuredClone(stage);
 const original=simulatePlatformTransfer(legacy,legacy.profile,legacy.platforms[a.from],legacy.platforms[a.to]);
 assert.equal(Object.hasOwn(original,'landingSurface'),false);
 assert.equal(original.ok,expected.ok);
 assert.equal(original.frames,expected.frames);
 assert.equal(a.frames,expected.frames);
 assert.deepEqual(a.landingSurface,expected.landingSurface??null);
 if(a.landed)assert.equal(a.landingSurface.kind,'target');
}
assert.equal(report.promotion_authorized,false);
assert.throws(()=>transferEvidence(stage,'invalid'));

// The production simulator must identify the actual optional sky surface.
for(const seed of [1,42,12345]){
 const level=generate(seed), evidence=transferEvidence(level,revision);
 for(const attempt of evidence.attempts){
  const surface=attempt.landingSurface;
  if(surface?.kind==='sky')assert.ok(level.skyLedges[surface.index]);
  if(attempt.reason==='Landed on another surface')assert.notEqual(surface.kind,'other');
 }
}
