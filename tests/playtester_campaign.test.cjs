'use strict';
const assert=require('node:assert/strict');
const {runCampaign}=require('../tools/platform_playtester.js');
const {campaignStageSeed,campaignStageTheme}=require('../generator.js');
const expected=Array.from({length:3},(_,stage)=>({stage,seed:campaignStageSeed(42,stage),
 theme:campaignStageTheme('forest',stage),heroClass:'strider',rootSeed:42,rootTheme:'forest',count:3}));
function fixture({stop=-1,wrong=-1,noFinal=false}={}){
 let stage=0,frame=0,advances=0,stops=0,inputs=[];
 const world={finish:500,length:600,platforms:[{x:0,y:62,w:200,h:20},{x:400,y:62,w:200,h:20}]};
 const adapter={
  stageIdentity:()=>({...expected[stage],...(stage===wrong?{seed:99}:{})}),
  observe:()=>({frame,checkpointIndex:0,deaths:0,finish:world.finish,length:world.length,
    hero:{x:10,y:20,vx:0,vy:0,w:28,h:42,onGround:true,supportIndex:0,support:world.platforms[0]},
    physics:{maxSpeed:5,accel:1,drag:.8,jump:10,gravity:.5},platforms:world.platforms,
    hazards:[],enemies:[],boss:{x:450,y:20,w:40,h:42,health:frame&&stage!==stop?0:3},
    won:frame>0&&stage!==stop}),
  applyInputs:keys=>{inputs=keys;},step:()=>frame++,
  finishIncomplete:()=>stops++,advanceStage:()=>{assert.equal(inputs.length,0);assert.ok(stage<2);advances++;stage++;frame=0;},
  campaignComplete:()=>!noFinal&&stage===2&&frame>0&&stage!==stop,
 };
 return {adapter,counts:()=>({advances,stops,inputs})};
}
const full=fixture();
const complete=runCampaign(full.adapter,expected,{maxFrames:6,stuckFrames:3});
assert.equal(complete.completed,true);assert.equal(complete.stages.length,3);
assert.deepEqual(full.counts(),{advances:2,stops:0,inputs:[]});
const partial=fixture({stop:1});
const incomplete=runCampaign(partial.adapter,expected,{maxFrames:6,stuckFrames:3});
assert.equal(incomplete.completed,false);assert.equal(incomplete.stages.length,2);
assert.equal(incomplete.stages[1].result.status,'STUCK');
assert.deepEqual(partial.counts(),{advances:1,stops:1,inputs:[]});
assert.throws(()=>runCampaign(fixture({wrong:1}).adapter,expected,{maxFrames:6,stuckFrames:3}),/Incorrect campaign stage/);
assert.throws(()=>runCampaign(fixture({noFinal:true}).adapter,expected,{maxFrames:6,stuckFrames:3}),/Missing final campaign/);
assert.throws(()=>runCampaign(fixture().adapter,expected.slice(0,2)),/Invalid campaign/);
console.log('PASS: sequential campaign advances only after actual stage completion, retains partial results and rejects identity mismatch');
