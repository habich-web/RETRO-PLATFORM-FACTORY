'use strict';
const assert=require('node:assert/strict');
const {createPolicy,observation}=require('../tools/platform_playtester.js');
const {heroLoadout,airborneJump}=require('../generator.js');
const source={x:0,y:100,w:100,h:20},target={x:160,y:45,w:160,h:20};
const physics={maxSpeed:5,accel:1,drag:.8,jump:10,gravity:.5};
const boss={x:950,y:50,w:40,h:42,health:3,hitCooldown:0,defeated:false};
const world={platforms:[source,target,{x:900,y:100,w:200,h:20}],hazards:[],enemies:[],boss,finish:1050,length:1200};
function hero(id){
 return {...heroLoadout(id),x:75,y:58,w:28,h:42,vx:4,vy:0,onGround:true,jumpHeld:false,
         dashCooldown:0,dashFrames:0,coyoteFrames:0,support:source};
}
function airDecision(id,overrides={}){
 const ai=createPolicy(), h=hero(id);
 assert.ok(ai(observation(h,world,0,false,0,0,physics)).includes('Space'));
 Object.assign(h,{x:175,y:8,vy:2,onGround:false,support:null},overrides);
 return {input:ai(observation(h,world,20,false,0,0,physics)),h};
}
const rescue=airDecision('skybound');
assert.ok(rescue.input.includes('Space'),'Available second jump rescues a missed landing');
assert.equal(rescue.h.airJumps,0,'Policy cannot spend or mutate the actual ability');
assert.equal(airborneJump(rescue.h,rescue.input.includes('Space'),physics.jump),true);
assert.equal(rescue.h.airJumps,1);
assert.ok(rescue.h.vy<0);
for(const id of ['strider','bulwark'])assert.ok(!airDecision(id).input.includes('Space'),id);
for(const overrides of [{airJumps:1},{airJumps:-1},{maxAirJumps:NaN},{jumpHeld:true},
                        {coyoteFrames:2},{vy:-2},{y:-2},{y:150},{x:105}]){
 assert.ok(!airDecision('skybound',overrides).input.includes('Space'),JSON.stringify(overrides));
}
console.log('PASS: late Skybound jump uses real input and engine ability; no wasted or unsupported jumps');
