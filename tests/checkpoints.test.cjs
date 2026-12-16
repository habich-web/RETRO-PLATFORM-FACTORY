'use strict';
const assert=require('node:assert/strict');
const {generate,validateStage,PROFILES,THEMES,activateCheckpoint,respawnAtCheckpoint}=require('../generator.js');
for(const profile of Object.keys(PROFILES))for(const theme of Object.keys(THEMES)){
 for(let seed=0;seed<150;seed++){
  const stage=generate(seed,profile,theme);
  assert.deepEqual(stage.checkpoints.map(c=>c.platformIndex),[0,4,8,12]);
  assert.deepEqual(validateStage(stage),{ok:true,issues:[]});
  for(let i=1;i<stage.checkpoints.length;i++){
   const cp=stage.checkpoints[i],p=stage.platforms[cp.platformIndex];
   const hero={x:cp.flagX-27,y:p.y-42,w:28,h:42,onGround:false,support:p};
   assert.equal(activateCheckpoint(stage,hero,i-1),i-1,'No airborne checkpoint unlocks');
   hero.onGround=true;hero.support=null;
   assert.equal(activateCheckpoint(stage,hero,i-1),i-1,'Must stand on owning platform');
   hero.support=p;hero.x=cp.flagX-29;
   assert.equal(activateCheckpoint(stage,hero,i-1),i-1,'Must cross flag');
   hero.x=cp.flagX-27;
   assert.equal(activateCheckpoint(stage,hero,i-1),i,'Landing and crossing flag unlocks');
   assert.equal(activateCheckpoint(stage,hero,i),i,'Unlocked flag remains stable');
   const respawn={x:999,y:999,w:28,h:42,vx:8,vy:16,jumpHeld:false,coyoteFrames:6,jumpBufferFrames:7};
   assert.equal(respawnAtCheckpoint(stage,respawn,i,true),true);
   assert.equal(respawn.x,cp.x);assert.equal(respawn.y,p.y-42);
   assert.equal(respawn.vx,0);assert.equal(respawn.vy,0);
   assert.equal(respawn.onGround,true);assert.equal(respawn.support,p);
   assert.equal(respawn.coyoteFrames,0);assert.equal(respawn.jumpBufferFrames,0);
   assert.equal(respawn.jumpHeld,true);
   const nearbyEnemies=stage.enemies.filter(e=>e.min<=respawn.x+28&&e.max+34>=respawn.x);
   assert.equal(nearbyEnemies.length,0,'Respawn must stay outside patrol reach');
  }
 }
}
const stage=generate(44),hero={x:99,y:99,h:42};
assert.equal(respawnAtCheckpoint(stage,hero,-1),false);
assert.equal(hero.x,99,'Invalid checkpoint must not mutate hero');
assert.equal(respawnAtCheckpoint(stage,hero,99),false);
const corrupt=generate(44);corrupt.checkpoints[1].x=corrupt.platforms[4].x-10;
assert.equal(validateStage(corrupt).ok,false,'Off-platform checkpoint rejected');
console.log('PASS: 1,350 seeded stages, grounded checkpoint flags, safe recovery and validation');
