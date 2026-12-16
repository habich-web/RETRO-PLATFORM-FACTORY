'use strict';
const assert=require('node:assert/strict');
const {
 generate,validateStage,PROFILES,THEMES,resolveEnemyContact,
 advanceEnemy,isVentActive,advanceBoss,strikeBoss,touchesHazard
}=require('../generator.js');
let stages=0;
const kinds=new Set();
for(const profile of Object.keys(PROFILES))for(const theme of Object.keys(THEMES)){
 for(let seed=0;seed<150;seed++){
  const stage=generate(seed,profile,theme);stages++;
  assert.deepEqual(stage,generate(seed,profile,theme),'Seed replay changed world content');
  assert.deepEqual(validateStage(stage),{ok:true,issues:[]},'Invalid '+profile+'/'+theme+'/'+seed);
  assert.equal(stage.biomeDevices.length,3);
  assert.equal(stage.boss.health,3);assert.equal(stage.boss.maxHealth,3);
  assert.equal(stage.boss.y+stage.boss.h,stage.platforms.at(-1).y);
  assert.ok(stage.boss.max+stage.boss.w<stage.finish,'Boss must not overlap portal');
  assert.ok(!stage.enemies.some(e=>e.x+34>stage.boss.min&&e.x<stage.boss.max+stage.boss.w),'Arena must be exclusive');
  const expected={forest:'mushroom',ember:'vent',twilight:'updraft'}[theme];
  for(const d of stage.biomeDevices){
   assert.equal(d.kind,expected);
   const p=stage.platforms[d.platformIndex];
   assert.ok(d.x>=p.x+50&&d.x+d.w<=p.x+p.w-100,'Device occupies safe entry corridor');
   assert.equal(d.y+d.h,p.y,'Device anchored to its biome platform');
   if(theme==='ember'){
    const active=150-d.phase;
    assert.equal(isVentActive(d,active),true,'Vent has an active window');
    assert.equal(isVentActive(d,active+70),false,'Vent has a recovery window');
    assert.equal(isVentActive(d,active+150),true,'Vent repeats after 150 frames');
   }else assert.equal(isVentActive(d,150),false,'Only Ember can burn');
   const nearbyCheckpoint=stage.checkpoints.some(cp=>
    cp.platformIndex===d.platformIndex&&touchesHazard(
      {x:cp.x,y:cp.y-42,w:28,h:42},d));
   assert.equal(nearbyCheckpoint,false,'Biome device must not overlap a respawn');
  }
  for(const e of stage.enemies){
   kinds.add(e.kind);assert.ok(['runner','hopper','glider'].includes(e.kind));
   assert.ok(e.min<=e.x&&e.x<=e.max);
   const before=structuredClone(e);
   assert.equal(advanceEnemy(e,120,profile),true);
   assert.ok(e.x>=e.min&&e.x<=e.max,'Moving enemy remains in bounds');
   if(e.kind==='runner')assert.equal(e.y,before.y,'Runner remains grounded');
   if(e.kind==='hopper')assert.ok(e.y<=e.originY,'Hopper travels above base');
   if(e.kind==='glider')assert.ok(Math.abs(e.y-e.originY)<=22,'Glider flies bounded arc');
  }
 }
}
assert.deepEqual([...kinds].sort(),['glider','hopper','runner']);
const battle=generate(1111).boss;
assert.equal(strikeBoss(battle,'hit'),null);
assert.equal(strikeBoss(battle,'stomp'),'hit');
assert.equal(battle.health,2);
assert.equal(strikeBoss(battle,'stomp'),null,'Cooldown blocks instant multi-hit');
for(let i=0;i<35;i++)advanceBoss(battle);
assert.equal(battle.hitCooldown,0);
assert.equal(strikeBoss(battle,'stomp'),'hit');assert.equal(battle.health,1);
battle.hitCooldown=0;assert.equal(strikeBoss(battle,'stomp'),'defeated');
assert.equal(battle.defeated,true);
assert.equal(strikeBoss(battle,'stomp'),null);
assert.equal(advanceBoss(battle),false);
const hero={x:battle.x+12,y:battle.y-38,w:28,h:42,vy:9};
assert.equal(resolveEnemyContact(hero,{...battle,defeated:false},battle.y-60),'stomp','Large sentinel hitbox supports stomps');
assert.equal(resolveEnemyContact(hero,{...battle,defeated:false,w:-1},battle.y-60),null,'Invalid boss hitbox rejected');
for(const mutation of [
 stage=>{stage.biomeDevices[0].x=-1},
 stage=>{stage.biomeDevices[0].kind='not-a-biome'},
 stage=>{stage.biomeDevices[1].phase=Number.NaN},
 stage=>{stage.boss.health=-2},
 stage=>{stage.boss.min=stage.finish+1},
 stage=>{stage.boss.y=Number.NaN},
 stage=>{stage.enemies[0].kind='invalid'},
 stage=>{stage.enemies[0].x=Number.POSITIVE_INFINITY}
]){
 const stage=generate(42);mutation(stage);
 assert.equal(validateStage(stage).ok,false,'Corrupted biome, boss or enemy should fail validation');
}
console.log('PASS: '+stages+' seeded stages across 9 profile/theme combinations; themed devices, AI archetypes, sentinel and bounds');
