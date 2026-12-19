'use strict';
const assert=require('node:assert/strict');
const {
 HEROES,heroLoadout,generateHeroAnimation,sampleHeroPose,airborneJump,activateDash,stepDash,
 generate,validateStage,breakCaches,collectHearts,PROFILES,THEMES,touchesHazard
}=require('../generator.js');

// Procedural hero animation is seeded, repeatable, and visual-only.
for(const id of Object.keys(HEROES)){
 const style=generateHeroAnimation(18484,id);
 assert.deepEqual(style,generateHeroAnimation(18484,id),'Animation seed must replay');
 assert.notDeepEqual(style,generateHeroAnimation(18485,id),'Different seeds should vary details');
 const hero={vx:2,vy:0,onGround:true,facing:1,gait:12,landTicks:0,dashFrames:0,invuln:0};
 const before={...hero};
 assert.equal(sampleHeroPose(style,hero,120).state,'run');
 assert.deepEqual(hero,before,'Pose sampling must not mutate physics state');
 assert.equal(sampleHeroPose(style,{...hero,vy:-4,onGround:false},121).state,'rise');
 assert.equal(sampleHeroPose(style,{...hero,vy:4,onGround:false},122).state,'fall');
 const dash=sampleHeroPose(style,{...hero,dashFrames:4,dashDir:-1},123);
 assert.equal(dash.state,'dash'); assert.equal(dash.facing,-1);
 assert.throws(()=>generateHeroAnimation(-1,id),/Invalid hero animation/);
}

// Cover the remaining animation transitions and non-finite frame fallback.
for(const id of Object.keys(HEROES)){
 const style=generateHeroAnimation(18484,id);
 const still={vx:0,vy:0,onGround:true,facing:-1,gait:0,landTicks:0,dashFrames:0,invuln:0};
 assert.equal(sampleHeroPose(style,still,120).state,'idle');
 assert.equal(sampleHeroPose(style,{...still,landTicks:2},120).state,'land');
 assert.equal(sampleHeroPose(style,{...still,invuln:80},120).state,'hurt');
 assert.equal(sampleHeroPose(style,{...still,facing:-1},120).facing,-1);
 assert.deepEqual(sampleHeroPose(style,still,NaN),sampleHeroPose(style,still,0),
  'Non-finite animation frame must safely use frame zero');
 assert.throws(()=>sampleHeroPose(null,still,0),/Invalid hero animation style/);
}

// Three meaningfully different player configurations, independent of movement mode.
assert.deepEqual(Object.keys(HEROES),['strider','skybound','bulwark']);
assert.throws(()=>heroLoadout('unknown'),/Unknown hero/);
for(const id of Object.keys(HEROES)){
 const cfg=HEROES[id],hero=heroLoadout(id);
 assert.equal(hero.heroClass,id);
 assert.equal(hero.health,cfg.health);
 assert.equal(hero.maxHealth,cfg.health);
 assert.equal(hero.maxAirJumps,cfg.airJumps);
 assert.equal(hero.dashDuration,cfg.dashFrames);
 assert.equal(hero.dashRecovery,cfg.dashCooldown);
 assert.ok(cfg.color.startsWith('#')&&cfg.trim.startsWith('#'));
 assert.equal(activateDash(hero,1),true);
 assert.equal(hero.dashFrames,cfg.dashFrames);
 assert.equal(hero.dashCooldown,cfg.dashCooldown);
 for(let i=0;i<cfg.dashFrames;i++)assert.equal(stepDash(hero),true);
 assert.equal(hero.dashFrames,0);
 assert.equal(activateDash(hero,1),false);
 for(let i=cfg.dashFrames;i<=cfg.dashCooldown;i++)stepDash(hero);
 assert.equal(activateDash(hero,-1),true,'Cooldown must expire');
}
const sky={...heroLoadout('skybound'),onGround:false,coyoteFrames:0,jumpBufferFrames:4,vy:9};
assert.equal(airborneJump(sky,true,15),true);
assert.equal(sky.airJumps,1);
assert.ok(sky.vy<0);
assert.equal(sky.jumpBufferFrames,0);
assert.equal(airborneJump(sky,true,15),false,'No free third jump');
assert.equal(airborneJump({...heroLoadout('strider'),onGround:false,coyoteFrames:0},true,13),false);
assert.equal(airborneJump({...heroLoadout('bulwark'),onGround:false,coyoteFrames:0},true,13),false);
assert.equal(airborneJump({...heroLoadout('skybound'),onGround:true,coyoteFrames:6},true,13),false);
assert.equal(airborneJump({...heroLoadout('skybound'),onGround:false,coyoteFrames:0},true,-5),false);

// Procedural secrets are one-shot and sit safely on stable platforms, away
// from patrol starts, spikes and checkpoints. Every hero can dash to open.
let generated=0;
for(const profile of Object.keys(PROFILES))for(const theme of Object.keys(THEMES)){
 for(let seed=0;seed<225;seed++){
  const stage=generate(seed,profile,theme);generated++;
  assert.deepEqual(validateStage(stage),{ok:true,issues:[]},'Bad stage '+seed+'/'+profile+'/'+theme);
  assert.deepEqual(stage,generate(seed,profile,theme),'Seed replay changed caches');
  assert.deepEqual(stage.caches.map(c=>c.platformIndex),[2,6,11]);
  assert.equal(stage.caches.length,3);
  for(const cache of stage.caches){
   const p=stage.platforms[cache.platformIndex];
   assert.equal(cache.y+cache.h,p.y);
   assert.ok(cache.x>=p.x&&cache.x+cache.w<p.x+50);
   assert.equal(stage.hazards.some(h=>touchesHazard(cache,h)),false);
   for(const cls of Object.keys(HEROES)){
    const h={...heroLoadout(cls),x:cache.x+3,y:cache.y-11,w:28,h:42,dashFrames:4};
    assert.equal(breakCaches(stage,h),1,'Dash must open cache once');
    assert.equal(cache.opened,true);
    assert.equal(breakCaches(stage,h),0,'Opening must not farm repeated points');
    cache.opened=false;
    h.dashFrames=0;
    assert.equal(breakCaches(stage,h),0,'Standing next to cache does not open it');
   }
   cache.opened=false;
  }
  for(const cls of Object.keys(HEROES)){
   const h={...heroLoadout(cls),x:stage.hearts[0].x-10,y:stage.hearts[0].y-10,w:28,h:42,health:1};
   assert.equal(collectHearts(stage,h),1,'Healing cache health '+cls);
   assert.equal(h.health,2,'Heart restores one, not full refill');
   stage.hearts[0].got=false;
  }
 }
}
// A five-heart Bulwark can be restored above the ordinary three-heart cap.
const stage=generate(1300),bulwark={
 ...heroLoadout('bulwark'),x:stage.hearts[0].x-9,y:stage.hearts[0].y-8,w:28,h:42,health:4
};
assert.equal(collectHearts(stage,bulwark),1);
assert.equal(bulwark.health,5);
for(const mutate of [
 x=>{x.caches[0].w=-1},
 x=>{x.caches[1].y=NaN},
 x=>{x.caches[1].platformIndex=999},
 x=>{x.caches[2].x=0},
 x=>{x.caches=[]}
]){
 const invalid=generate(37);mutate(invalid);
 assert.equal(validateStage(invalid).ok,false,'Unsafe secret cache must fail validation');
}
console.log('PASS: '+generated+' deterministic seeded stages, hero loadouts, double jump, dash upgrades, hidden caches, healing and bounds');
