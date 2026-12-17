const assert=require('node:assert/strict');
const {generate,checkRoutes,stepLedges,PROFILES,THEMES}=require('../generator.js');
for(const profile of Object.keys(PROFILES)){
 for(const theme of Object.keys(THEMES)){
  for(let seed=0;seed<1000;seed++){
   const stage=generate(seed,profile,theme);
   assert.ok(checkRoutes(stage),[seed,profile,theme].join('/'));
   assert.equal(stage.ledges.filter(p=>p.prize).length,3);
  }
 }
}
const stage=generate(42),p=stage.ledges[1];
stepLedges(stage.ledges,p);
assert.equal(p.timer,54);
for(let f=0;f<54;f++)stepLedges(stage.ledges,null);
assert.equal(p.timer,-150);
for(let f=0;f<150;f++)stepLedges(stage.ledges,null);
assert.equal(p.timer,0);
p.y=10;
assert.equal(checkRoutes(stage),false);
console.log('9000 stage layouts, collapse, recovery and broken route detection passed');
