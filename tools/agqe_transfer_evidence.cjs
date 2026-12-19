'use strict';
const {simulatePlatformTransfer,PROFILES}=require('../generator.js');
function transferEvidence(stage,revision){
 if(!stage||!Number.isSafeInteger(stage.seed)||!Object.hasOwn(PROFILES,stage.profile)||
    !/^[a-f0-9]{40}$/.test(revision)||!Array.isArray(stage.platforms)||
    stage.platforms.length<2||stage.platforms.length>128)throw new Error('Invalid transfer evidence input');
 const attempts=[];
 for(let i=1;i<stage.platforms.length;i++){
  const copy=structuredClone(stage);
  const result=simulatePlatformTransfer(copy,copy.profile,copy.platforms[i-1],copy.platforms[i],{landingDiagnostics:true});
  attempts.push({from:i-1,to:i,landed:result.ok,frames:result.frames,reason:result.reason,landingSurface:result.landingSurface??null});
 }
 return {schema:1,factory:'platform',revision,seed:stage.seed,profile:stage.profile,
  method:'simulatePlatformTransfer',attempts,status:'NOT_VERIFIED',promotion_authorized:false};
}
module.exports={transferEvidence};
