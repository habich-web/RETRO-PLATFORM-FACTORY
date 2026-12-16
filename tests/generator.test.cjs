const assert=require('node:assert/strict');
const {generate,PROFILES,THEMES,advanceJumpAssist}=require('../generator.js');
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
// Coyote time allows a late jump after walking off a platform.
const walker={onGround:true,jumpHeld:false,vy:0,coyoteFrames:0,jumpBufferFrames:0};
assert.equal(advanceJumpAssist(walker,false,13),false);
walker.onGround=false;
assert.equal(advanceJumpAssist(walker,true,13),true);
assert.equal(walker.vy,-13);
assert.equal(walker.coyoteFrames,0);
assert.equal(advanceJumpAssist(walker,true,13),false,'Holding jump must not auto-repeat');

// Jump buffering keeps an early press until the next safe landing.
const landing={onGround:false,jumpHeld:false,vy:7,coyoteFrames:0,jumpBufferFrames:0};
assert.equal(advanceJumpAssist(landing,true,15),false);
assert.ok(landing.jumpBufferFrames>0);
landing.onGround=true;
assert.equal(advanceJumpAssist(landing,true,15),true);
assert.equal(landing.vy,-15);

// A jump pressed too early must expire before the next landing.
const expired={onGround:false,jumpHeld:false,vy:7,coyoteFrames:0,jumpBufferFrames:0};
advanceJumpAssist(expired,true,10);
for(let i=0;i<8;i++)advanceJumpAssist(expired,false,10);
expired.onGround=true;
assert.equal(advanceJumpAssist(expired,false,10),false);
assert.equal(expired.vy,7);
console.log('Generator determinism, bounds, profile/theme matrix: PASS');
