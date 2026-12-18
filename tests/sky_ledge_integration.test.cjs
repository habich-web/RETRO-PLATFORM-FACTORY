'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const P=require('../generator.js');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
for(const profile of Object.keys(P.PROFILES))for(const theme of Object.keys(P.THEMES))for(const seed of [1,42,123456,4294967295]){
 const stage=P.generate(seed,profile,theme);
 assert.ok(P.validateStage(stage).ok,'Base stage validation must remain green');
 assert.ok(Array.isArray(stage.skyLedges)&&stage.skyLedges.length>=6,'Sky ledges generated');
 assert.deepEqual(stage.skyLedges,P.skyRoutes(seed,stage.platforms),'Sky ledges deterministic');
 assert.ok(stage.skyLedges.every(p=>p.w>=28&&p.h>0&&Number.isFinite(p.x)&&Number.isFinite(p.y)));
 assert.ok(stage.skyLedges.some(p=>p.fragile),'At least one fragile ledge');
 const ledge=stage.skyLedges.find(p=>p.fragile);
 const hero={x:ledge.x+10,y:ledge.y-42,w:28,h:42,vy:0,onGround:false,support:null};
 assert.equal(P.landOnPlatforms(hero,hero.y-2,[...stage.platforms,...stage.movingPlatforms,...stage.skyLedges]),ledge,'Sky ledge supports player');
 P.stepLedges(stage.skyLedges,hero.support);
 assert.ok(ledge.timer>0,'Fragile ledge starts countdown');
 for(let i=0;i<60;i++)P.stepLedges(stage.skyLedges,null);
 assert.ok(ledge.timer<0,'Fragile ledge disappears');
 for(let i=0;i<160;i++)P.stepLedges(stage.skyLedges,null);
 assert.equal(ledge.timer,0,'Fragile ledge returns');
}
assert.match(html,/PlatformFactory\\.stepLedges\\(world\\.skyLedges,hero\\.support\\)/,'Game loop advances fragile ledges');
assert.match(html,/world\\.skyLedges\\.filter\\(p=>p\\.timer>=0\\)/,'Collision excludes disappeared ledges');
assert.match(html,/for\\(const p of world\\.skyLedges\\)/,'Renderer draws sky ledges');
console.log('Sky ledge integration: generated, deterministic, collision, collapse, respawn and browser wiring verified');
