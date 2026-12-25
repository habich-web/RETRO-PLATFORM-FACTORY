const assert=require('node:assert/strict');
const {generateMusicMotif}=require('../generator.js');
for(const mode of ['explore','boss']){
 for(const seed of [0,1,42,4294967295]){
  const m=generateMusicMotif(seed,mode);
  assert.deepEqual(m,generateMusicMotif(seed,mode));
  assert.equal(m.notes.length,16);
  assert.equal(m.ticksPerBeat,2);
  assert.equal(m.notes.reduce((sum,n)=>sum+n.ticks,0),32);
  assert.ok(new Set(m.notes.map(n=>n.ticks)).size>1);
  assert.ok(m.notes.every(n=>Number.isInteger(n.midi)&&n.midi>=48&&n.midi<=82&&Number.isInteger(n.ticks)&&n.ticks>=1&&n.ticks<=3));
 }
 assert.notDeepEqual(generateMusicMotif(1,mode).notes,generateMusicMotif(2,mode).notes);
}
assert.throws(()=>generateMusicMotif(-1));
assert.throws(()=>generateMusicMotif(1,'unknown'));
console.log('Music motif checks passed');

for(const mode of ['explore','boss']){
 const p=generateMusicMotif(42,mode).instrument;
 assert.equal(p.provenance,'original-procedural');
 assert.ok(p.gain>0&&p.gain<=0.25);
 assert.ok(['sine','triangle'].includes(p.oscillator));
 assert.ok(p.envelope.attack_s+p.envelope.decay_s+p.envelope.release_s<0.25);
}
assert.notDeepEqual(generateMusicMotif(42,'explore').instrument,generateMusicMotif(42,'boss').instrument);
