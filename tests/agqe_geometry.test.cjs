'use strict';
const assert=require('node:assert/strict');
const {generate}=require('../generator.js');
const {snapshot}=require('../tools/agqe_geometry.cjs');
const stage=generate(12345),rev='a'.repeat(40),before=JSON.stringify(stage);
const result=snapshot(stage,rev);
assert.equal(result.geometry.platforms[0].y,-stage.platforms[0].y);
assert.equal(result.geometry.platforms[0].right,stage.platforms[0].x+stage.platforms[0].w);
assert.equal(result.seed,stage.seed);
assert.equal(result.moving_platform_count,stage.movingPlatforms.length);
assert.equal(result.status,'NOT_VERIFIED');
assert.equal(result.promotion_authorized,false);
assert.equal(JSON.stringify(stage),before);
assert.deepEqual(snapshot(stage,rev),result);
assert.throws(()=>snapshot(stage,'main'));
assert.throws(()=>snapshot({...stage,platforms:[{x:NaN},stage.platforms[1]]},rev));
console.log('AGQE geometry evidence checks passed');

assert.equal(result.moving_platforms.length,stage.movingPlatforms.length);
for(const [i,m] of stage.movingPlatforms.entries()){
 const evidence=result.moving_platforms[i];
 assert.equal(evidence.origin_left,m.originX);
 assert.equal(evidence.range,m.range);
 assert.equal(evidence.phase,m.phase);
 assert.equal(evidence.speed,m.speed);
 assert.equal(evidence.y,-m.y);
}
assert.throws(()=>snapshot({...stage,movingPlatforms:[{...stage.movingPlatforms[0],range:-1}]},rev));
