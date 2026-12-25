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

const {isBossArenaActive}=require('../generator.js');
const arena={min:1000,max:1400,defeated:false};
for(const x of [560,1500,559,1501,NaN,Infinity])assert.equal(isBossArenaActive(arena,{x}),false);
for(const x of [561,1000,1499])assert.equal(isBossArenaActive(arena,{x}),true);
assert.equal(isBossArenaActive({...arena,defeated:true},{x:1000}),false);
assert.equal(isBossArenaActive(null,{x:1000}),false);
assert.equal(isBossArenaActive(arena,null),false);
console.log('Boss arena music boundary checks passed');


const {generateSoundCue}=require('../generator.js');
for(const kind of ['jump','land','pickup','damage','secret']){
 const cue=generateSoundCue(kind,42);
 assert.deepEqual(cue,generateSoundCue(kind,42));
 assert.notDeepEqual(cue,generateSoundCue(kind,43));
 assert.ok(cue.startHz>=50&&cue.endHz>=50&&cue.duration>0&&cue.duration<=0.3&&cue.gain<=0.2);
 assert.equal(cue.provenance,'original-procedural');
}
assert.throws(()=>generateSoundCue('constructor',0),RangeError);
assert.throws(()=>generateSoundCue('jump',-1),RangeError);
assert.ok(generateSoundCue('jump').endHz>generateSoundCue('jump').startHz);
assert.ok(generateSoundCue('damage').endHz<generateSoundCue('damage').startHz);
