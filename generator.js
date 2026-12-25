/* Original, dependency-free procedural platform game generator. */
(function(root){
'use strict';
const PROFILES={
  precision:{label:'Precision',accel:1.7,drag:.72,maxSpeed:4.5,jump:13.5,gravity:.66},
  momentum:{label:'Momentum',accel:.58,drag:.94,maxSpeed:8.2,jump:14.3,gravity:.64},
  explorer:{label:'Explorer',accel:1.1,drag:.79,maxSpeed:5.4,jump:15,gravity:.56}
};
// Playable archetypes are orthogonal to the movement profiles. Keep their
// capabilities data-driven so generated games can reuse them later.
const HEROES={
 strider:{label:'Strider',health:3,airJumps:0,dashFrames:13,dashCooldown:70,color:'#efaa5d',trim:'#f0609b'},
 skybound:{label:'Skybound',health:3,airJumps:1,dashFrames:11,dashCooldown:100,color:'#95dbff',trim:'#7f83ff'},
 bulwark:{label:'Bulwark',health:5,airJumps:0,dashFrames:9,dashCooldown:120,color:'#d4cead',trim:'#ffb56a'}
};
// Original seeded sprite-motion recipes; the terrain RNG is never consumed.
const HERO_MOTION={
 strider:{salt:0x42ae39d1,step:4,lift:5,accessory:5,idle:36,accents:['#f6c57f','#ffd5a1','#f4e1b5']},
 skybound:{salt:0x1d7f0b29,step:5,lift:4,accessory:7,idle:44,accents:['#d7faff','#b5f0e9','#e5e0ff']},
 bulwark:{salt:0x7cb1e253,step:6,lift:3,accessory:3,idle:52,accents:['#e8e1c4','#f4c38b','#e6d5aa']}
};
function generateHeroAnimation(seed,heroId){
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||!Object.hasOwn(HERO_MOTION,heroId))throw Error('Invalid hero animation seed or class');
 const recipe=HERO_MOTION[heroId],rng=random((seed^recipe.salt)>>>0);
 return Object.freeze({heroId,stepPixels:recipe.step+Math.floor(rng()*3)-1,
  lift:recipe.lift,accessory:recipe.accessory+Math.floor(rng()*3),
  idleTicks:recipe.idle+Math.floor(rng()*9),idleOffset:Math.floor(rng()*60),
  accent:recipe.accents[Math.floor(rng()*recipe.accents.length)]});
}
// Pure pose sampling; fixed simulation frames and actual travel determine the
// animation. None of these offsets change the collision rectangle or physics.
function sampleHeroPose(style,hero,frame){
 if(!style||!Object.hasOwn(HERO_MOTION,style.heroId)||!hero)throw Error('Invalid hero animation style');
 const t=Number.isFinite(frame)?Math.max(0,Math.floor(frame)):0;
 const vx=Number.isFinite(hero.vx)?hero.vx:0,vy=Number.isFinite(hero.vy)?hero.vy:0;
 const dash=hero.dashFrames>0,ground=hero.onGround===true;
 const facing=(dash?hero.dashDir:hero.facing)===-1?-1:1;
 const state=dash?'dash':hero.invuln>75?'hurt':!ground?(vy<0?'rise':'fall'):
  hero.landTicks>0?'land':Math.abs(vx)>.08?'run':'idle';
 const stepPixels=Number.isFinite(style.stepPixels)&&style.stepPixels>0?style.stepPixels:1;
 const gait=Number.isFinite(hero.gait)?Math.max(0,hero.gait):0;
 const phase=gait/stepPixels;
 const stride=Number.isFinite(phase)?Math.floor(phase)%8:0;
 const gaitWave=[0,1,2,1,0,-1,-2,-1];
 const fraction=Number.isFinite(phase)?phase-Math.floor(phase):0;
 const wave=gaitWave[stride]+(gaitWave[(stride+1)%8]-gaitWave[stride])*fraction;
 const idleTicks=Number.isFinite(style.idleTicks)&&style.idleTicks>0?Math.min(style.idleTicks,3600):36;
 const idleOffset=Number.isFinite(style.idleOffset)?Math.max(0,style.idleOffset)%3600:0;
 const idle=Math.floor((t% (Math.max(1,Math.floor(idleTicks/4))*4)+idleOffset)/Math.max(1,Math.floor(idleTicks/4)))%4;
 const pose={state,facing,bob:0,lean:0,arm:0,footA:0,footB:0,
  spread:0,accessory:0,blink:((t%Math.max(60,idleTicks*3)+idleOffset)%Math.max(60,idleTicks*3))<3};
 if(state==='idle'){pose.bob=idle===1?1:0;pose.accessory=idle%2;}
 if(state==='run'){
  pose.bob=Math.abs(wave)>=1.5?-1:0;pose.lean=1;pose.arm=Math.round(wave)||0;pose.spread=pose.arm;
  const lift=Number.isFinite(style.lift)&&style.lift>0?Math.min(style.lift,8):HERO_MOTION[style.heroId].lift;
  pose.footA=-Math.max(0,wave)*lift/2;pose.footB=-Math.max(0,-wave)*lift/2;
  pose.footA=Math.round(pose.footA)||0;pose.footB=Math.round(pose.footB)||0;
  pose.accessory=Math.round(Math.abs(wave))+1;
 }
 if(state==='rise'){pose.bob=-1;pose.lean=1;pose.arm=-2;pose.footA=-5;pose.footB=-3;pose.accessory=3;}
 if(state==='fall'){pose.arm=-3;pose.footA=-1;pose.footB=-3;pose.accessory=3;}
 if(state==='land'){
  // A short, deterministic recovery pose eases from impact to neutral.
  // It is derived only from the existing landing timer; physics stays untouched.
  const recovery=Math.min(1,Math.max(0,hero.landTicks)/6);
  pose.bob=Math.ceil(recovery*2);
  pose.arm=Math.ceil(recovery*2);
  pose.spread=recovery>=.5?1:0;
  pose.accessory=recovery>=.75?2:1;
 }
 if(state==='dash'){pose.bob=1;pose.lean=3;pose.arm=3;pose.footA=-4;pose.footB=-1;pose.spread=2;pose.accessory=4;pose.blink=false;}
 if(state==='hurt'){pose.lean=-2;pose.arm=-3;pose.footA=-3;pose.footB=-3;pose.accessory=2;pose.blink=true;}
 return pose;
}
function heroLoadout(heroId){
 if(!Object.hasOwn(HEROES,heroId))throw Error('Unknown hero class');
 const cfg=HEROES[heroId];
 return {heroClass:heroId,health:cfg.health,maxHealth:cfg.health,
  maxAirJumps:cfg.airJumps,airJumps:0,dashDuration:cfg.dashFrames,
  dashRecovery:cfg.dashCooldown};
}
// Called on a rising jump press AFTER the coyote/buffer jump helper.
// Allows one optional midair jump only to Skybound and never auto-repeats.
function airborneJump(hero,jumpPressed,impulse,groundJumped=false){
 if(!hero||!jumpPressed||groundJumped||hero.onGround||
    !Number.isFinite(impulse)||impulse<=0||
    !Number.isInteger(hero.maxAirJumps)||hero.maxAirJumps<0||
    !Number.isInteger(hero.airJumps)||hero.airJumps<0||
    (hero.coyoteFrames!==undefined&&
     (!Number.isFinite(hero.coyoteFrames)||hero.coyoteFrames<0))||
    hero.airJumps>=hero.maxAirJumps||hero.coyoteFrames>0)return false;
 hero.airJumps++;
 hero.vy=-impulse*.84;hero.jumpBufferFrames=0;
 return true;
}
const THEMES={
  forest:{sky:['#53419a','#80b8dd','#d6f1e6'],mountain:'#7466a6',earth:'#8d5c60',grass:'#59b57c',stone:'#b37b73',gem:'#ffd477',enemy:'#563e8e'},
  ember:{sky:['#391d4b','#a74c64','#f9ae7e'],mountain:'#6d365d',earth:'#654052',grass:'#ee9263',stone:'#a35d65',gem:'#a8fff3',enemy:'#382a65'},
  twilight:{sky:['#152e52','#476e91','#b0b6d8'],mountain:'#394e76',earth:'#445575',grass:'#7bc4c4',stone:'#697d9e',gem:'#ffd3f5',enemy:'#5b356d'}
};
// Campaign stages retain one reproducible base seed while visiting all three
// world themes. Stage 1 intentionally preserves the original user's seed.
function campaignStageSeed(baseSeed,index){
 if(!Number.isInteger(baseSeed)||baseSeed<0||baseSeed>4294967295||
    !Number.isInteger(index)||index<0||index>=3)throw Error('Invalid campaign stage');
 if(index===0)return baseSeed;
 return (Math.imul(baseSeed^(index===1?0x9e3779b9:0x7f4a7c15),1664525)+1013904223)>>>0;
}
function campaignStageTheme(firstTheme,index){
 const keys=Object.keys(THEMES),start=keys.indexOf(firstTheme);
 if(start<0||!Number.isInteger(index)||index<0||index>=3)
  throw Error('Invalid campaign theme');
 return keys[(start+index)%keys.length];
}
function random(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
// Input grace windows keep late and early jump presses responsive at 60 FPS.
function advanceJumpAssist(hero,jump,impulse){
 if(!hero||!Number.isFinite(impulse)||impulse<=0)return false;
 for(const key of ['coyoteFrames','jumpBufferFrames']){
  const value=hero[key];
  if(value!==undefined&&(!Number.isSafeInteger(value)||value<0))return false;
 }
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
 const ew=enemy.w===undefined?34:enemy.w,eh=enemy.h===undefined?26:enemy.h;
 if(!Number.isFinite(ew)||!Number.isFinite(eh)||ew<=0||eh<=0)return null;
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
 // Preserve established endpoint clamping; recover a stationary direction.
 if(enemy.dir===0)enemy.dir=1;
 enemy.x=Math.max(enemy.min,Math.min(enemy.max,enemy.x+Math.sign(enemy.dir)*speed));
 if(enemy.x<=enemy.min)enemy.dir=1;
 else if(enemy.x>=enemy.max)enemy.dir=-1;
 return true;
}
// Distinct movement patterns remain deterministic even after retrying a seed.
// Runner patrols the floor, hopper jumps periodically, glider patrols in midair.
function advanceEnemy(enemy,frame,profile='precision'){
 if(!enemy||!Number.isFinite(frame)||frame<0||typeof profile!=='string'||!Object.hasOwn(PROFILES,profile))return false;
 const kind=enemy.kind||'runner';
 if(!['runner','hopper','glider'].includes(kind))return false;
 if(kind!=='runner'&&![enemy.originY,enemy.phase].every(Number.isFinite))return false;
 const speed=kind==='glider'?1.8:kind==='hopper'?1.1:profile==='momentum'?1.9:1.3;
 if(!advanceEnemyPatrol(enemy,speed))return false;
 if(kind==='hopper')enemy.y=enemy.originY-Math.abs(Math.sin(frame*.052+enemy.phase))*34;
 if(kind==='glider')enemy.y=enemy.originY+Math.sin(frame*.039+enemy.phase)*22;
 return true;
}
function isVentActive(device,frame){
 return Boolean(device&&device.kind==='vent'&&Number.isFinite(device.phase)&&Number.isFinite(frame)&&
  ((Math.floor(frame)+device.phase)%150+150)%150<68);
}
// An optional burst of horizontal speed with a cooldown, useful for dodging
// guardians and reaching optional high ledges. Do not silently auto-repeat.
function activateDash(hero,direction){
 if(!hero||!Number.isFinite(direction)||direction===0)return false;
 if(!Number.isSafeInteger(hero.dashCooldown)||hero.dashCooldown<0)hero.dashCooldown=0;
 if(!Number.isSafeInteger(hero.dashFrames)||hero.dashFrames<0)hero.dashFrames=0;
 if(hero.dashCooldown>0||hero.dashFrames>0)return false;
 hero.dashDir=Math.sign(direction);
 hero.dashFrames=Number.isSafeInteger(hero.dashDuration)&&hero.dashDuration>0?hero.dashDuration:11;
 hero.dashCooldown=Number.isSafeInteger(hero.dashRecovery)&&hero.dashRecovery>0?hero.dashRecovery:100;
 return true;
}
function stepDash(hero){
 if(!hero)return false;
 hero.dashCooldown=Math.max(0,Number.isSafeInteger(hero.dashCooldown)?hero.dashCooldown-1:0);
 if(!Number.isSafeInteger(hero.dashFrames)||hero.dashFrames<0){hero.dashFrames=0;return false;}
 if(hero.dashFrames>0&&(![1,-1].includes(hero.dashDir)||(hero.vy!==undefined&&!Number.isFinite(hero.vy)))){hero.dashFrames=0;return false;}
 if((hero.dashFrames||0)<=0)return false;
 hero.dashFrames--;
 hero.vx=hero.dashDir*11.5;
 hero.vy=Math.min(hero.vy??0,1.3);
 return true;
}
// Bonus healing items are consumed only if the player needs health.
function collectHearts(stage,hero){
 if(!stage||!Array.isArray(stage.hearts)||!hero||!Number.isFinite(hero.health)||
    hero.health>=(hero.maxHealth||3))return 0;
 let healed=0;
 for(const heart of stage.hearts){
  if(heart.got)continue;
  if(touchesHazard(hero,{x:heart.x-12,y:heart.y-14,w:24,h:28})&&hero.health<(hero.maxHealth||3)){
   heart.got=true;hero.health=Math.min(hero.maxHealth||3,hero.health+1);healed++;
  }
 }
 return healed;
}
// Optional, seeded secret caches give each route a side objective. They open
// only after a genuine dash intersects them, not from approaching or hovering.
function breakCaches(stage,hero){
 if(!stage||!Array.isArray(stage.caches)||!hero||!Number.isInteger(hero.dashFrames)||hero.dashFrames<=0)return 0;
 let n=0;
 for(const cache of stage.caches){
  if(cache.opened)continue;
  if(touchesHazard(hero,cache)){cache.opened=true;n++;}
 }
 return n;
}
// Optional seeded contracts reward different play styles without sealing exits.
const CONTRACTS=[
 {kind:'shards',label:'Collect 12 shards',target:12,reward:12},
 {kind:'relics',label:'Find 2 sky relics',target:2,reward:12},
 {kind:'caches',label:'Break 2 secret caches',target:2,reward:12},
 {kind:'stomps',label:'Stomp 3 roaming enemies',target:3,reward:12}
];
function makeContract(seed,theme){
 if(!Number.isInteger(seed)||seed<0||seed>4294967295||!THEMES[theme])
  throw Error('Invalid contract seed or theme');
 const index=((seed ^ (Object.keys(THEMES).indexOf(theme)*0x9e3779b9))>>>0)%CONTRACTS.length;
 return {...CONTRACTS[index],completed:false};
}
function contractProgress(stage,stats={}){
 const c=stage&&stage.contract;
 if(!c||!CONTRACTS.some(d=>d.kind===c.kind))return null;
 const n=({shards:stage.shards?.filter(s=>s.got).length||0,
  relics:stage.relics?.filter(s=>s.got).length||0,
  caches:stage.caches?.filter(s=>s.opened).length||0,
  stomps:stats.stomps||0})[c.kind];
 return {value:Math.max(0,Math.min(c.target,n)),target:c.target,
  completed:!!c.completed};
}
function completeContract(stage,stats={}){
 const p=contractProgress(stage,stats);
 if(!p||p.completed||p.value<p.target)return 0;
 stage.contract.completed=true;
 return stage.contract.reward;
}
// Combo is capped at x5; the clock counts simulation frames.
function advanceCombo(chain,frame){
 if(!chain||!Number.isInteger(frame)||frame<0)return 0;
 const count=Number.isInteger(chain.count)&&chain.count>=0?Math.min(5,chain.count):0;
 const best=Number.isInteger(chain.best)&&chain.best>=0?Math.min(5,chain.best):0;
 chain.count=Number.isInteger(chain.lastFrame)&&frame>=chain.lastFrame&&
  frame-chain.lastFrame<=120?Math.min(5,count+1):1;
 chain.lastFrame=frame;
 chain.best=Math.max(best,chain.count);
 return chain.count;
}
// Pure seeded ambient particles: visual only, never modify physics.
function weatherParticle(seed,theme,frame,index,width=960,height=540){
 if(!Number.isInteger(seed)||seed<0||seed>4294967295||!THEMES[theme]||
    !Number.isFinite(frame)||!Number.isInteger(index)||index<0||
    !Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)return null;
 const type={forest:'rain',ember:'embers',twilight:'snow'}[theme];
 const x0=(((seed>>>0)+(index*137)+59)>>>0)%Math.floor(width);
 const y0=(((seed>>>0)+(index*79)+181)>>>0)%Math.floor(height);
 const vx=type==='embers'?.4:type==='snow'?.6:-.9;
 const vy=type==='embers'?-1.35:type==='snow'?.65:3.7;
 const mod=(a,n)=>((a%n)+n)%n;
 // A shared wind cycle plus individual drift breaks up parallel particle rows.
 // Sample absolute simulation time so pauses and redraws never accumulate drift.
 const phase=(seed%360)*Math.PI/180;
 const gust=Math.sin(frame*.016+phase)*(type==='rain'?24:36);
 const drift=Math.sin(frame*.037+index*2.4+phase)*(type==='rain'?3:11);
 return {x:mod(x0+frame*vx+gust+drift,width),y:mod(y0+frame*vy,height),
  w:type==='rain'?2:3,h:type==='rain'?12:3,
  color:type==='rain'?'#9ae6fc':type==='embers'?'#ffd18d':'#dbe9ff',
  alpha:type==='embers'?.62:type==='snow'?.58:.36,type};
}
// Medal calculation is pure; the same completed challenge always receives
// the same rank for the same counts, regardless of browser refresh rate.
function completionMedal(deaths,relics,totalRelics,elapsedFrames){
 if(![deaths,relics,totalRelics,elapsedFrames].every(Number.isFinite)||
    deaths<0||relics<0||totalRelics<=0||relics>totalRelics||elapsedFrames<0)return null;
 if(deaths===0&&relics===totalRelics&&elapsedFrames<=60*90)return 'GOLD';
 if(deaths<=2&&relics>=1)return 'SILVER';
 return 'BRONZE';
}
// A three-hit guardian guards the last platform and must be stomped to open the exit.
function isBossArenaActive(boss,hero){
 return !!(boss&&!boss.defeated&&hero&&Number.isFinite(hero.x)&&
    hero.x>boss.min-440&&hero.x<boss.max+100);
}
function advanceBoss(boss,hero){
 if(!boss||boss.defeated)return false;
 boss.hitCooldown=Math.max(0,(boss.hitCooldown||0)-1);
 if(!advanceEnemyPatrol(boss,.85))return false;
 // The guardian attacks only while the player is in its arena, with a clear
 // 30-frame wind-up. Attack frequency increases as guardian health drops.
 const period=160+(boss.health-3)*30;
 const nearby=isBossArenaActive(boss,hero);
 boss.attackTimer=nearby?(boss.attackTimer||0)+1:0;
 if(boss.attackTimer>=period){
  boss.attackTimer=0;
  const variant=boss.variant||'forest';
  const type={forest:'pod',ember:'cinder',twilight:'arc'}[variant]||'pod';
  const y=boss.y+(type==='cinder'?40:type==='arc'?8:20);
  boss.shots.push({x:boss.x+8,y,baseY:y,w:17,h:13,
   vx:(type==='cinder'?-6.5:-4.8)-(3-boss.health)*.7,
   vy:type==='pod'?-2.8:0,age:0,type});
 }
 for(const shot of boss.shots){
  shot.x+=shot.vx;
  if(shot.type==='pod'){
   shot.y+=shot.vy;shot.vy=Math.min(5,shot.vy+.2);
  }else if(shot.type==='arc'){
   shot.age++;shot.y=shot.baseY+Math.sin(shot.age*.23)*24;
  }
 }
 boss.shots=boss.shots.filter(shot=>shot.x>boss.min-480);
 return true;
}
function strikeBoss(boss,contact){
 if(!boss||boss.defeated||boss.hitCooldown>0||contact!=='stomp'||!Number.isInteger(boss.health)||boss.health<=0)return null;
 boss.health--;boss.hitCooldown=35;
 if(boss.health===0){boss.defeated=true;boss.shots=[];return 'defeated';}
 return 'hit';
}
// Move platforms before player integration; only an existing rider is carried.
function advanceMovingPlatforms(stage,hero,frame){
 const rider=hero.onGround?hero.support:null;
 for(const m of stage.movingPlatforms){
  const next=m.originX+Math.sin(frame*m.speed+m.phase)*m.range;
  if(!Number.isFinite(next)||!Number.isFinite(m.x))continue;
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
// Physics QA must reject damaged geometry before arithmetic/iteration reaches NaN.
function validLandingSurface(p,length){
 return !!p&&[p.x,p.y,p.w].every(Number.isFinite)&&p.w>0&&p.x>=0&&p.x+p.w<=length;
}
function validLandingList(items,length){
 if(!Array.isArray(items))return false;
 for(const p of items)if(!validLandingSurface(p,length))return false;
 return true;
}
function validMovingMotion(items,length){
 if(!validLandingList(items,length))return false;
 for(const p of items){
  if(![p.originX,p.range,p.speed,p.phase].every(Number.isFinite)||p.range<0||p.speed<=0||
     p.originX-p.range<0||p.originX+p.range+p.w>length)return false;
 }
 return true;
}
function simulatePlatformTransfer(stage,profile,from,target,options={}){
 const physics=Object.hasOwn(PROFILES,profile)?PROFILES[profile]:null,width=options.playerWidth??28,height=options.playerHeight??42;
 const maxFrames=options.maxFrames??100,dashFrames=options.dashFrames??0,dashSpeed=options.dashSpeed??11.5;
 const heroClass=options.heroClass??'strider';
 const aim=options.landingAim??'near',skyHops=options.skyHops??0,startOffset=options.startOffset??0;
 if(!Number.isInteger(startOffset)||startOffset<0||startOffset>96)return {ok:false,frames:0,reason:'Invalid platform transfer input'};
 if(!Number.isInteger(skyHops)||skyHops<0||skyHops>4)return {ok:false,frames:0,reason:'Invalid platform transfer input'};
 if(!['near','center','far'].includes(aim)||!stage||!physics||!Object.hasOwn(HEROES,heroClass)||!Number.isFinite(stage.length)||stage.length<width||
    !validLandingSurface(from,stage.length)||!validLandingSurface(target,stage.length)||
    !validLandingList(stage.platforms,stage.length)||!validMovingMotion(stage.movingPlatforms,stage.length)||
    !validLandingList(stage.skyLedges??[],stage.length)||
    (options.heroClass!==undefined&&dashFrames>HEROES[heroClass].dashFrames)||
    ![from.x,from.y,from.w,target.x,target.y,target.w,width,height,maxFrames,dashFrames,dashSpeed].every(Number.isFinite)||
    from.w<width||target.w<width||width<=0||height<=0||
    !Number.isInteger(maxFrames)||maxFrames<1||maxFrames>600||!Number.isInteger(dashFrames)||dashFrames<0||dashFrames>20||dashSpeed<=0)
  return {ok:false,frames:0,reason:'Invalid platform transfer input'};
 const overlapsSource=target.x<from.x+from.w&&target.x+target.w>from.x;
 const towardRight=target.x+target.w/2>=from.x+from.w/2;
 const centredStart=target.x+target.w/2-width/2;
 const startX=overlapsSource?Math.max(from.x+2,Math.min(from.x+from.w-width-2,centredStart)):
  towardRight?from.x+from.w-width-2:from.x+2;
 const adjustedStart=Math.max(from.x+2,Math.min(from.x+from.w-width-2,startX+(towardRight?-startOffset:startOffset)));
 const hero={x:startOffset===0?startX:adjustedStart,y:from.y-height,w:width,h:height,
  vx:0,vy:0,onGround:true,support:from,jumpHeld:false,coyoteFrames:6,jumpBufferFrames:0};
 const frameOffset=options.frameOffset??0;
 if(!Number.isSafeInteger(frameOffset)||frameOffset<0||frameOffset>1000000)return {ok:false,frames:0,reason:'Invalid platform transfer clock'};
 const initial=options.initialState;
 if(initial!==undefined){
  if(!initial||![initial.x,initial.vx].every(Number.isFinite)||initial.x<from.x||initial.x+width>from.x+from.w||Math.abs(initial.vx)>Math.max(physics.maxSpeed,dashSpeed))return {ok:false,frames:0,reason:'Invalid platform transfer state'};
  hero.x=initial.x;hero.vx=initial.vx;
 }
 const approachFrames=options.approachFrames??0;
 if(!Number.isInteger(approachFrames)||approachFrames<0||approachFrames>300)return {ok:false,frames:0,reason:'Invalid approach duration'};
 let walked=0;
 if(initial!==undefined&&approachFrames>0){
  const destination=startOffset===0?startX:adjustedStart;
  for(let i=1;i<=approachFrames;i++){
   if(Math.abs(destination-hero.x)<=2&&Math.abs(hero.vx)<=.5)break;
   advanceMovingPlatforms(stage,hero,frameOffset+i);
   const desired=Math.max(-physics.maxSpeed,Math.min(physics.maxSpeed,(destination-hero.x)*.12));
   const axis=hero.vx<desired-.15?1:hero.vx>desired+.15?-1:0;
   hero.vx=axis?Math.max(-physics.maxSpeed,Math.min(physics.maxSpeed,hero.vx+axis*physics.accel)):hero.vx*physics.drag;
   const next=hero.x+hero.vx;
   walked++;
   if(next<from.x||next+width>from.x+from.w)return {ok:false,frames:walked,reason:'Approach left source'};
   hero.x=next;
  }
 }
 const initialTargetX=target.x+(target.x+target.w/2>=from.x+from.w/2?10:target.w-width-10);
 const dashDirection=Math.sign(initialTargetX-hero.x)||1;
 const maxY=Math.max(from.y,target.y)+height+180;
 const surfaces=[...stage.platforms,...stage.movingPlatforms,...(stage.skyLedges||[]).filter(p=>p.timer>=0)];
 if(!surfaces.includes(target))surfaces.push(target);
 const visitedSky=[];let nextJump=1;
 for(let frame=1;frame<=maxFrames;frame++){
  // Reuse the production carrier path, including the sinusoidal turning point.
  advanceMovingPlatforms(stage,hero,frameOffset+walked+frame);
  const currentSource=visitedSky.at(-1)??from;
  const sourceCentre=currentSource.x+currentSource.w/2;
  // Centre on overlapping movers; otherwise aim for the near landing edge.
  const overlapsSource=target.x<currentSource.x+currentSource.w&&target.x+target.w>currentSource.x;
  const targetLandingX=overlapsSource||aim==='center'?target.x+target.w/2-width/2:
   target.x+((target.x+target.w/2>=sourceCentre)===(aim==='near')?10:target.w-width-10);
  if(frame<=dashFrames){
   // Match the production dash impulse; every hero archetype can use it.
   hero.vx=dashDirection*dashSpeed;
   hero.vy=Math.min(hero.vy,1.3);
  }else{
   const desiredVelocity=Math.max(-physics.maxSpeed,Math.min(physics.maxSpeed,
    (targetLandingX-hero.x)*.12));
   const axis=hero.vx<desiredVelocity-.15?1:hero.vx>desiredVelocity+.15?-1:0;
   hero.vx=axis?Math.max(-physics.maxSpeed,Math.min(physics.maxSpeed,hero.vx+axis*physics.accel)):hero.vx*physics.drag;
  }
  if(Math.abs(hero.vx)<.08)hero.vx=0;
  advanceJumpAssist(hero,frame===nextJump,physics.jump);
  const previousY=hero.y;
  hero.x=Math.max(0,Math.min(stage.length-width,hero.x+hero.vx));
  hero.vy=Math.min(16,hero.vy+physics.gravity);hero.y+=hero.vy;
  landOnPlatforms(hero,previousY,surfaces);
  if(hero.onGround&&hero.support!==target&&visitedSky.length<skyHops&&(stage.skyLedges??[]).includes(hero.support)&&!visitedSky.includes(hero.support)&&!hero.jumpHeld){
   visitedSky.push(hero.support);nextJump=frame+1;continue;
  }
  if(hero.onGround)return {ok:hero.support===target,frames:walked+frame,
   reason:hero.support===target?'Landed on target':'Landed on another surface',
   ...(options.stateDiagnostics===true?{landingState:{x:hero.x,vx:hero.vx,y:hero.y,vy:hero.vy,frame:frameOffset+walked+frame}}:{}),
   ...(options.landingDiagnostics===true?{landingSurface:hero.support===target?{kind:'target'}:
    stage.platforms.includes(hero.support)?{kind:'static',index:stage.platforms.indexOf(hero.support)}:
    stage.movingPlatforms.includes(hero.support)?{kind:'moving',index:stage.movingPlatforms.indexOf(hero.support)}:
    (stage.skyLedges??[]).includes(hero.support)?{kind:'sky',index:stage.skyLedges.indexOf(hero.support)}:
    {kind:'other'}}:{})};
  if(hero.y>maxY)return {ok:false,frames:frame,reason:'Fell below target',x:hero.x,y:hero.y,targetX:target.x,targetW:target.w};
 }
 return {ok:false,frames:maxFrames,reason:'Transfer timed out',x:hero.x,y:hero.y,targetX:target.x,targetW:target.w};
}
// Exercise boarding and exiting every moving platform at multiple points in
// its sinusoidal cycle. Phase changes are isolated per attempt for reproducible QA.
function simulateMovingPlatformTransfers(stage,profile,options={}){
 if(!stage||!Number.isFinite(stage.length)||stage.length<=0||
    !validLandingList(stage.platforms,stage.length)||!validMovingMotion(stage.movingPlatforms,stage.length)||
    !validLandingList(stage.skyLedges??[],stage.length)||!Object.hasOwn(PROFILES,profile)||
    (options.heroClass!==undefined&&!Object.hasOwn(HEROES,options.heroClass)))return {ok:false,checked:0,failures:[{index:-1,phase:0,kind:'input'}]};
 const phases=options.phases??[0,Math.PI/2,Math.PI,Math.PI*1.5];
 if(!Array.isArray(phases)||!phases.length||phases.length>32||!Array.from(phases).every(Number.isFinite))
  return {ok:false,checked:0,failures:[{index:-1,phase:0,kind:'phases'}]};
 const failures=[];let checked=0;
 for(let index=0;index<stage.movingPlatforms.length;index++){
  const original=stage.movingPlatforms[index];
  const platformIndex=original.platformIndex;
  const base=stage.platforms[platformIndex];
  const next=stage.platforms[platformIndex+1];
  if(!base||!next){failures.push({index,phase:0,kind:'geometry',reason:'Missing adjacent ground platform'});continue;}
  for(const phase of phases){
   const working=JSON.parse(JSON.stringify(stage));
   const moving=working.movingPlatforms[index];
   moving.phase=phase;
   moving.x=moving.originX+Math.sin(phase)*moving.range;
   const source=working.platforms[platformIndex];
   const landing=working.platforms[platformIndex+1];
   const board=simulatePlatformTransfer(working,profile,source,moving,options);
   checked++;
   if(!board.ok)failures.push({index,phase,kind:'board',...board});
   // Start the return transfer from the actual moving platform position.
   const exitStage=JSON.parse(JSON.stringify(stage));
   const exitMoving=exitStage.movingPlatforms[index];
   exitMoving.phase=phase;exitMoving.x=exitMoving.originX+Math.sin(phase)*exitMoving.range;
   const exit=simulatePlatformTransfer(exitStage,profile,exitMoving,exitStage.platforms[platformIndex+1],{...options,dashFrames:options.exitDashFrames??HEROES[options.heroClass??'strider'].dashFrames});
   checked++;
   if(!exit.ok)failures.push({index,phase,kind:'exit',...exit});
  }
 }
 return {ok:failures.length===0,checked,failures};
}
function generate(seed,profile='precision',theme='forest',graphicsSeed=seed){
 if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('Seed must be uint32');
 if(!Number.isInteger(graphicsSeed)||graphicsSeed<0||graphicsSeed>4294967295)throw Error('Graphics seed must be uint32');
 if(!Object.hasOwn(PROFILES,profile)||!Object.hasOwn(THEMES,theme))throw Error('Unknown profile or theme');
 const rand=random(seed),ground=470,platforms=[{x:0,y:ground,w:540,h:100}],shards=[],enemies=[],springs=[],movingPlatforms=[],hazards=[],relics=[],hearts=[],caches=[];
 let end=540,lastY=ground;
 for(let i=0;i<15;i++){
   // Conservative jumps remain reachable even with the slowest movement profile.
   const gap=32+Math.floor(rand()*33),width=245+Math.floor(rand()*145);
   const y=Math.max(365,Math.min(480,lastY+Math.floor(rand()*3-1)*25));
   const x=end+gap,p={x,y,w:width,h:100};platforms.push(p);end=x+width;lastY=y;
   for(let j=0;j<3;j++)shards.push({x:x+55+j*55,y:y-70-(j%2)*20,got:false});
   if(i%3!==0&&i!==14){
    const kind=i%4===2?'hopper':i%4===3?'glider':'runner';
    const originY=y-(kind==='glider'?84:26);
    enemies.push({x:x+Math.min(135,width-60),y:originY,originY,kind,
      phase:rand()*Math.PI*2,min:x+50,max:x+width-65,dir:1});
   }
   if(i%4===3)springs.push({x:x+width-68,y:y-14,w:28,h:14});
   if(i%5===2)movingPlatforms.push({x:x+width/2-32,y:y-95,w:64,h:14,platformIndex:i+1,originX:x+width/2-32,range:42,phase:rand()*Math.PI*2,speed:.018});
   // Spike islands have no patrolling enemies; a running jump clears the hazard.
   if(i%3===0)hazards.push({x:x+width-104,y:y-13,w:44,h:13,platformIndex:i+1});
   // Rare sky relics are optional; the main path and its portal remain reachable.
   if(i%5===2)relics.push({x:x+Math.floor(width*.7),y:y-110,platformIndex:i+1,got:false});
 }
 for(const m of movingPlatforms)m.x=m.originX+Math.sin(m.phase)*m.range;
 // Each flag belongs to a safe ground platform; respawn before patrol bounds.
 const checkpoints=[];
 for(let i=0;i<platforms.length;i+=4){
  const p=platforms[i];
  checkpoints.push({platformIndex:i,x:i===0?80:p.x+8,flagX:i===0?80:p.x+70,y:p.y});
 }
 // These caches occupy quiet entry tiles away from spike islands/checkpoint
 // flags. All hero classes can dash through them for a small score bonus.
 for(const platformIndex of [2,6,11]){
  const p=platforms[platformIndex];
  caches.push({platformIndex,x:p.x+18,y:p.y-28,w:26,h:28,opened:false});
 }
 for(const platformIndex of [5,10]){
  const p=platforms[platformIndex];
  hearts.push({platformIndex,x:p.x+38,y:p.y-78,got:false});
 }
 // Cosmetic dressing gets its own seeded stream. Adding visual variety must
 // never consume the gameplay RNG or move platforms, pickups, hazards or enemies.
 const themeSalt={forest:0x13579bdf,ember:0x2468ace1,twilight:0x6a09e667}[theme];
 const decorRand=random((graphicsSeed^themeSalt^0xd3c0a71)>>>0);
 const decorations=platforms.map((p,i)=>{
  // Preserve the legacy gameplay RNG call count so later gameplay rolls remain
  // byte-for-byte stable; only visual coordinates use the isolated stream.
  rand();rand();
  return {x:p.x+25+Math.floor(decorRand()*Math.max(1,p.w-95)),
   y:p.y,type:Math.floor(decorRand()*3),height:32+Math.floor(decorRand()*40)};
 });
 const biomeKind={forest:'mushroom',ember:'vent',twilight:'updraft'}[theme];
 const biomeDevices=[1,7,10].map(platformIndex=>{
  const p=platforms[platformIndex];
  const w=biomeKind==='updraft'?56:biomeKind==='mushroom'?36:32;
  const h=biomeKind==='updraft'?130:biomeKind==='vent'?54:12;
  return {kind:biomeKind,platformIndex,x:p.x+62,y:p.y-h,w,h,
    phase:Math.floor(rand()*150),used:false};
 });
 const final=platforms[platforms.length-1];
 const boss={x:end-85-96,y:final.y-58,w:56,h:58,originY:final.y-58,
  min:end-85-106,max:end-85-80,dir:1,health:3,maxHealth:3,
  hitCooldown:0,attackTimer:0,shots:[],defeated:false,kind:'sentinel',variant:theme};
 const stage={seed,graphicsSeed,profile,theme,platforms,skyLedges:skyRoutes(seed,platforms),shards,enemies,springs,movingPlatforms,
  checkpoints,hazards,relics,hearts,caches,decorations,biomeDevices,boss,contract:makeContract(seed,theme),finish:end-85,length:end};
 // Never publish a generated mandatory route that fails actual ground-jump
 // physics. No regeneration with a different seed or invisible geometry edits.
 const route=simulateJumpReachability(stage,profile);
 if(!route.ok)throw Error('Unreachable generated route: seed '+seed+', '+profile+'/'+theme+', segment '+route.failures[0].segment);
 return stage;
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
// Pure contact classifier shared by the browser and the regression suite.
function touchesHazard(hero,hazard){
 if(!hero||!hazard||![hero.x,hero.y,hero.w,hero.h,hazard.x,hazard.y,hazard.w,hazard.h].every(Number.isFinite))return false;
 if(hero.w<=0||hero.h<=0||hazard.w<=0||hazard.h<=0)return false;
 return hero.x<hazard.x+hazard.w&&hero.x+hero.w>hazard.x&&hero.y<hazard.y+hazard.h&&hero.y+hero.h>hazard.y;
}
// Collect optional relics once. This operates on generated state only (no DOM).
function collectRelics(stage,hero){
 if(!stage||!Array.isArray(stage.relics)||!hero||![hero.x,hero.y,hero.w,hero.h].every(Number.isFinite))return 0;
 let count=0;
 for(const relic of stage.relics){
  if(relic.got)continue;
  if(touchesHazard(hero,{x:relic.x-13,y:relic.y-17,w:26,h:34})){relic.got=true;count++;}
 }
 return count;
}
function validateStage(stage){
 const issues=[];
 if(!stage||!Array.isArray(stage.platforms)||stage.platforms.length<2)return {ok:false,issues:['Missing platforms']};
 if(!Number.isFinite(stage.length)||stage.length<=0||!validLandingList(stage.platforms,stage.length)||
    !stage.platforms.every(p=>Number.isFinite(p.h)&&p.h>0)||!Number.isFinite(stage.finish))
  return {ok:false,issues:['Invalid ground geometry or stage bounds']};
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
 if(!Array.isArray(stage.hazards)||stage.hazards.length!==5)issues.push('Missing stage hazards');
 else for(const h of stage.hazards){
  const owner=p[h.platformIndex];
  if(!owner||![h.x,h.y,h.w,h.h].every(Number.isFinite)||h.w<20||h.w>60||h.h<=0||
     h.x<owner.x+80||h.x+h.w>owner.x+owner.w-25||h.y+h.h!==owner.y)
   issues.push('Invalid stage hazard');
  for(const cp of stage.checkpoints||[])
   if(cp.platformIndex===h.platformIndex&&h.x<cp.flagX+70)issues.push('Hazard too close to checkpoint');
 }
 if(!Array.isArray(stage.relics)||stage.relics.length!==3)issues.push('Missing optional relics');
 else for(const r of stage.relics){
  const owner=p[r.platformIndex];
  if(!owner||![r.x,r.y].every(Number.isFinite)||r.x<owner.x+30||
     r.x>owner.x+owner.w-25||r.y!==owner.y-110)
   issues.push('Invalid stage relic');
 }
 if(!Array.isArray(stage.caches)||stage.caches.length!==3)issues.push('Missing hidden caches');
 else for(const [i,c] of stage.caches.entries()){
  const idx=[2,6,11][i],owner=p[c.platformIndex];
  if(!owner||c.platformIndex!==idx||![c.x,c.y,c.w,c.h].every(Number.isFinite)||
     c.w!==26||c.h!==28||c.x!==owner.x+18||c.y+c.h!==owner.y)
   issues.push('Invalid hidden cache');
 }
 if(!Array.isArray(stage.hearts)||stage.hearts.length!==2)issues.push('Missing recovery hearts');
 else for(const [i,h] of stage.hearts.entries()){
  const idx=[5,10][i],owner=p[h.platformIndex];
  if(!owner||h.platformIndex!==idx||![h.x,h.y].every(Number.isFinite)||
     h.x<owner.x+25||h.x>owner.x+owner.w-25||h.y!==owner.y-78)
    issues.push('Invalid healing item');
 }
 const desiredContract=makeContract(stage.seed,stage.theme);
 if(!stage.contract||!CONTRACTS.some(c=>c.kind===stage.contract.kind)||
    stage.contract.kind!==desiredContract.kind||
    stage.contract.target!==desiredContract.target||
    stage.contract.reward!==desiredContract.reward||
    stage.contract.label!==desiredContract.label||
    typeof stage.contract.completed!=='boolean')issues.push('Invalid seeded challenge contract');
 const expectedKind={forest:'mushroom',ember:'vent',twilight:'updraft'}[stage.theme];
 if(!Array.isArray(stage.biomeDevices)||stage.biomeDevices.length!==3)issues.push('Missing biome mechanics');
 else for(const [i,d] of stage.biomeDevices.entries()){
  const owner=p[d.platformIndex],index=[1,7,10][i];
  if(!owner||d.platformIndex!==index||d.kind!==expectedKind||![d.x,d.y,d.w,d.h,d.phase].every(Number.isFinite)||
     d.x<owner.x+50||d.x+d.w>owner.x+owner.w-100||d.y+d.h!==owner.y||
     d.phase<0||d.phase>=150||d.w<30||d.h<=0)
   issues.push('Invalid biome mechanic');
 }
 const boss=stage.boss,last=p[p.length-1];
 if(!boss||!Number.isInteger(boss.health)||boss.health!==3||boss.maxHealth!==3||
    ![boss.x,boss.y,boss.w,boss.h,boss.min,boss.max,boss.originY].every(Number.isFinite)||
    boss.w!==56||boss.h!==58||boss.y+boss.h!==last.y||boss.min<last.x+30||
    boss.max+boss.w>stage.finish||boss.x<boss.min||boss.x>boss.max||
    boss.kind!=='sentinel'||boss.variant!==stage.theme||!Number.isFinite(boss.attackTimer)||boss.attackTimer<0||
    !Array.isArray(boss.shots))issues.push('Invalid sentinel arena');
 for(const e of stage.enemies||[]){
  if(!['runner','hopper','glider'].includes(e.kind)||!Number.isFinite(e.phase)||
     !Number.isFinite(e.originY)||e.max<e.min||e.x<e.min||e.x>e.max||
     !Number.isFinite(e.y))issues.push('Invalid enemy archetype');
 }
 for(const m of stage.movingPlatforms||[]){
  if(![m.x,m.y,m.w,m.h,m.originX,m.range,m.phase,m.speed].every(Number.isFinite)||
     m.range<0||m.range>60||m.w<28||m.h<=0||m.speed<=0||
     m.originX-m.range<0||m.originX+m.range+m.w>stage.length)
   issues.push('Invalid moving platform');
 }
 return {ok:issues.length===0,issues};
}
// Deterministic jump simulation for adjacent ground platforms. This uses the
// same per-frame acceleration, gravity, jump assist and one-way landing rules
// as the browser loop; it is a reachability gate, not a geometric guess.
function simulateJumpReachability(stage,profile,options={}){
 const physics=Object.hasOwn(PROFILES,profile)?PROFILES[profile]:null,width=options.playerWidth??28,height=options.playerHeight??42;
 const maxFrames=options.maxFrames??90;
 if(!stage||!physics||!Array.isArray(stage.platforms)||stage.platforms.length<2||
    ![width,height,maxFrames,stage.length].every(Number.isFinite)||width<=0||height<=0||stage.length<width||
    !validLandingList(stage.platforms,stage.length)||stage.platforms.some(p=>p.w<width)||
    !Number.isInteger(maxFrames)||maxFrames<1||maxFrames>600)
  return {ok:false,checked:0,failures:[{segment:-1,reason:'Invalid simulation input'}]};
 const maxFallY=stage.platforms.reduce((max,p)=>Math.max(max,p.y),-Infinity)+height+100;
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
   if(hero.y>maxFallY)break;
  }
  checked++;
  if(!landed)failures.push({segment:i,from:i,to:i+1,gap:target.x-(from.x+from.w),
   rise:from.y-target.y,reason:'No simulated landing on next ground platform'});
 }
 return {ok:failures.length===0,checked,failures};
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
// Bounding rectangle of the portal artwork, not just X proximity.
function portalBounds(stage){
 const final=stage.platforms[stage.platforms.length-1];
 return {x:stage.finish-10,y:final.y-95,w:30,h:95};
}
function touchesPortal(stage,hero){
 return touchesHazard(hero,portalBounds(stage));
}
// Separate random stream keeps existing campaign seeds and contracts stable.
function skyRoutes(seed,ground,options={}){
 const clearance=options.extraClearance??0,shift=options.horizontalShift??0,entryRise=options.entryRise??0;
 if(!Number.isInteger(entryRise)||entryRise<0||entryRise>64)throw Error('Invalid entry rise');
 if(!Number.isInteger(shift)||Math.abs(shift)>48)throw Error('Invalid sky shift');
 if(!Number.isInteger(clearance)||clearance<0||clearance>32)throw Error('Invalid sky clearance');
 const roll=random(seed^0xb715cf93),ledges=[];
 for(const start of [0,5,10]){
  const a=ground[start],b=ground[start+2];
  const left=a.x+a.w-198,right=b.x+60;
  const count=Math.ceil((right-left)/152)+1;
  const peak=165+Math.floor(roll()*44),offset=roll()*.6-.3;
  for(let i=0;i<count;i++){
   const t=i/(count-1),arc=Math.sin(Math.PI*t);
   const rise=87+(peak-87)*arc*(1+offset*(2*t-1))+clearance*arc+(start===0?entryRise*Math.sin(Math.PI*t)**2:0);
   const width=110-start*2+Math.floor(roll()*10);
   ledges.push({x:Math.round(left+t*(right-left)-width/2+shift*arc),w:width,h:16,
    y:Math.round(a.y+(b.y-a.y)*t-rise),start,
    fragile:i>0&&i<count-1&&(i%2===1||start===10),
    timer:0,prize:i===Math.floor(count/2),claimed:false});
  }
 }
 return ledges;
}
function stepLedges(ledges,rider){
 for(const p of ledges){
  if(p.timer>0){if(--p.timer===0)p.timer=-150;}
  else if(p.timer<0)p.timer++;
  else if(p.fragile&&p===rider)p.timer=54-p.start*2;
 }
}
// Horizontal camera follows the player using bounded velocity lookahead.
// Keep the entire player in view even after a dash or a checkpoint teleport.
function followCamera(current,hero,worldLength,viewportWidth,options={}){
 if(!Number.isFinite(worldLength)||worldLength<0||!Number.isFinite(viewportWidth)||viewportWidth<=0)return 0;
 const limit=Math.max(0,worldLength-viewportWidth);
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 current=clamp(Number.isFinite(current)?current:0,0,limit);
 if(!hero||![hero.x,hero.w].every(Number.isFinite)||hero.w<=0)return current;
 const center=hero.x+hero.w/2;
 const velocity=Number.isFinite(hero.vx)?hero.vx:0;
 const lead=options.reducedMotion?0:clamp(velocity*22,-viewportWidth*.18,viewportWidth*.18);
 const target=clamp(center-viewportWidth/2+lead,0,limit);
 if(options.snap)return target;
 const smoothed=current+(target-current)*.16;
 // Bound the lag so fast movement or a resize cannot hide the hero.
 const margin=Math.max(0,Math.min(viewportWidth*.12,(viewportWidth-hero.w)/2));
 const minimum=hero.x+hero.w+margin-viewportWidth;
 const maximum=hero.x-margin;
 return clamp(clamp(smoothed,minimum,Math.max(minimum,maximum)),0,limit);
}
// Simulate a standing jump with held direction followed by coasting.
// Both feet must land inside the target. Combat and timed hazards are separate.
function canJump(a,b,physics){
 const dir=b.x+b.w/2>=a.x+a.w/2?1:-1;
 const x=Math.max(a.x,Math.min(a.x+a.w-28,b.x+b.w/2-14));
 let y=a.y,vy=-physics.jump;
 for(let f=1;f<=100;f++){
  const prev=y;
  vy=Math.min(16,vy+physics.gravity);y+=vy;
  if(vy<0||prev>b.y||y<b.y)continue;
  for(let held=0;held<=f;held++){
   const n=Math.min(held,Math.floor(physics.maxSpeed/physics.accel));
   const v=Math.min(held*physics.accel,physics.maxSpeed);
   const travel=physics.accel*n*(n+1)/2+(held-n)*v+
    v*physics.drag*(1-physics.drag**(f-held))/(1-physics.drag);
   const landing=x+dir*travel;
   if(landing>=b.x+2&&landing+28<=b.x+b.w-2)return true;
  }
  return false;
 }
 return false;
}
// Original deterministic musical motifs; no audio device or external assets.
function generateMusicMotif(seed, mode='explore'){
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new RangeError('Invalid music seed');
 if(mode!=='explore'&&mode!=='boss')throw new RangeError('Invalid music mode');
 let state=(seed^0x9e3779b9)>>>0;
 const next=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state>>>16;};
 const scale=mode==='boss'?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];
 const root=48+next()%12;
 const notes=Array.from({length:16},(_,i)=>({midi:root+scale[next()%7]+(i%4===0?12:0),ticks:2}));
 // Integer half-beat ticks preserve loop duration and AGQE compatibility.
 for(let i=0;i<12;i+=4){
  const longFirst=mode==='boss'||next()%2===0;
  notes[i].ticks=longFirst?3:1;notes[i+1].ticks=longFirst?1:3;
 }
 notes[15]={midi:root,ticks:2};
 const instrument={id:mode,provenance:'original-procedural',
  oscillator:mode==='boss'?'triangle':'sine',frequency_hz:440,
  gain:mode==='boss'?0.24:0.18,
  envelope:{attack_s:0.01,decay_s:0.08,sustain:0.45,release_s:0.06}};
 return {seed,mode,ticksPerBeat:2,bpm:mode==='boss'?144:96,notes,instrument};
}
// Original bounded sound recipes; synthesis and playback are separate.
function generateSoundCue(kind,seed=0){
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new RangeError('Invalid cue seed');
 const recipes={
  jump:[220,440,0.12,'triangle'],
  land:[140,65,0.09,'sine'],
  pickup:[440,880,0.14,'sine'],
  damage:[330,90,0.18,'triangle'],
  secret:[392,784,0.28,'triangle']
 };
 if(!Object.prototype.hasOwnProperty.call(recipes,kind))throw new RangeError('Invalid cue kind');
 const [start,end,duration,oscillator]=recipes[kind];
 const pitch=1+((seed>>>0)%7-3)*0.015;
 return {kind,seed,provenance:'original-procedural',oscillator,
  startHz:start*pitch,endHz:end*pitch,duration,gain:0.15};
}
const api={generateSoundCue,generateMusicMotif,followCamera,generateHeroAnimation,sampleHeroPose,skyRoutes,stepLedges,canJump,simulatePlatformTransfer,simulateMovingPlatformTransfers,createFixedClock,portalBounds,touchesPortal,simulateJumpReachability,PROFILES,THEMES,HEROES,CONTRACTS,makeContract,contractProgress,completeContract,advanceCombo,weatherParticle,heroLoadout,airborneJump,breakCaches,campaignStageSeed,campaignStageTheme,generate,validateStage,advanceJumpAssist,resolveEnemyContact,advanceEnemyPatrol,advanceEnemy,isVentActive,isBossArenaActive,advanceBoss,strikeBoss,activateDash,stepDash,collectHearts,completionMedal,advanceMovingPlatforms,landOnPlatforms,activateCheckpoint,respawnAtCheckpoint,touchesHazard,collectRelics};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.PlatformFactory=api;
})(typeof globalThis!=='undefined'?globalThis:this);
