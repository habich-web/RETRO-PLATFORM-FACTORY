'use strict';
const assert=require('node:assert/strict');
const {
 generate,validateStage,PROFILES,THEMES,campaignStageSeed,campaignStageTheme,
 advanceBoss,strikeBoss,touchesHazard
}=require('../generator.js');
const themes=Object.keys(THEMES);
let stages=0;
for(const profile of Object.keys(PROFILES)){
 for(const startTheme of themes){
  for(let baseSeed=0;baseSeed<200;baseSeed++){
   const seeds=new Set(),visited=new Set();
   for(let index=0;index<3;index++){
    const seed=campaignStageSeed(baseSeed,index);
    const theme=campaignStageTheme(startTheme,index);
    const stage=generate(seed,profile,theme);stages++;
    assert.deepEqual(validateStage(stage),{ok:true,issues:[]},'Invalid campaign world');
    assert.deepEqual(stage,generate(seed,profile,theme),'Campaign generation must be reproducible');
    assert.equal(stage.boss.variant,theme);
    assert.equal(stage.seed,seed);
    assert.equal(stage.theme,theme);
    assert.equal(stage.relics.length,3);
    seeds.add(seed);visited.add(theme);
    if(index===0)assert.equal(seed,baseSeed,'First world must preserve user input seed');
    const boss=stage.boss;
    const player={x:boss.min-200,y:boss.y-45,w:28,h:42};
    for(let i=0;i<160;i++)advanceBoss(boss,player);
    assert.equal(boss.shots.length,1,'One warned projectile per attack cycle');
    const shot=boss.shots[0];
    assert.equal(shot.type,({forest:'pod',ember:'cinder',twilight:'arc'})[theme]);
    assert.ok(shot.vx<-4&&shot.x<boss.x+8);
    assert.ok(touchesHazard({x:shot.x,y:shot.y,w:20,h:20},shot));
    const firstY=shot.y;
    for(let i=0;i<12;i++)advanceBoss(boss,null);
    assert.ok(shot.x<boss.x);
    if(theme==='forest'){
     assert.notEqual(shot.y,firstY,'Seed pod projectiles must follow gravity arc');
     assert.ok(shot.vy>-.5,'Seed pod rises and falls');
    }else if(theme==='twilight'){
     assert.notEqual(shot.y,firstY,'Storm projectiles oscillate');
     assert.ok(Math.abs(shot.y-shot.baseY)<=24);
    }else{
     assert.equal(shot.y,firstY,'Cinder shots skim in a straight line');
     assert.ok(shot.vx<-6,'Cinder shots must be faster');
    }
    for(let j=0;j<3;j++){
     boss.hitCooldown=0;
     assert.ok(strikeBoss(boss,'stomp'));
    }
    assert.equal(boss.defeated,true);
    assert.equal(boss.shots.length,0,'Boss cleanup after victory');
   }
   assert.equal(seeds.size,3,'Every campaign world should have a unique procedural seed');
   assert.equal(visited.size,3,'Every campaign should visit each biome exactly once');
  }
 }
}
assert.throws(()=>campaignStageSeed(-1,0),/campaign/);
assert.throws(()=>campaignStageSeed(7,3),/campaign/);
assert.throws(()=>campaignStageSeed(1,.5),/campaign/);
assert.throws(()=>campaignStageTheme('unknown',1),/theme/);
assert.throws(()=>campaignStageTheme('forest',-1),/theme/);
for(const type of themes){
 const broken=generate(44,'precision',type);broken.boss.variant='unknown';
 assert.equal(validateStage(broken).ok,false,'Boss must match world theme');
}
console.log('PASS: '+stages+' deterministic campaign worlds, theme rotation, distinct boss attacks and bounds');
