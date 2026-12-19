/* Local QA playtester. Not loaded by the normal browser game. */
(function(root){
'use strict';
const INPUTS=['ArrowLeft','ArrowRight','Space','ShiftLeft'];
const POLICY_VERSION='route-sentinel-v3';
function observation(hero,world,frame,won,checkpointIndex,deaths,physics){
 const p=shape=>({x:shape.x,y:shape.y,w:shape.w,h:shape.h});
 return {frame,won:won===true,checkpointIndex,deaths,finish:world.finish,length:world.length,
  physics:{maxSpeed:physics.maxSpeed,accel:physics.accel,drag:physics.drag,jump:physics.jump,gravity:physics.gravity},
  hero:{...p(hero),vx:hero.vx,vy:hero.vy,onGround:hero.onGround===true,jumpHeld:hero.jumpHeld===true,
   dashCooldown:hero.dashCooldown,dashFrames:hero.dashFrames,supportIndex:world.platforms.indexOf(hero.support),
   heroClass:hero.heroClass,maxAirJumps:hero.maxAirJumps,airJumps:hero.airJumps,coyoteFrames:hero.coyoteFrames,
   support:hero.support?p(hero.support):null},
  platforms:world.platforms.map(p),hazards:world.hazards.map(p),
  enemies:world.enemies.filter(e=>!e.defeated).map(e=>({...p(e),w:e.w??34,h:e.h??26})),
  boss:{...p(world.boss),health:world.boss.health,defeated:world.boss.defeated===true,
   hitCooldown:world.boss.hitCooldown,y:world.boss.y},
 };
}
function valid(s){
 return s&&s.hero&&Array.isArray(s.platforms)&&s.platforms.length>0&&s.physics&&s.boss&&
  [s.frame,s.checkpointIndex,s.deaths,s.finish,s.length,s.hero.x,s.hero.y,s.hero.vx,s.hero.vy,
   s.hero.w,s.hero.h,s.physics.maxSpeed,s.physics.accel,s.physics.drag,s.physics.jump,s.physics.gravity,
   s.boss.x,s.boss.y,s.boss.health].every(Number.isFinite)&&
  Number.isSafeInteger(s.frame)&&Number.isSafeInteger(s.deaths)&&
  s.frame>=0&&s.deaths>=0&&s.length>0&&s.hero.w>0&&s.hero.h>0&&
  s.physics.maxSpeed>0&&s.physics.accel>0&&s.physics.gravity>0;
}
// A late second jump is useful only when the intended platform is still
// close enough and its top can be reached by the real air-jump impulse.
function canRescueLanding(h,target,physics,center,aim){
 if(!target||h.onGround||h.jumpHeld||h.vy<=0||
    !Number.isInteger(h.maxAirJumps)||!Number.isInteger(h.airJumps)||
    h.airJumps<0||h.airJumps>=h.maxAirJumps||h.coyoteFrames!==0||
    physics.jump<=0)return false;
 const deficit=h.y+h.h-target.y;
 const impulse=physics.jump*.84;
 const rise=impulse*impulse/(2*physics.gravity);
 return deficit>2&&deficit<rise-4&&Math.abs(aim-center)<=physics.maxSpeed*8;
}
function createPolicy(){
 // Aim at the next ground surface, but let actual keyboard input and engine physics
 // handle acceleration, collision, moving surfaces, enemies and projectile contacts.
 let flightTarget=null, highWater=-Infinity, lastAdvance=0;
 const steer=(delta,vx,speed,accel)=>{
  const desired=Math.max(-speed,Math.min(speed,delta*.13));
  return vx<desired-Math.max(.15,accel*.25)?1:vx>desired+Math.max(.15,accel*.25)?-1:0;
 };
 return function decide(s){
  if(!valid(s))throw Error('Invalid simulation observation');
  if(s.won)return [];
  const h=s.hero,b=s.boss,center=h.x+h.w/2;
  if(center>highWater+8){highWater=center;lastAdvance=s.frame;}
  const recovering=s.frame-lastAdvance>=120;
  let axis=1,wantJump=false,wantDash=false;
  const last=s.platforms[s.platforms.length-1];
  const inArena=center>=last.x+30;
  if(inArena&&!b.defeated){
   const delta=b.x+b.w/2-center;
   const near=Math.abs(delta);
   if(h.onGround){
    flightTarget=null;
    if(b.hitCooldown>0&&near<85){
     // Move aside while a prior stomp is in cooldown.
     axis=delta>=0?-1:1;
    }else{
     axis=steer(delta,h.vx,s.physics.maxSpeed,s.physics.accel);
     wantJump=near<102;
    }
   }else{
    // Track the moving boss in the air; avoid running into its side on landing.
    axis=steer(delta,h.vx,s.physics.maxSpeed,s.physics.accel);
    if(b.hitCooldown>0&&h.vy>0&&near<45)axis=delta>=0?-1:1;
   }
  }else if(inArena&&b.defeated){
   flightTarget=null;
   axis=steer(s.finish+5-center,h.vx,s.physics.maxSpeed,s.physics.accel);
  }else if(h.onGround){
   flightTarget=null;
   const source=h.support;
   const obstacle=[...s.hazards,...s.enemies].filter(o=>o.x+o.w>center&&
     o.x>=center-8&&o.y<h.y+h.h+15&&o.y+o.h>h.y-40)
     .sort((a,b)=>a.x-b.x)[0];
   const edge=source?source.x+source.w-center:Infinity;
   const obstacleDistance=obstacle?obstacle.x-(h.x+h.w):Infinity;
   const edgeJump=Math.max(32,s.physics.maxSpeed*6);
   wantJump=edge<=edgeJump||obstacleDistance<Math.max(52,s.physics.maxSpeed*9);
   if(wantJump){
    const next=s.platforms.find(p=>p.x>center&&p.x>=((source?.x??center)+(source?.w??0))-1);
    // A spike near the edge may require an earlier running jump. Allow dash
    // only when the next platform is too far for this natural jump.
    if(next&&source&&edge<155){
     flightTarget=next.x+Math.min(65,next.w*.35);
     const naturalReach=s.physics.maxSpeed*(2*s.physics.jump/s.physics.gravity-4);
     wantDash=h.dashCooldown===0&&flightTarget-center>naturalReach;
    }
   }
  }else if(flightTarget!==null&&!recovering){
   axis=steer(flightTarget-center,h.vx,s.physics.maxSpeed,s.physics.accel);
   const target=s.platforms.find(p=>flightTarget>=p.x&&flightTarget<p.x+p.w);
   // Only spend a real remaining air jump when the intended landing would
   // otherwise be missed. Never mutate the simulation or reset fall state.
   wantJump=canRescueLanding(h,target,s.physics,center,flightTarget);
  }
  if(recovering&&!inArena){
   // Abandon a stale airborne target and seek the next surface using real inputs.
   flightTarget=null;axis=1;
   if(h.onGround)wantJump=true;
  }
  const input=[];
  if(axis<0)input.push('ArrowLeft');
  if(axis>0)input.push('ArrowRight');
  if(wantJump&&!h.jumpHeld)input.push('Space');
  if(wantDash&&axis!==0&&h.dashFrames===0)input.push('ShiftLeft');
  return input;
 };
}
function runAttempt(adapter,options={}){
 const maxFrames=options.maxFrames??5000,stuckFrames=options.stuckFrames??600,
  maxDeaths=options.maxDeaths??8;
 if(!Number.isInteger(maxFrames)||maxFrames<1||maxFrames>12000||
    !Number.isInteger(stuckFrames)||stuckFrames<1||stuckFrames>maxFrames||
    !Number.isInteger(maxDeaths)||maxDeaths<1||maxDeaths>30)throw Error('Invalid playtester budget');
 if(!adapter||!['observe','applyInputs','step','finishIncomplete'].every(key=>typeof adapter[key]==='function'))
  throw Error('Missing input-only playtester adapter');
 const decide=createPolicy();
 let steps=0,status='FRAME_LIMIT',lastProgress=0,furthestX=0,progressX=0,bestCheckpoint=0,bestBossHealth=Infinity,s,lastValid,started=false;
 try{
  s=adapter.observe();
  if(!valid(s)||s.won||s.frame!==0){status='INVALID_START';return {policy:POLICY_VERSION,status,steps,completed:false};}
  started=true;lastValid=s;bestBossHealth=s.boss.health;furthestX=progressX=s.hero.x;bestCheckpoint=s.checkpointIndex;
  while(steps<maxFrames){
   const before=s.frame;
   adapter.applyInputs(decide(s));
   adapter.step();steps++;
   s=adapter.observe();
   if(!valid(s)||s.frame!==before+1){status='INVALID_STEP';break;}
   lastValid=s;
   const improved=s.hero.x>progressX+8||s.checkpointIndex>bestCheckpoint||s.boss.health<bestBossHealth;
   if(improved)lastProgress=steps;
   // Maintain the high-water mark with an 8px threshold, rather than resetting
   // a stuck timer on tiny back-and-forth motion.
   if(s.hero.x>progressX+8)progressX=s.hero.x;
   furthestX=Math.max(furthestX,s.hero.x);
   bestCheckpoint=Math.max(bestCheckpoint,s.checkpointIndex);
   bestBossHealth=Math.min(bestBossHealth,s.boss.health);
   if(s.won){status='COMPLETED';break;}
   if(s.deaths>=maxDeaths){status='DEATH_LIMIT';break;}
   if(steps-lastProgress>=stuckFrames){status='STUCK';break;}
  }
  return {policy:POLICY_VERSION,status,steps,completed:status==='COMPLETED',
    furthestX:Math.round(furthestX),checkpoint:bestCheckpoint,
    bossHealth:Number.isFinite(bestBossHealth)?bestBossHealth:null,deaths:lastValid?.deaths??null,
    diagnostics:lastValid?{lastProgressFrame:lastProgress,framesWithoutProgress:steps-lastProgress,
      hero:{x:lastValid.hero.x,y:lastValid.hero.y,vx:lastValid.hero.vx,vy:lastValid.hero.vy,onGround:lastValid.hero.onGround,supportIndex:lastValid.hero.supportIndex},
      boss:{x:lastValid.boss.x,y:lastValid.boss.y,health:lastValid.boss.health},checkpoint:lastValid.checkpointIndex}:null};
 }finally{
  adapter.applyInputs([]);
  if(started&&status!=='COMPLETED')adapter.finishIncomplete();
 }
}
// A campaign is three consecutive real stage attempts, never three unrelated
// fresh URLs. The adapter may advance only via the game's normal Next input.
function runCampaign(adapter,expectedStages,options={}){
 const fields=['stage','seed','theme','heroClass','rootSeed','rootTheme','count'];
 const validIdentity=(id,index)=>id&&id.stage===index&&id.count===3&&
  Number.isInteger(id.seed)&&id.seed>=0&&id.seed<=4294967295&&
  Number.isInteger(id.rootSeed)&&id.rootSeed>=0&&id.rootSeed<=4294967295&&
  ['forest','ember','twilight'].includes(id.theme)&&['forest','ember','twilight'].includes(id.rootTheme)&&
  ['strider','skybound','bulwark'].includes(id.heroClass);
 const same=(actual,expected)=>actual&&fields.every(key=>actual[key]===expected[key]);
 if(!adapter||!['stageIdentity','advanceStage','campaignComplete'].every(key=>typeof adapter[key]==='function')||
    !Array.isArray(expectedStages)||expectedStages.length!==3||
    !expectedStages.every((id,index)=>validIdentity(id,index)&&id.rootSeed===expectedStages[0].rootSeed&&
     id.rootTheme===expectedStages[0].rootTheme&&id.heroClass===expectedStages[0].heroClass))
  throw Error('Invalid campaign adapter or identity');
 const stages=[];
 for(let index=0;index<3;index++){
  const expected=expectedStages[index];
  if(!same(adapter.stageIdentity(),expected))throw Error('Incorrect campaign stage at entry '+index);
  const result=runAttempt(adapter,options);
  if(!same(adapter.stageIdentity(),expected))throw Error('Incorrect campaign stage at exit '+index);
  if(!['COMPLETED','STUCK','FRAME_LIMIT','DEATH_LIMIT'].includes(result.status))
   throw Error('Invalid campaign stage outcome '+result.status);
  stages.push({identity:Object.fromEntries(fields.map(key=>[key,expected[key]])),result});
  if(!result.completed)return {status:'INCOMPLETE',completed:false,stages};
  if(index<2)adapter.advanceStage();
 }
 if(adapter.campaignComplete()!==true)throw Error('Missing final campaign completion state');
 return {status:'COMPLETED',completed:true,stages};
}
const api={INPUTS:Object.freeze(INPUTS),POLICY_VERSION,observation,createPolicy,runAttempt,runCampaign};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.PlatformPlaytester=Object.freeze(api);
})(typeof globalThis!=='undefined'?globalThis:this);
