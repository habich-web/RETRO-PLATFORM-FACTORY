const assert=require('node:assert/strict');
const {runAttempt}=require('../tools/platform_playtester.js');
let frame=0,cleared=false;
const adapter={observe:()=>({frame,checkpointIndex:0,deaths:0,finish:500,length:600,hero:{x:10,y:20,vx:0,vy:0,w:28,h:42,onGround:true,supportIndex:0,support:{x:0,y:62,w:200,h:20}},physics:{maxSpeed:5,accel:1,drag:.8,jump:10,gravity:.5},platforms:[{x:0,y:62,w:200,h:20},{x:400,y:62,w:200,h:20}],hazards:[],enemies:[],boss:{x:450,y:20,w:40,h:42,health:3}}),applyInputs:()=>{},step:()=>frame++,finishIncomplete:()=>{cleared=true}};
const result=runAttempt(adapter,{maxFrames:10,stuckFrames:3});
assert.equal(result.status,'STUCK');
assert.equal(result.diagnostics.framesWithoutProgress,3);
assert.equal(result.diagnostics.hero.supportIndex,0);
assert.equal(result.diagnostics.boss.health,3);
assert.equal(cleared,true);

const {createPolicy}=require('../tools/platform_playtester.js');
const policy=createPolicy();
const obs=adapter.observe();
policy({...obs,frame:0});
assert.ok(policy({...obs,frame:121}).includes('ArrowRight'));
assert.ok(policy({...obs,frame:122}).includes('Space'));
