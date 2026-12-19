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
 return {schema:1,factory:'platform',revision,seed:stage.seed,params:{profile:stage.profile,theme:stage.theme},geometry:{platforms,start:platforms[0].id,goal:platforms.at(-1).id,gravity:physics.gravity,jump_speed:physics.jump,horizontal_speed:physics.maxSpeed},moving_platform_count:stage.movingPlatforms.length,status:'NOT_VERIFIED',reason:stage.movingPlatforms.length?'Moving platform evidence unsupported by static AGQE exporter':'Missing captured RGB and challenge/reward evidence',promotion_authorized:false};
}
module.exports={snapshot};
