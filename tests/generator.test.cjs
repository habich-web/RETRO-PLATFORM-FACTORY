const assert=require('node:assert/strict');
const {generate,PROFILES,THEMES}=require('../generator.js');
for(const profile of Object.keys(PROFILES)){
 for(const theme of Object.keys(THEMES)){
  const a=generate(12345,profile,theme),b=generate(12345,profile,theme);
  assert.deepEqual(a,b,'same seed must yield identical level');
  assert.equal(a.platforms.length,16);
  assert.ok(a.length>4000);
  for(let i=1;i<a.platforms.length;i++){
   const previous=a.platforms[i-1],current=a.platforms[i];
   assert.ok(current.x-previous.x-previous.w<=64,'jump gap too wide');
   assert.ok(Math.abs(current.y-previous.y)<=25,'height change too large');
   assert.ok(current.w>=245,'landing zone too small');
  }
  for(const e of a.enemies)assert.ok(e.min<e.max);
  for(const g of a.shards)assert.ok(a.platforms.some(p=>g.x>=p.x&&g.x<p.x+p.w));
 }
}
assert.notDeepEqual(generate(1),generate(2),'different seeds should change level');
assert.throws(()=>generate(-1),/Seed/);
assert.throws(()=>generate(5,'unknown'),/Unknown/);
console.log('Generator determinism, bounds, profile/theme matrix: PASS');
