const assert=require('node:assert/strict');
const {generate,PROFILES,THEMES,advanceJumpAssist,airborneJump,resolveEnemyContact,advanceEnemyPatrol}=require('../generator.js');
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
const visualA=generate(7654321,'precision','forest');
const visualB=generate(7654321,'precision','forest');
const visualOther=generate(7654321,'precision','ember');
assert.deepEqual(visualA.decorations,visualB.decorations,'same seed and biome must reproduce decoration');
assert.notDeepEqual(visualA.decorations,visualOther.decorations,'different biomes must dress the level differently');
assert.deepEqual(visualA.platforms,visualOther.platforms,'visual decoration stream must not alter gameplay geometry');
assert.deepEqual(visualA.shards,visualOther.shards,'visual decoration stream must not alter collectible placement');
// Graphics seed is independent from gameplay generation.
const graphicsBase=generate(7654321,'precision','forest',111);
const graphicsRepeat=generate(7654321,'precision','forest',111);
const graphicsVariant=generate(7654321,'precision','forest',222);
assert.equal(graphicsBase.graphicsSeed,111);
assert.deepEqual(graphicsBase.decorations,graphicsRepeat.decorations,'same graphics seed reproduces decoration');
assert.notDeepEqual(graphicsBase.decorations,graphicsVariant.decorations,'different graphics seed changes procedural decoration');
assert.notDeepEqual(graphicsBase.decorations.map(d=>d.type),graphicsVariant.decorations.map(d=>d.type),'different graphics seed changes decorative silhouettes');
assert.deepEqual(graphicsBase.decorations.map(d=>d.type),graphicsRepeat.decorations.map(d=>d.type),'same graphics seed reproduces decorative silhouettes');
for(const key of ['platforms','shards','enemies','hazards','movingPlatforms','relics','hearts','caches'])
 assert.deepEqual(graphicsBase[key],graphicsVariant[key],'graphics seed must not change gameplay '+key);
assert.throws(()=>generate(1,'precision','forest',-1),/Graphics seed/);
assert.throws(()=>generate(1,'precision','forest',4294967296),/Graphics seed/);
assert.notDeepEqual(generate(1),generate(2),'different seeds should change level');
assert.throws(()=>generate(-1),/Seed/);
assert.throws(()=>generate(5,'unknown'),/Unknown/);
// Invalid jump impulses must be rejected before coyote/buffer/held state changes.
assert.equal(advanceJumpAssist(null,true,13),false,'Missing hero is rejected');
for(const impulse of [NaN,Infinity,-Infinity,0,-1]){
 const hero={onGround:true,jumpHeld:false,vy:4,coyoteFrames:2,jumpBufferFrames:3,
  x:80,y:120,animation:7,customState:'preserved'};
 const before={...hero};
 assert.equal(advanceJumpAssist(hero,true,impulse),false,'Invalid jump impulse is rejected');
 assert.deepEqual(hero,before,'Invalid impulse must not mutate any hero field');
}
// Malformed air-jump counters and coyote time must be rejected without mutation.
for(const patch of [
 {airJumps:-1,maxAirJumps:1,coyoteFrames:0},
 {airJumps:0.5,maxAirJumps:1,coyoteFrames:0},
 {airJumps:0,maxAirJumps:-1,coyoteFrames:0},
 {airJumps:0,maxAirJumps:1.5,coyoteFrames:0},
 {airJumps:0,maxAirJumps:1,coyoteFrames:NaN},
 {airJumps:0,maxAirJumps:1,coyoteFrames:Infinity},
 {airJumps:0,maxAirJumps:1,coyoteFrames:-Infinity},
 {airJumps:0,maxAirJumps:1,coyoteFrames:-1}
]){
 const hero={onGround:false,airJumps:0,maxAirJumps:1,coyoteFrames:0,
  jumpBufferFrames:4,vy:6,customState:'preserved',...patch};
 const before={...hero};
 assert.equal(airborneJump(hero,true,14,false),false,'Invalid air-jump state is rejected');
 assert.deepEqual(hero,before,'Invalid air-jump state must not mutate hero');
}
const skybound={onGround:false,airJumps:0,maxAirJumps:1,coyoteFrames:0,jumpBufferFrames:5,vy:7};
assert.equal(airborneJump(skybound,true,15,false),true,'Valid Skybound midair jump remains available');
assert.equal(skybound.airJumps,1);
assert.equal(skybound.vy,-12.6);
const groundedPrecedence={onGround:false,airJumps:0,maxAirJumps:1,coyoteFrames:0,jumpBufferFrames:5,vy:7};
assert.equal(airborneJump(groundedPrecedence,true,15,true),false,'Ground jump takes precedence over air jump');
assert.equal(groundedPrecedence.airJumps,0);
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

