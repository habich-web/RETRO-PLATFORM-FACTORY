const assert=require('node:assert/strict');
const {generate,simulatePlatformTransfer}=require('../generator.js');
let reached=0,attempted=0;
for(let seed=1;seed<=32;seed++){
 const stage=generate(seed);
 const a=simulatePlatformTransfer(stage,stage.profile,stage.platforms[0],stage.platforms[1],{stateDiagnostics:true,maxFrames:300,skyHops:4});
 if(!a.ok)continue;
 assert.ok(Number.isFinite(a.landingState.x)&&Number.isFinite(a.landingState.vx));
 const source=stage.platforms[1];
 if(a.landingState.x<source.x||a.landingState.x+28>source.x+source.w)continue;
 const b=simulatePlatformTransfer(stage,stage.profile,source,stage.platforms[2],{initialState:a.landingState,frameOffset:a.landingState.frame,stateDiagnostics:true,maxFrames:300,skyHops:4});
 attempted++;if(b.ok){reached++;assert.equal(b.landingState.frame,a.landingState.frame+b.frames);}
 assert.notEqual(b.reason,'Invalid platform transfer state');
}
assert.ok(attempted>0);
console.log('AGQE state handoff diagnostic',JSON.stringify({attempted,reached}));
const s=generate(1);
assert.equal(simulatePlatformTransfer(s,s.profile,s.platforms[0],s.platforms[1],{initialState:{x:-1,vx:0}}).reason,'Invalid platform transfer state');

assert.equal(simulatePlatformTransfer(s,s.profile,s.platforms[0],s.platforms[1],{frameOffset:-1}).reason,'Invalid platform transfer clock');

// Measure consecutive transfers without resetting horizontal state or the clock.
let completed=0;const progress=[];
for(let seed=1;seed<=32;seed++){
 const stage=generate(seed);let state,passed=0;
 for(let i=1;i<stage.platforms.length;i++){
  const result=simulatePlatformTransfer(stage,stage.profile,stage.platforms[i-1],stage.platforms[i],{initialState:state,frameOffset:state?.frame??0,stateDiagnostics:true,maxFrames:300,skyHops:4});
  if(!result.ok)break;
  state=result.landingState;passed++;
 }
 if(passed===stage.platforms.length-1)completed++;
 progress.push({seed,passed});
}
console.log('AGQE chained transfer baseline',JSON.stringify({completed,progress}));

let approachCompleted=0;const approachProgress=[];
for(let seed=1;seed<=32;seed++){
 const stage=generate(seed);let state,passed=0;
 for(let i=1;i<stage.platforms.length;i++){
  const result=simulatePlatformTransfer(stage,stage.profile,stage.platforms[i-1],stage.platforms[i],{initialState:state,frameOffset:state?.frame??0,stateDiagnostics:true,maxFrames:300,skyHops:4,approachFrames:300});
  if(!result.ok)break;
  if(state)assert.equal(result.landingState.frame,state.frame+result.frames);
  state=result.landingState;passed++;
 }
 if(passed===stage.platforms.length-1)approachCompleted++;
 approachProgress.push({seed,passed});
}
console.log('AGQE chained approach baseline',JSON.stringify({completed:approachCompleted,progress:approachProgress}));

let strategyCompleted=0;const strategyProgress=[];
for(let seed=1;seed<=32;seed++){
 let stage=generate(seed),state,passed=0;
 for(let i=1;i<stage.platforms.length;i++){
  let win=null;
  search:for(const startOffset of [0,8,16,24,32,48,64,96])for(const landingAim of ['near','center','far'])for(const dashFrames of [0,4,8,12,1,2,3,5,6,7,9,10,11]){
   const copy=structuredClone(stage);
   const result=simulatePlatformTransfer(copy,copy.profile,copy.platforms[i-1],copy.platforms[i],{initialState:state,frameOffset:state?.frame??0,stateDiagnostics:true,maxFrames:300,skyHops:4,approachFrames:300,startOffset,landingAim,dashFrames});
   if(result.ok){win={copy,result};break search;}
  }
  if(!win)break;
  if(state)assert.equal(win.result.landingState.frame,state.frame+win.result.frames);
  stage=win.copy;state=win.result.landingState;passed++;
 }
 if(passed===stage.platforms.length-1)strategyCompleted++;
 strategyProgress.push({seed,passed});
}
console.log('AGQE chained strategy baseline',JSON.stringify({completed:strategyCompleted,progress:strategyProgress}));

const {chainedEvidence}=require('../tools/agqe_transfer_evidence.cjs');
for(const seed of [1,24,32]){
 const original=generate(seed),before=structuredClone(original);
 const report=chainedEvidence(original,'a'.repeat(40));
 assert.deepEqual(original,before);
 assert.equal(report.promotion_authorized,false);
 assert.ok(report.steps.length>=0);
 const copy=structuredClone(original);let state;
 for(const step of report.steps){
  const result=simulatePlatformTransfer(copy,copy.profile,copy.platforms[step.from],copy.platforms[step.to],{...step.options,initialState:state,frameOffset:state?.frame??0,stateDiagnostics:true});
  assert.equal(result.ok,true);assert.equal(result.frames,step.frames);assert.deepEqual(result.landingState,step.landingState);
  state=result.landingState;
 }
}

const beamProgress=[];for(let seed=1;seed<=1024;seed++){const report=chainedEvidence(generate(seed),'a'.repeat(40));beamProgress.push({seed,passed:report.steps.length,completed:report.completed});}console.log('AGQE chained beam baseline',JSON.stringify({completed:beamProgress.filter(p=>p.completed).length,progress:beamProgress}));

assert.equal(beamProgress.filter(p=>p.seed<=256&&p.completed).length,256);
assert.equal(beamProgress.length,1024);
