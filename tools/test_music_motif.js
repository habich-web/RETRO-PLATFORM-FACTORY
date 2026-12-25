const assert=require('node:assert/strict');
const {generateMusicMotif}=require('../generator.js');
for(const mode of ['explore','boss']){
 for(const seed of [0,1,42,4294967295]){
  const m=generateMusicMotif(seed,mode);
  assert.deepEqual(m,generateMusicMotif(seed,mode));
  assert.equal(m.notes.length,16);
  assert.ok(m.notes.every(n=>Number.isInteger(n.midi)&&n.midi>=48&&n.midi<=82&&n.ticks===1));
 }
 assert.notDeepEqual(generateMusicMotif(1,mode).notes,generateMusicMotif(2,mode).notes);
}
assert.throws(()=>generateMusicMotif(-1));
assert.throws(()=>generateMusicMotif(1,'unknown'));
console.log('Music motif checks passed');