// Enemy collision semantics: a falling top-down impact bounces, all other
// overlaps damage, and a defeated enemy is inert. Keep this deterministic.
const enemy={x:120,y:400,dir:1};
assert.equal(resolveEnemyContact(
 {x:122,y:359,w:28,h:42,vy:9},enemy,349),'stomp',
 'Landing from above must defeat the enemy');
assert.equal(resolveEnemyContact(
 {x:105,y:390,w:28,h:42,vy:0},enemy,390),'hit',
 'A horizontal side impact must not count as a stomp');
assert.equal(resolveEnemyContact(
 {x:122,y:410,w:28,h:42,vy:-6},enemy,416),'hit',
 'An upward collision must not defeat the enemy');
assert.equal(resolveEnemyContact(
 {x:122,y:350,w:28,h:42,vy:4},enemy,345),null,
 'No contact before entering enemy bounds');
assert.equal(resolveEnemyContact(
 {x:122,y:359,w:28,h:42,vy:9},{...enemy,defeated:true},349),null,
 'Defeated enemies must never collide');
assert.equal(resolveEnemyContact(
 {x:122,y:359,w:28,h:42,vy:9},{...enemy,x:200},349),null,
 'Separated enemy must never collide');
assert.equal(resolveEnemyContact(
 {x:122,y:359,w:28,h:42,vy:9},{...enemy,x:NaN},349),null,
 'Nonfinite enemy geometry must be ignored');
assert.equal(resolveEnemyContact(
 {x:122,y:359,w:28,h:42,vy:9},enemy,NaN),null,
 'Nonfinite previous position must be ignored');

// Patrols clamp to the platform corridor at turns; no overshoot into gaps.
const patrol={x:149,min:100,max:150,dir:1};
assert.equal(advanceEnemyPatrol(patrol,1.9),true);
assert.equal(patrol.x,150);
assert.equal(patrol.dir,-1);
assert.equal(advanceEnemyPatrol(patrol,1.9),true);
assert.ok(patrol.x>=100 && patrol.x<150);
patrol.x=100.5;patrol.dir=-1;
assert.equal(advanceEnemyPatrol(patrol,1.9),true);
assert.equal(patrol.x,100);
assert.equal(patrol.dir,1);
const frozen={...patrol};
assert.equal(advanceEnemyPatrol(patrol,-1),false,'Negative patrol speed rejected');
assert.deepEqual(patrol,frozen,'Invalid speed never mutates the enemy');
assert.equal(advanceEnemyPatrol({x:0,min:9,max:1,dir:1},2),false,
 'Inverted patrol corridor rejected');
const {advanceEnemy}=require('../generator.js');

const runner={x:120,min:100,max:200,dir:1,kind:'runner'};
const runnerSnapshot=JSON.stringify(runner);
assert.equal(advanceEnemy(runner,-1,'precision'),false);
assert.equal(JSON.stringify(runner),runnerSnapshot);
assert.equal(advanceEnemy(runner,0,'precision'),true);

