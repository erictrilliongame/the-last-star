import test from 'node:test';
import assert from 'node:assert/strict';
import {galaxyPixelRatio,GalaxyQuality} from './galaxy-quality.js';

test('a steady 30, 60 or 120 Hz clock preserves the whole disk',()=>{
  for(const hz of [30,60,120]){
    const quality=new GalaxyQuality();
    for(let frame=0;frame<hz*90;frame++){
      const ms=frame%500===0?280:1000/hz+Math.sin(frame)*1.3;
      assert.equal(quality.sample(ms),1);
    }
  }
});

test('only sustained stalls trim particle density, and healthy delivery restores it',()=>{
  const quality=new GalaxyQuality();
  for(let i=0;i<25;i++)assert.equal(quality.sample(48),1);
  for(let i=0;i<300;i++){
    const before=quality.density;
    const density=quality.sample(i%2?16.67:33.33);
    assert.ok(Math.abs(density-before)<.012);
  }
  assert.ok(quality.density>=.6&&quality.density<.61);
  for(let i=0;i<900;i++)quality.sample(1000/60);
  assert.equal(quality.density,1);
});

test('the screen budget keeps fine streaks on phones and bounds 4K texture memory',()=>{
  assert.equal(galaxyPixelRatio(390,844,3),2);
  assert.equal(galaxyPixelRatio(844,390,3),2);
  assert.equal(galaxyPixelRatio(1440,900,2)>1.5,true);
  assert.equal(galaxyPixelRatio(1920,1080,1),1);
  const ratio=galaxyPixelRatio(3840,2160,2);
  assert.ok(3840*ratio<=3072&&3840*2160*ratio**2<=3_800_001);
  assert.ok(galaxyPixelRatio(390,844,3,true)<=1.25);
});
