'use strict';
const assert=require('node:assert/strict');
const {
 generate,validateStage,PROFILES,THEMES,activateDash,stepDash,
 collectHearts,completionMedal,advanceBoss,strikeBoss,touchesHazard
}=require('../generator.js');

// The entire seed/theme/profile matrix must generate the same extras every time.
let checked=0;
for(const profile of Object.keys(PROFILES))for(const theme of Object.keys(THEMES)){
 for(let seed=0;seed<220;seed++){
  const stage=generate(seed,profile,theme);checked++;
  assert.deepEqual(stage,generate(seed,profile,theme),'Determinism '+profile+'/'+theme+'/'+seed);
  assert.deepEqual(validateStage(stage),{ok:true,issues:[]},'Validation '+profile+'/'+theme+'/'+seed);
  assert.equal(stage.hearts.length,2,'Two restorative hearts required');
  assert.deepEqual(stage.hearts.map(h=>h.platformIndex),[5,10]);
  assert.equal(stage.boss.attackTimer,0);
  assert.deepEqual(stage.boss.shots,[]);
  for(const item of stage.hearts){
   const platform=stage.platforms[item.platformIndex];
   assert.ok(item.x>=platform.x+25);
   const p={x:item.x-8,y:item.y-8,w:28,h:42,health:1};
   assert.equal(collectHearts(stage,p),1,'Heart must be collectible');
   assert.equal(p.health,2,'Heart restores exactly one health');
   assert.equal(collectHearts(stage,p),0,'Heart is one-shot');
  }
  assert.equal(collectHearts(stage,{x:-100,y:-100,w:28,h:42,health:1}),0);
 }
}
// At full health the healing item must remain on the map for later.
const healer=generate(210);
const item=healer.hearts[0];
const hero={x:item.x-8,y:item.y-8,w:28,h:42,health:3};
assert.equal(collectHearts(healer,hero),0);
assert.equal(item.got,false);
hero.health=2;
assert.equal(collectHearts(healer,hero),1);
assert.equal(hero.health,3);
// Dash is a bounded burst, cannot be retriggered mid-cooldown.
const runner={vx:0,vy:9,dashFrames:0,dashCooldown:0,dashDir:1};
assert.equal(activateDash(runner,-1),true);
assert.equal(runner.dashDir,-1);
assert.equal(activateDash(runner,1),false);
let dashTicks=0;
while(runner.dashFrames>0){
 assert.equal(stepDash(runner),true);
 assert.equal(runner.vx,-11.5);
 assert.ok(runner.vy<=1.3);
 dashTicks++;
}
assert.equal(dashTicks,11);
assert.equal(stepDash(runner),false);
assert.equal(activateDash(runner,1),false);
for(let i=0;i<100;i++)stepDash(runner);
assert.equal(activateDash(runner,1),true);
assert.equal(activateDash(runner,0),false);
assert.equal(activateDash(null,1),false);
// Attack timings intensify by phase, with a windup and bounded projectiles.
for(const health of [3,2,1]){
 const stage=generate(99);const boss=stage.boss;boss.health=health;
 const player={x:boss.min-120,y:boss.y-45,w:28,h:42};
 const period=160+(health-3)*30;
 for(let f=1;f<period;f++){
  assert.equal(advanceBoss(boss,player),true);
  assert.equal(boss.shots.length,0,'Boss fired too early at '+f+'/'+period);
 }
 assert.equal(boss.attackTimer,period-1,'Attack timer should telegraph 30 frames');
 assert.equal(advanceBoss(boss,player),true);
 assert.equal(boss.shots.length,1,'Attack should spawn at period');
 assert.equal(boss.attackTimer,0);
 const shot=boss.shots[0],x=shot.x;
 assert.ok(shot.vx<-4,'Energy attack must travel toward player');
 advanceBoss(boss,player);
 assert.ok(boss.shots[0].x<x,'Energy projectile should move left');
 for(let i=0;i<250;i++)advanceBoss(boss,null);
 assert.equal(boss.shots.length,0,'Projectiles should expire when out of arena');
}
// Boss should not fire at a distant idle character.
const idle=generate(3).boss;
for(let i=0;i<500;i++)advanceBoss(idle,{x:10,y:440});
assert.equal(idle.shots.length,0);
assert.equal(idle.attackTimer,0);
// Defeat always stops any remaining projectiles.
idle.shots.push({x:idle.x,y:idle.y,w:17,h:13,vx:-4.8});
for(let i=0;i<3;i++){idle.hitCooldown=0;assert.ok(strikeBoss(idle,'stomp'));}
assert.equal(idle.defeated,true);
assert.deepEqual(idle.shots,[]);
assert.equal(advanceBoss(idle,{x:idle.x-100}),false);
// Medal grading depends on real challenge progress, not RNG or renderer FPS.
assert.equal(completionMedal(0,3,3,60*70),'GOLD');
assert.equal(completionMedal(0,3,3,60*91),'SILVER');
assert.equal(completionMedal(2,1,3,60*200),'SILVER');
assert.equal(completionMedal(3,3,3,60*70),'BRONZE');
assert.equal(completionMedal(0,0,3,60*25),'BRONZE');
assert.equal(completionMedal(-1,0,3,40),null);
// A new pickup must remain far away from all checkpoint respawn spots.
for(const theme of Object.keys(THEMES)){
 const stage=generate(894,'precision',theme);
 for(const cp of stage.checkpoints){
  const hero={x:cp.x,y:cp.y-42,w:28,h:42};
  assert.ok(stage.hearts.every(h=>!touchesHazard(hero,{x:h.x-12,y:h.y-14,w:24,h:28})));
 }
}
for(const mutation of [
 stage=>{stage.hearts[0].x=0;},
 stage=>{stage.hearts[1].y=NaN;},
 stage=>{stage.boss.attackTimer=-3;},
 stage=>{stage.boss.shots=null;},
]){
 const stage=generate(42);mutation(stage);
 assert.equal(validateStage(stage).ok,false,'Invalid recovery/combat setup must be rejected');
}
console.log('PASS: '+checked+' seeded stages; hearts, dash, timed projectiles, boss lifecycle and medal grading');
