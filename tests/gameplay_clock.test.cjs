'use strict';
const assert=require('node:assert/strict');
const {createFixedClock,portalBounds,touchesPortal,generate,PROFILES,THEMES}=require('../generator.js');
for(const hz of [30,60,75,120,144,240]){
 let steps=0;const clock=createFixedClock(()=>steps++);
 for(let i=0;i<=hz*10;i++)clock.tick(i*1000/hz);
 assert.equal(steps,600,'10 seconds at '+hz+' Hz');
 clock.reset();clock.tick(20000);assert.equal(steps,600);
 clock.tick(30000);assert.equal(steps,606,'bounded catch-up');
}
for(const profile of Object.keys(PROFILES))for(const theme of Object.keys(THEMES))for(let seed=0;seed<150;seed++){
 const stage=generate(seed,profile,theme),p=portalBounds(stage);
 const hero={x:p.x-10,y:p.y+20,w:28,h:42};
 assert.equal(touchesPortal(stage,hero),true);
 assert.equal(touchesPortal(stage,{...hero,y:p.y-43}),false);
 assert.equal(touchesPortal(stage,{...hero,y:p.y+p.h}),false);
 assert.equal(touchesPortal(stage,{...hero,x:p.x-29}),false);
 assert.equal(touchesPortal(stage,{...hero,x:p.x+p.w}),false);
}
console.log('PASS: fixed simulation clock and 1350 seeded portal checks');
