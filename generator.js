/* Original, dependency-free procedural platform game generator. */
(function(root){
'use strict';
const PROFILES={
  precision:{label:'Precision',accel:1.7,drag:.72,maxSpeed:4.5,jump:13.5,gravity:.66},
  momentum:{label:'Momentum',accel:.58,drag:.94,maxSpeed:8.2,jump:14.3,gravity:.64},
  explorer:{label:'Explorer',accel:1.1,drag:.79,maxSpeed:5.4,jump:15,gravity:.56}
};
const THEMES={
  forest:{sky:['#53419a','#80b8dd','#d6f1e6'],mountain:'#7466a6',earth:'#8d5c60',grass:'#59b57c',stone:'#b37b73',gem:'#ffd477',enemy:'#563e8e'},
  ember:{sky:['#391d4b','#a74c64','#f9ae7e'],mountain:'#6d365d',earth:'#654052',grass:'#ee9263',stone:'#a35d65',gem:'#a8fff3',enemy:'#382a65'},
  twilight:{sky:['#152e52','#476e91','#b0b6d8'],mountain:'#394e76',earth:'#445575',grass:'#7bc4c4',stone:'#697d9e',gem:'#ffd3f5',enemy:'#5b356d'}
};
function random(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
// Input grace windows keep late and early jump presses responsive at 60 FPS.
function advanceJumpAssist(hero,jump,impulse){
 if(hero.onGround)hero.coyoteFrames=6;
 else hero.coyoteFrames=Math.max(0,(hero.coyoteFrames||0)-1);
 if(jump&&!hero.jumpHeld)hero.jumpBufferFrames=7;
 else hero.jumpBufferFrames=Math.max(0,(hero.jumpBufferFrames||0)-1);
 hero.jumpHeld=jump;
 if(hero.jumpBufferFrames>0&&hero.coyoteFrames>0){
  hero.vy=-impulse;hero.onGround=false;hero.coyoteFrames=0;hero.jumpBufferFrames=0;
  return true;
 }
 return false;
}
// Distinguish a deliberate falling stomp from a side or underside collision.
// No mutation here: the browser can apply bounce, reward, or a safe respawn.
function resolveEnemyContact(hero,enemy,previousY){
 if(!hero||!enemy||enemy.defeated)return null;
 if(![hero.x,hero.y,hero.w,hero.h,hero.vy,enemy.x,enemy.y,previousY]
    .every(Number.isFinite)||hero.w<=0||hero.h<=0)return null;
 const ew=34,eh=26;
 if(!(hero.x<enemy.x+ew&&hero.x+hero.w>enemy.x&&
      hero.y<enemy.y+eh&&hero.y+hero.h>enemy.y))return null;
 // Contact must begin above the enemy; landing within six pixels of its top
 // absorbs float rounding without allowing side impacts to count as stomps.
 if(hero.vy>0&&previousY+hero.h<=enemy.y+6&&hero.y+hero.h>=enemy.y)
  return 'stomp';
 return 'hit';
}
// Patrol enemies stay inside their declared travel corridor even at the
// turning frame, so an edge patrol cannot step into an adjoining gap.
function advanceEnemyPatrol(enemy,speed){
 if(!enemy||![enemy.x,enemy.min,enemy.max,enemy.dir,speed].every(Number.isFinite)||
    enemy.max<enemy.min||speed<0)return false;
 enemy.x=Math.max(enemy.min,Math.min(enemy.max,enemy.x+Math.sign(enemy.dir)*speed));
 if(enemy.x<=enemy.min)enemy.dir=1;
 else if(enemy.x>=enemy.max)enemy.dir=-1;
 return true;
}
// Move platforms before player integration; only an existing rider is carried.
function advanceMovingPlatforms(stage,hero,frame){
 const rider=hero.onGround?hero.support:null;
 for(const m of stage.movingPlatforms){
  const next=m.originX+Math.sin(frame*m.speed+m.phase)*m.range;
  const dx=next-m.x;
  if(rider===m&&Math.abs(hero.y+hero.h-m.y)<.01&&hero.x+hero.w>m.x&&hero.x<m.x+m.w)
   hero.x=Math.max(0,Math.min(stage.length-hero.w,hero.x+dx));
  m.x=next;
 }
}
// One-way surfaces: choose the first crossed top, not array order.
function landOnPlatforms(hero,previousY,platforms){
 hero.onGround=false;hero.support=null;
 if(hero.vy<0)return null;
 let best=null;
 for(const p of platforms){
  if(hero.x+hero.w>p.x&&hero.x<p.x+p.w&&previousY+hero.h<=p.y+0.01&&hero.y+hero.h>=p.y&&(!best||p.y<best.y))best=p;
 }
 if(best){hero.y=best.y-hero.h;hero.vy=0;hero.onGround=true;hero.support=best;}
 return best;
}
function generate(seed,profile='precision',theme='forest'){
 if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('Seed must be uint32');
 if(!PROFILES[profile]||!THEMES[theme])throw Error('Unknown profile or theme');
 const rand=random(seed),ground=470,platforms=[{x:0,y:ground,w:540,h:100}],shards=[],enemies=[],springs=[],movingPlatforms=[];
 let end=540,lastY=ground;
 for(let i=0;i<15;i++){
   // Conservative jumps remain reachable even with the slowest movement profile.
   const gap=32+Math.floor(rand()*33),width=245+Math.floor(rand()*145);
   const y=Math.max(365,Math.min(480,lastY+Math.floor(rand()*3-1)*25));
   const x=end+gap,p={x,y,w:width,h:100};platforms.push(p);end=x+width;lastY=y;
   for(let j=0;j<3;j++)shards.push({x:x+55+j*55,y:y-70-(j%2)*20,got:false});
   if(i%3!==0)enemies.push({x:x+Math.min(135,width-40),y:y-26,min:x+50,max:x+width-40,dir:1});
   if(i%4===3)springs.push({x:x+width-68,y:y-14,w:28,h:14});
   if(i%5===2)movingPlatforms.push({x:x+width/2-32,y:y-95,w:64,h:14,originX:x+width/2-32,range:42,phase:rand()*Math.PI*2,speed:.018});
 }
 for(const m of movingPlatforms)m.x=m.originX+Math.sin(m.phase)*m.range;
 // Each flag belongs to a safe ground platform; respawn before patrol bounds.
 const checkpoints=[];
 for(let i=0;i<platforms.length;i+=4){
  const p=platforms[i];
  checkpoints.push({platformIndex:i,x:i===0?80:p.x+8,flagX:i===0?80:p.x+70,y:p.y});
 }
 return {seed,profile,theme,platforms,shards,enemies,springs,movingPlatforms,checkpoints,finish:end-85,length:end};
}
// A checkpoint is earned only when the player lands on its platform and
// crosses the flag. Airborne shortcuts do not unlock progress.
function activateCheckpoint(stage,hero,active=0){
 if(!stage||!Array.isArray(stage.checkpoints)||!Array.isArray(stage.platforms)||
    !hero||!hero.onGround||!Number.isInteger(active)||active<0)return active;
 let next=active;
 for(let i=active+1;i<stage.checkpoints.length;i++){
  const cp=stage.checkpoints[i],p=stage.platforms[cp.platformIndex];
  if(p&&hero.support===p&&hero.x+hero.w>=cp.flagX)next=i;
 }
 return next;
}
// Reset movement and input grace; held jump must not auto-fire after respawn.
function respawnAtCheckpoint(stage,hero,index,jumpHeld=false){
 if(!stage||!Array.isArray(stage.checkpoints)||!Array.isArray(stage.platforms)||
    !hero||!Number.isInteger(index)||index<0||index>=stage.checkpoints.length||
    !Number.isFinite(hero.h)||hero.h<=0)return false;
 const cp=stage.checkpoints[index],p=stage.platforms[cp.platformIndex];
 if(!p||![cp.x,cp.y].every(Number.isFinite))return false;
 hero.x=cp.x;hero.y=cp.y-hero.h;hero.vx=0;hero.vy=0;
 hero.onGround=true;hero.support=p;hero.coyoteFrames=0;hero.jumpBufferFrames=0;
 hero.jumpHeld=Boolean(jumpHeld);
 return true;
}
// Deterministic jump simulation for adjacent ground platforms. This uses the
// same per-frame acceleration, gravity, jump assist and one-way landing rules
// as the browser loop; it is a reachability gate, not a geometric guess.
function simulateJumpReachability(stage,profile,options={}){
 const physics=PROFILES[profile],width=options.playerWidth??28,height=options.playerHeight??42;
 const maxFrames=options.maxFrames??90;
 if(!stage||!physics||!Array.isArray(stage.platforms)||stage.platforms.length<2||
    ![width,height,maxFrames].every(Number.isFinite)||width<=0||height<=0||
    !Number.isInteger(maxFrames)||maxFrames<1)
  return {ok:false,checked:0,failures:[{segment:-1,reason:'Invalid simulation input'}]};
 const failures=[];let checked=0;
 for(let i=0;i<stage.platforms.length-1;i++){
  const from=stage.platforms[i],target=stage.platforms[i+1];
  const hero={x:from.x+from.w-width-4,y:from.y-height,w:width,h:height,
   vx:0,vy:0,onGround:true,jumpHeld:false,coyoteFrames:0,jumpBufferFrames:0,support:from};
  let landed=false;
  for(let frame=0;frame<maxFrames;frame++){
   const jump=frame===0;
   // Aim for the centre of the next landing surface and brake instead of
   // holding right indefinitely (especially important for momentum physics).
   const targetCentre=target.x+target.w/2-width/2;
   const desiredVelocity=Math.max(-physics.maxSpeed,Math.min(physics.maxSpeed,
    (targetCentre-hero.x)*.12));
   const axis=hero.vx<desiredVelocity-.15?1:hero.vx>desiredVelocity+.15?-1:0;
   hero.vx=axis?Math.max(-physics.maxSpeed,Math.min(physics.maxSpeed,hero.vx+axis*physics.accel)):hero.vx*physics.drag;
   if(Math.abs(hero.vx)<.08)hero.vx=0;
   advanceJumpAssist(hero,jump,physics.jump);
   const previousY=hero.y;
   hero.x=Math.max(0,Math.min(stage.length-width,hero.x+hero.vx));
   hero.vy=Math.min(16,hero.vy+physics.gravity);
   hero.y+=hero.vy;
   landOnPlatforms(hero,previousY,stage.platforms);
   if(hero.onGround){
    landed=hero.support===target;
    break;
   }
   if(hero.y>Math.max(...stage.platforms.map(p=>p.y))+height+100)break;
  }
  checked++;
  if(!landed)failures.push({segment:i,from:i,to:i+1,gap:target.x-(from.x+from.w),
   rise:from.y-target.y,reason:'No simulated landing on next ground platform'});
 }
 return {ok:failures.length===0,checked,failures};
}
function validateStage(stage){
 const issues=[];
 if(!stage||!Array.isArray(stage.platforms)||stage.platforms.length<2)return {ok:false,issues:['Missing platforms']};
 const p=stage.platforms;
 if(p[0].x!==0||p[0].w<200)issues.push('Invalid starting platform');
 for(let i=1;i<p.length;i++){
   const gap=p[i].x-(p[i-1].x+p[i-1].w);
   if(gap<0||gap>64)issues.push('Unsafe gap at '+i);
   if(Math.abs(p[i].y-p[i-1].y)>25)issues.push('Unsafe elevation at '+i);
   if(p[i].w<245)issues.push('Platform too narrow at '+i);
 }
 if(stage.finish<p[p.length-1].x||stage.finish>p[p.length-1].x+p[p.length-1].w)issues.push('Finish outside final platform');
 if(!Array.isArray(stage.checkpoints)||stage.checkpoints.length<2||
    stage.checkpoints[0].platformIndex!==0)issues.push('Missing starting checkpoint');
 else {
  let previous=-1;
  for(const cp of stage.checkpoints){
   const landing=p[cp.platformIndex];
   if(!Number.isInteger(cp.platformIndex)||cp.platformIndex<=previous||
      cp.platformIndex%4!==0||!landing||
      ![cp.x,cp.flagX,cp.y].every(Number.isFinite)||
      cp.y!==landing.y||cp.x<landing.x||cp.x+28>=landing.x+landing.w||
      cp.flagX<landing.x||cp.flagX>landing.x+landing.w)
     issues.push('Unsafe checkpoint');
   previous=cp.platformIndex;
  }
 }
 for(const m of stage.movingPlatforms||[]){
  if(![m.x,m.y,m.w,m.h,m.originX,m.range,m.phase,m.speed].every(Number.isFinite)||
     m.range<0||m.range>60||m.w<28||m.h<=0||m.speed<=0||
     m.originX-m.range<0||m.originX+m.range+m.w>stage.length)
   issues.push('Invalid moving platform');
 }
 return {ok:issues.length===0,issues};
}
// Fixed 60 Hz simulation, independent of display refresh. Discard long pauses.
function createFixedClock(step){
 const interval=1000/60;let previous=null,accumulator=0;
 return {reset(){previous=null;accumulator=0;},tick(now){
  if(!Number.isFinite(now))return 0;
  if(previous===null||now<previous){previous=now;accumulator=0;return 0;}
  accumulator+=Math.min(100,now-previous);previous=now;
  let count=0;
  while(accumulator+1e-7>=interval&&count<6){accumulator-=interval;step();count++;}
  return count;
 }};
}
function portalBounds(stage){
 const p=stage.platforms[stage.platforms.length-1];
 return {x:stage.finish,y:p.y-90,w:12,h:90};
}
function touchesPortal(stage,hero){
 const p=portalBounds(stage);
 return hero.x<p.x+p.w&&hero.x+hero.w>p.x&&hero.y<p.y+p.h&&hero.y+hero.h>p.y;
}
const api={createFixedClock,portalBounds,touchesPortal,PROFILES,THEMES,generate,simulateJumpReachability,validateStage,advanceJumpAssist,resolveEnemyContact,advanceEnemyPatrol,advanceMovingPlatforms,landOnPlatforms,activateCheckpoint,respawnAtCheckpoint};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.PlatformFactory=api;
})(typeof globalThis!=='undefined'?globalThis:this);
