'use strict';
// Geometry-only evidence. Not an AGQE quality verdict.
const {PROFILES}=require('../generator.js');
function snapshot(stage,revision){
 if(!stage||!Number.isSafeInteger(stage.seed)||typeof revision!=='string'||!/^[a-f0-9]{40}$/.test(revision)||!Object.hasOwn(PROFILES,stage.profile)||!Array.isArray(stage.platforms)||stage.platforms.length<2||!Array.isArray(stage.movingPlatforms))throw new Error('Invalid evidence identity or stage');
 const physics=PROFILES[stage.profile];
 const platforms=stage.platforms.map((p,i)=>{
  if(![p.x,p.y,p.w,p.h].every(Number.isFinite)||p.w<=0||p.h<=0||!Number.isFinite(p.x+p.w))throw new Error('Invalid platform geometry');
  return {id:'ground-'+i,left:p.x,right:p.x+p.w,y:-p.y,moving:false};
 });
 const moving_platforms=stage.movingPlatforms.map((m,i)=>{
  if(![m.x,m.y,m.w,m.h,m.originX,m.range,m.phase,m.speed].every(Number.isFinite)||m.w<=0||m.h<=0||m.range<0||m.speed<=0||!Number.isFinite(m.originX+m.range+m.w)||!Number.isFinite(m.originX-m.range))throw new Error('Invalid moving platform motion');
  return {id:'moving-'+i,left:m.x,right:m.x+m.w,y:-m.y,origin_left:m.originX,range:m.range,phase:m.phase,speed:m.speed,moving:true};
 });
 return {schema:1,factory:'platform',revision,seed:stage.seed,params:{profile:stage.profile,theme:stage.theme},geometry:{platforms,start:platforms[0].id,goal:platforms.at(-1).id,gravity:physics.gravity,jump_speed:physics.jump,horizontal_speed:physics.maxSpeed},moving_platforms,moving_platform_count:moving_platforms.length,status:'NOT_VERIFIED',reason:stage.movingPlatforms.length?'Moving platform evidence unsupported by static AGQE exporter':'Missing captured RGB and challenge/reward evidence',promotion_authorized:false};
}
module.exports={snapshot};
