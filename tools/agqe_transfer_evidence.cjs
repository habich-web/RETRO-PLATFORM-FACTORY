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
// Test a bounded alternate route without changing the original stage or direct results.
function skyRouteEvidence(stage,revision){
 const direct=transferEvidence(stage,revision);
 const recoveries=[];
 for(const attempt of direct.attempts){
  if(attempt.landed||attempt.landingSurface?.kind!=='sky')continue;
  const copy=structuredClone(stage);
  const source=copy.platforms[attempt.from],target=copy.platforms[attempt.to];
  const first=simulatePlatformTransfer(copy,copy.profile,source,target,{landingDiagnostics:true});
  if(first.landingSurface?.kind!=='sky')throw new Error('Non-reproducible landing');
  const ledge=copy.skyLedges[first.landingSurface.index];
  const second=simulatePlatformTransfer(copy,copy.profile,ledge,target,{landingDiagnostics:true});
  recoveries.push({from:attempt.from,to:attempt.to,viaSky:first.landingSurface.index,
   reached:second.ok,frames:first.frames+second.frames,reason:second.reason});
 }
 return {...direct,recoveries,routeMethod:'two independent simulated transfers'};
}
// Bounded independent-hop search; each hop starts from rest, not continuous play.
function multiHopEvidence(stage,revision){
 const direct=transferEvidence(stage,revision), routes=[];
 for(const a of direct.attempts){
  if(a.landed||a.landingSurface?.kind!=='sky')continue;
  const copy=structuredClone(stage),target=copy.platforms[a.to];
  let source=copy.platforms[a.from], reached=false,reason='',frames=0;
  const visited=new Set(),via=[];
  for(let hop=0;hop<5;hop++){
   const result=simulatePlatformTransfer(copy,copy.profile,source,target,{landingDiagnostics:true});
   frames+=result.frames;reason=result.reason;
   if(result.ok){reached=true;break;}
   const land=result.landingSurface;
   if(land?.kind!=='sky'||visited.has(land.index)||hop===4)break;
   visited.add(land.index);via.push(land.index);source=copy.skyLedges[land.index];
  }
  routes.push({from:a.from,to:a.to,via,reached,frames,reason});
 }
 return {...direct,routes,routeMethod:'bounded independent simulated transfers'};
}
// Try existing simulator dash options on unresolved routes; never change baseline evidence.
function strategyEvidence(stage,revision){
 const baseline=multiHopEvidence(stage,revision), trials=[];
 for(const route of baseline.routes.filter(r=>!r.reached)){
  for(const dashFrames of [0,4,8,12]){
   const copy=structuredClone(stage),target=copy.platforms[route.to];
   let source=copy.platforms[route.from],reached=false,frames=0;
   const via=[],seen=new Set();
   for(let hop=0;hop<5;hop++){
    const result=simulatePlatformTransfer(copy,copy.profile,source,target,{landingDiagnostics:true,dashFrames});
    frames+=result.frames;
    if(result.ok){reached=true;break;}
    const land=result.landingSurface;
    if(land?.kind!=='sky'||seen.has(land.index)||hop===4)break;
    seen.add(land.index);via.push(land.index);source=copy.skyLedges[land.index];
   }
   trials.push({from:route.from,to:route.to,dashFrames,via,reached,frames});
  }
 }
 return {...baseline,trials};
}
function aimEvidence(stage,revision){
 const baseline=strategyEvidence(stage,revision),aimTrials=[];
 for(const route of baseline.routes.filter(r=>!r.reached&&!baseline.trials.some(t=>t.from===r.from&&t.to===r.to&&t.reached))){
  for(const landingAim of ['near','center','far']){
   const copy=structuredClone(stage),target=copy.platforms[route.to],seen=new Set(),via=[];
   let source=copy.platforms[route.from],reached=false,frames=0;
   for(let hop=0;hop<5;hop++){
    const result=simulatePlatformTransfer(copy,copy.profile,source,target,{landingDiagnostics:true,landingAim});
    frames+=result.frames;
    if(result.ok){reached=true;break;}
    const land=result.landingSurface;
    if(land?.kind!=='sky'||seen.has(land.index)||hop===4)break;
    seen.add(land.index);via.push(land.index);source=copy.skyLedges[land.index];
   }
   aimTrials.push({from:route.from,to:route.to,landingAim,via,reached,frames});
  }
 }
 return {...baseline,aimTrials};
}
// Explore actual intercepted surfaces, including static and moving platforms.
function surfaceRouteEvidence(stage,revision){
 const baseline=aimEvidence(stage,revision),surfaceTrials=[];
 for(const route of baseline.routes.filter(r=>!r.reached&&!baseline.trials.some(t=>t.from===r.from&&t.to===r.to&&t.reached)&&!baseline.aimTrials.some(t=>t.from===r.from&&t.to===r.to&&t.reached))){
  const copy=structuredClone(stage),target=copy.platforms[route.to],seen=new Set(['static:'+route.from]),via=[];
  let source=copy.platforms[route.from],reached=false,frames=0,reason='';
  for(let hop=0;hop<6;hop++){
   const result=simulatePlatformTransfer(copy,copy.profile,source,target,{landingDiagnostics:true});
   frames+=result.frames;reason=result.reason;
   if(result.ok){reached=true;break;}
   const land=result.landingSurface;
   const list=land?.kind==='sky'?copy.skyLedges:land?.kind==='static'?copy.platforms:land?.kind==='moving'?copy.movingPlatforms:null;
   const key=land?.kind+':'+land?.index;
   if(!list||!list[land.index]||seen.has(key)||hop===5)break;
   seen.add(key);via.push({kind:land.kind,index:land.index});source=list[land.index];
  }
  surfaceTrials.push({from:route.from,to:route.to,via,reached,frames,reason});
 }
 return {...baseline,surfaceTrials};
}
// Export reproducible successful strategy witnesses, not a gameplay certificate.
function continuousEvidence(stage,revision){
 const direct=transferEvidence(stage,revision),witnesses=[];
 for(const a of direct.attempts){
  let witness=null;
  for(const skyHops of [0,4]){
   if(witness)break;
   for(const landingAim of ['near','center','far']){
    if(witness)break;
    for(const dashFrames of [0,4,8,12,1,2,3,5,6,7,9,10,11]){
     const s=structuredClone(stage);
     const result=simulatePlatformTransfer(s,s.profile,s.platforms[a.from],s.platforms[a.to],{maxFrames:300,skyHops,landingAim,dashFrames});
     if(result.ok){witness={skyHops,landingAim,dashFrames,frames:result.frames};break;}
    }
   }
  }
  if(!witness){
   search:for(const startOffset of [8,16,24,32,48,64,96])for(const landingAim of ['near','center','far'])for(let dashFrames=0;dashFrames<=12;dashFrames++){
    const s=structuredClone(stage);
    const result=simulatePlatformTransfer(s,s.profile,s.platforms[a.from],s.platforms[a.to],{maxFrames:300,skyHops:4,landingAim,dashFrames,startOffset});
    if(result.ok){witness={skyHops:4,landingAim,dashFrames,startOffset,frames:result.frames};break search;}
   }
  }
  witnesses.push({from:a.from,to:a.to,witness});
 }
 return {...direct,witnesses,routeMethod:'bounded continuous strategy witnesses'};
}
// Greedy bounded route search; preserves accepted horizontal state and clock.
function chainedEvidence(stage,revision){
 const direct=transferEvidence(stage,revision);
 let frontier=[{working:structuredClone(stage),state:undefined,steps:[]}],best=frontier[0];
 for(const a of direct.attempts){
  const next=[],seen=new Set();
  for(const node of frontier){
   search:for(const startOffset of [0,8,16,24,32,48,64,96])for(const landingAim of ['near','center','far'])for(const dashFrames of [0,4,8,12,1,2,3,5,6,7,9,10,11]){
    const copy=structuredClone(node.working);
    const options={maxFrames:300,skyHops:4,approachFrames:300,startOffset,landingAim,dashFrames};
    const result=simulatePlatformTransfer(copy,copy.profile,copy.platforms[a.from],copy.platforms[a.to],{...options,initialState:node.state,frameOffset:node.state?.frame??0,stateDiagnostics:true});
    if(!result.ok)continue;
    const state=result.landingState,key=[Math.round(state.x/4),Math.round(state.vx),state.frame].join(':');
    if(seen.has(key))continue;
    seen.add(key);next.push({working:copy,state,steps:[...node.steps,{from:a.from,to:a.to,options,frames:result.frames,landingState:state}]});
    if(next.length>=8)break search;
   }
   if(next.length>=8)break;
  }
  if(!next.length)break;
  frontier=next;best=next[0];
 }
 return {...direct,steps:best.steps,completed:best.steps.length===direct.attempts.length,routeMethod:'bounded chained horizontal state search'};
}
module.exports={chainedEvidence,continuousEvidence,transferEvidence,skyRouteEvidence,multiHopEvidence,strategyEvidence,aimEvidence,surfaceRouteEvidence};
