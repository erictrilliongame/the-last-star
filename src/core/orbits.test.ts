import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SharedOrbits,arrivalPoint,orbitLimit,rotationSeconds,sharedPhase,toneOf,tones} from './orbits.js';
import {phrases,phraseAt,introLength} from './intro.js';
import {binaryOrbit} from './finale.js';
import {galaxyLook,profiles} from './galaxies.js';

test('piano cue sheet keeps each word within its own phrase',()=>{
  assert.deepEqual(phrases.flatMap(p=>p.lines),[
    'Some words are never spoken.', 'Some feelings are never shared.',
    'Before this year ends,', 'let the stars carry them away.',
  ]);
  assert.ok(introLength>=8&&introLength<=10);
  for(const [i,p] of phrases.entries()){
    assert.equal(p.cue.length,p.lines.join(' ').split(' ').length);
    assert.equal(phraseAt(p.start),i);
    assert.equal(phraseAt(p.end-.000001),i);
    assert.ok(p.cue.every((n,j)=>n>=p.start&&n<=p.end-1&&(j===0||n>p.cue[j-1])));
  }
  assert.equal(phraseAt(introLength),-1);
});

test('the shared sky includes only real, distinct stars outside the personal orbit',()=>{
  assert.equal(orbitLimit,8);
  for(const total of [0,1,2,3,4,5,6,7,8,9,10,32,50_000_000]){
    const field=new SharedOrbits(),seen=new Set<number>();
    for(let frame=0;frame<1200;frame++){
      const stars=field.sample(total,-800+frame*.1,.1,1,2);
      const ids=stars.map(s=>s.id);
      assert.ok(ids.length<=orbitLimit);
      assert.equal(new Set(ids).size,ids.length);
      for(const id of ids){
        assert.ok(Number.isInteger(id)&&id>2&&id<=total);
        seen.add(id);
      }
    }
    assert.ok(seen.size>=Math.min(8,Math.max(total-2,0)));
  }
});

test('waves wait for viewing time, stagger their entries and free space slowly',()=>{
  const field=new SharedOrbits();
  const initial=field.sample(8,-1000,0,8).map(s=>s.id);
  assert.equal(initial.length,5);
  for(let i=1;i<=50;i++)assert.deepEqual(field.sample(8,-1000+i,0,8).map(s=>s.id),initial);
  let last=0,waves=0,incoming=0,sawFade=false;
  for(let tick=1;tick<=1200;tick++){
    const stars=field.sample(8,-950+tick/10,.1,8);
    const n=stars.filter(s=>s.progress<1&&s.opacity>0).length;
    if(n&&!incoming){
      assert.equal(n,1);
      assert.ok(tick-last>=100&&tick-last<=150);
      last=tick;waves++;
    }
    if(tick===130)assert.equal(n,2);
    if(stars.some(s=>s.opacity>0&&s.opacity<1))sawFade=true;
    assert.ok(n<=2);
    incoming=n;
  }
  assert.ok(waves>=8&&sawFade);
});

test('new releases have priority even during a surge, and a companion can join at any time',()=>{
  const field=new SharedOrbits();
  const start=field.sample(12,-900,0,1).map(s=>s.id);
  assert.deepEqual(field.sample(50_000_000,-890,10,1).map(s=>s.id),start);
  const wave=field.sample(50_000_000,-888,2,1);
  assert.deepEqual(wave.slice(6).map(s=>s.id),[50_000_000,49_999_999]);
  assert.ok(!field.sample(50_000_000,-887,1,1,50_000_000).some(s=>s.id===50_000_000));
});

test('preview is repeatable, and the last minute and reduced motion have no flights',()=>{
  const field=new SharedOrbits();
  field.preview();
  assert.equal(field.sample(99,-500,1).filter(s=>s.progress<1).length,2);
  field.reset();
  assert.equal(field.sample(99,-500,1).filter(s=>s.progress<1).length,0);
  for(let i=0;i<30;i++)assert.ok(field.sample(99,0,1,0,0,true).every(s=>s.progress===1));
  assert.ok(field.sample(99,-100,11).some(s=>s.progress<1));
  const ids=field.sample(99,-60,1).map(s=>s.id);
  for(let i=0;i<60;i++){
    const stars=field.sample(100+i,-60+i,1);
    assert.deepEqual(stars.map(s=>s.id),ids);
    assert.ok(stars.every(s=>s.progress===1&&s.opacity===1));
  }
});

test('visitors start off screen and meet the moving target without a jump or stop',()=>{
  for(const side of [-1,1]){
    const at=(t:number)=>arrivalPoint(t,side,.25,400,800,150+40*t,300+20*t);
    assert.equal(at(0).x,side===1?420:-20);
    assert.deepEqual(at(1),{x:190,y:320});
    const prev=at(.99999);
    assert.ok(Math.abs((190-prev.x)*1e5-40)<.01);
    assert.ok(Math.abs((320-prev.y)*1e5-20)<.01);
  }
});

test('all twelve star tints are used and one shared revolution takes 36 seconds',()=>{
  assert.equal(tones.length,12);
  assert.equal(new Set(Array.from({length:120},(_,i)=>toneOf(i+1))).size,12);
  for(const t of [-999999.8,-85,-72,-60,-40]){
    const a=binaryOrbit(97,29,t);
    const b=binaryOrbit(29,97,t+rotationSeconds);
    assert.ok(Math.abs(Math.cos(a.phase)-Math.cos(b.phase))<1e-9);
    assert.equal(sharedPhase(29,t),a.phase);
  }
});

test('variation seeds span all eight source shapes, sixteen palettes and thousands of repeatable looks',()=>{
  const palettes=new Set<string>(),designs=new Set<string>();
  for(let seed=1;seed<=4096;seed++){
    const look=galaxyLook(seed%profiles.length,seed);
    assert.deepEqual(look,galaxyLook(seed%profiles.length,seed));
    assert.ok(look.arms>=3&&look.arms<=8&&look.hole>0&&look.depth>0);
    palettes.add(look.color);
    designs.add(JSON.stringify(look));
  }
  assert.equal(profiles.length,8);
  assert.equal(palettes.size,16);
  assert.equal(designs.size,4096);
});