const invalidEnemyInputs=[
 {name:'NaN frame',enemy:{x:120,min:100,max:200,dir:1,kind:'runner'},frame:NaN,profile:'precision'},
 {name:'positive infinity frame',enemy:{x:120,min:100,max:200,dir:1,kind:'runner'},frame:Infinity,profile:'precision'},
 {name:'negative infinity frame',enemy:{x:120,min:100,max:200,dir:1,kind:'runner'},frame:-Infinity,profile:'precision'},
 {name:'unknown profile',enemy:{x:120,min:100,max:200,dir:1,kind:'runner'},frame:12,profile:'unknown-profile'},
 {name:'unknown enemy kind',enemy:{x:120,min:100,max:200,dir:1,kind:'dragon',originY:90,phase:2},frame:12,profile:'precision'},
 {name:'invalid hopper animation state',enemy:{x:120,min:100,max:200,dir:1,kind:'hopper',originY:NaN,phase:2},frame:12,profile:'precision'},
 {name:'invalid glider animation state',enemy:{x:120,min:100,max:200,dir:1,kind:'glider',originY:90,phase:Infinity},frame:12,profile:'precision'}
];
for(const item of invalidEnemyInputs){
 const snapshot=structuredClone(item.enemy);
 assert.equal(advanceEnemy(item.enemy,item.frame,item.profile),false,item.name+' must be rejected');
 assert.deepEqual(item.enemy,snapshot,item.name+' must not mutate any enemy field');
}
const validRunner={x:120,min:100,max:200,dir:1,kind:'runner',customState:'kept'};
assert.equal(advanceEnemy(validRunner,10,'precision'),true);
assert.equal(validRunner.x,121.3);
assert.equal(validRunner.customState,'kept');
const validHopper={x:120,min:100,max:200,dir:1,kind:'hopper',originY:90,phase:0};
assert.equal(advanceEnemy(validHopper,10,'precision'),true);
assert.ok(Math.abs(validHopper.y-(90-Math.abs(Math.sin(.52))*34))<1e-10);
const validGlider={x:120,min:100,max:200,dir:1,kind:'glider',originY:90,phase:0};
assert.equal(advanceEnemy(validGlider,10,'precision'),true);
assert.ok(Math.abs(validGlider.y-(90+Math.sin(.39)*22))<1e-10);

console.log('Bounded enemy patrol turning behavior: PASS');
console.log('Enemy stomp and side-contact classification: PASS');
console.log('Generator determinism, bounds, profile/theme matrix: PASS');

// Seeded procedural character animations are reproducible and independent of terrain.
const {generateHeroAnimation,sampleHeroPose,HEROES}=require('../generator.js');
for(const id of Object.keys(HEROES)){
 const styles=Array.from({length:64},(_,seed)=>generateHeroAnimation(seed,id));
 assert.ok(new Set(styles.map(JSON.stringify)).size>8,'Seed must generate distinct recipes');
 for(let seed=0;seed<styles.length;seed++){
  const style=styles[seed];assert.deepEqual(style,generateHeroAnimation(seed,id));assert.ok(Object.isFrozen(style));
  const hero={x:100,y:150,w:28,h:42,vx:2,vy:0,onGround:true,facing:-1,dashFrames:0,invuln:0,gait:0,landTicks:0};
  const snapshot=JSON.stringify(hero);
  const expected=['idle','run','rise','fall','land','dash','hurt'];
  const variants=[{vx:0},{},{onGround:false,vy:-5},{onGround:false,vy:5},{landTicks:4},{dashFrames:4,dashDir:1},{invuln:85}];
  variants.forEach((v,i)=>{
   const state={...hero,...v};const before=JSON.stringify(state);
   const pose=sampleHeroPose(style,state,15);
   assert.equal(pose.state,expected[i]);assert.equal(pose.facing,i===5?1:-1);
   assert.ok(pose.footA<=0&&pose.footB<=0,'Feet must not sink below collision floor');
   assert.deepEqual(pose,sampleHeroPose(style,state,15));assert.equal(JSON.stringify(state),before);
  });
  const landingFrames=[6,3,1].map(landTicks=>sampleHeroPose(style,{...hero,landTicks},21));
  assert.ok(landingFrames[0].bob>=landingFrames[1].bob&&landingFrames[1].bob>=landingFrames[2].bob,
   'Landing recovery must ease toward neutral');
  assert.ok(landingFrames[0].arm>=landingFrames[1].arm&&landingFrames[1].arm>=landingFrames[2].arm,
   'Landing arm recoil must ease toward neutral');
  assert.notDeepEqual(landingFrames[0],landingFrames[2],'Landing timer must change the visual pose');
  const footsteps=Array.from({length:8},(_,phase)=>sampleHeroPose(style,{...hero,gait:phase*style.stepPixels},18));
  assert.ok(new Set(footsteps.map(p=>[p.footA,p.footB].join(','))).size>=3);
  assert.equal(footsteps[0].footA,0);assert.ok(footsteps[2].footA<0&&footsteps[6].footB<0);
  assert.equal(JSON.stringify(hero),snapshot);
 }
}
assert.throws(()=>generateHeroAnimation(-1,'strider'),/Invalid/);
assert.throws(()=>generateHeroAnimation(9,'constructor'),/Invalid/);
assert.throws(()=>generateHeroAnimation(2**32,'strider'),/Invalid/);
console.log('PASS: 192 seeded class recipes, deterministic visual-only seven-state poses and bounded foot cycles');

// Prototype properties are not playable classes.
for(const id of ['constructor','toString','__proto__','unknown']){
 assert.throws(()=>require('../generator.js').heroLoadout(id),/Unknown hero class/);
}

// Run AGQE evidence regressions in existing required CI.
require('./agqe_geometry.test.cjs');

require('./agqe_transfer_evidence.test.cjs');

require('./agqe_sky_route.test.cjs');

require('./agqe_multihop.test.cjs');

require('./agqe_strategies.test.cjs');

require('./agqe_aim.test.cjs');

require('./agqe_surface_routes.test.cjs');

require('./agqe_sky_clearance.test.cjs');

require('./agqe_sky_shift.test.cjs');

require('./agqe_entry_rise.test.cjs');

require('./agqe_continuous_transfer.test.cjs');

require('./agqe_continuous_witness.test.cjs');

require('./agqe_start_offset.test.cjs');

require('./agqe_state_handoff.test.cjs');

require('./playtester_diagnostics.test.cjs');

// Unsafe dash settings fall back to playable defaults.
{
 const {activateDash,stepDash}=require('../generator.js');
 const hero={dashDuration:2**53,dashRecovery:2**53,vy:0};
 assert.equal(activateDash(hero,1),true);
 assert.equal(hero.dashFrames,11);
 assert.equal(hero.dashCooldown,100);
 assert.equal(stepDash(hero),true);
 assert.equal(hero.dashFrames,10);
 assert.equal(hero.dashCooldown,99);
}

// Corrupt cooldowns must not persist across gameplay ticks.
for(const dashCooldown of [2**54,0.5,NaN,Infinity,-1]){
 const hero={dashCooldown,dashFrames:0};
 assert.equal(require('../generator.js').stepDash(hero),false);
 assert.equal(hero.dashCooldown,0);
}

// Invalid jump timers must never trigger a jump or mutate hero state.
for(const key of ['coyoteFrames','jumpBufferFrames']){
 for(const value of [-1,0.5,NaN,Infinity,'6',null,2**53]){
  const hero={onGround:true,vy:0,coyoteFrames:0,jumpBufferFrames:0,jumpHeld:false,[key]:value};
  const before={...hero};
  assert.equal(advanceJumpAssist(hero,true,12),false);
  assert.deepEqual(hero,before);
 }
}

// Invalid stride recipes must not emit nonfinite running poses.
for(const stepPixels of [0,-1,NaN,Infinity,Number.MIN_VALUE]){
 const style={...generateHeroAnimation(9,'strider'),stepPixels};
 const hero={onGround:true,vx:2,gait:Number.MAX_VALUE};
 const pose=sampleHeroPose(style,hero,15);
 assert.equal(pose.state,'run');
 for(const value of Object.values(pose))if(typeof value==='number')assert.ok(Number.isFinite(value));
}

// Reject undeclared and coerced enemy movement profiles without mutation.
{
 const moveEnemy=require('../generator.js').advanceEnemy;
 for(const profile of ['constructor','toString','__proto__','unknown',null,['precision'],{}]){
  const enemy={kind:'runner',x:10,min:0,max:100,dir:1};
  const before={...enemy};
  assert.equal(moveEnemy(enemy,1,profile),false);
  assert.deepEqual(enemy,before);
 }
}

// Malformed idle recipes must still produce finite deterministic poses.
for(const idleTicks of [0,-1,NaN,Infinity]){
 const style={...generateHeroAnimation(9,'strider'),idleTicks,idleOffset:Infinity};
 const hero={onGround:true,vx:0};
 const pose=sampleHeroPose(style,hero,15);
 assert.equal(pose.state,'idle');
 assert.ok(Number.isFinite(pose.accessory));
 assert.deepEqual(pose,sampleHeroPose(style,hero,15));
}

// Imported animation recipes cannot create unbounded foot offsets.
for(const lift of [NaN,Infinity,-1,0,Number.MAX_VALUE]){
 const style={...generateHeroAnimation(9,'strider'),stepPixels:1,lift};
 for(let gait=0;gait<8;gait++){
  const pose=sampleHeroPose(style,{onGround:true,vx:2,gait},15);
  for(const foot of [pose.footA,pose.footB])assert.ok(Number.isFinite(foot)&&foot>=-8&&foot<=0);
 }
}
