import assert from 'node:assert/strict';
import test from 'node:test';
import {approachCamera,flightPoint,paths,wordPoint,wordStyles,wordsOf,wordTiming} from './flight.js';
import {dragAzimuth,dragElevation,elevation,galaxyLook,limitElevation,minElevation,orbitPoint,profiles,sink,travel,views} from './galaxies.js';
import {fonts} from './fonts.js';
import {music,effects} from './sounds.js';
import {existsSync,readFileSync} from 'node:fs';

test('release preserves contractions, punctuation, emoji and line breaks',()=>{
  const sentence='   “I’m here.”  \nDon’t   rush…   👩‍🚀  ';
  const pieces=wordsOf(sentence).map(w=>sentence.slice(w.start,w.end));
  assert.deepEqual(pieces,['“I’m','here.”','Don’t','rush…','👩‍🚀']);
  assert.deepEqual(wordsOf(' \n  '),[]);
  assert.deepEqual(wordsOf('s'.repeat(500)),[{start:0,end:500}]);
});

test('recede starts from the end, ripple moves from the center and all stars arrive',()=>{
  const delays=(style:number)=>Array.from({length:5},(_,i)=>wordTiming(style,i,5).delay);
  assert.deepEqual(delays(0),delays(1).reverse());
  assert.equal(delays(3)[2],0);
  assert.equal(delays(3)[0],delays(3)[4]);
  for(const style of wordStyles.keys())for(const count of [1,2,5,250]){
    for(let i=0;i<count;i++){
      const {gather,delay,order}=wordTiming(style,i,count);
      assert.ok(gather<3&&delay+.8<gather&&delay>=0);
      assert.deepEqual(wordPoint(style,0,order,121,105,720),{x:121,y:105});
      const end=wordPoint(style,1,order,121,105,720);
      assert.ok(Math.hypot(end.x,end.y)<1e-7);
    }
  }
});

test('every path leaves from the same point, stays on screen and settles at the original camera',()=>{
  const mid=new Set<string>();
  for(const path of paths.keys()){
    const start=flightPoint(path,0,0);
    assert.deepEqual(start,{x:.5,y:.5,launch:0,join:0});
    for(let i=0;i<=580;i++){
      const s=i/100,t=travel(s+.95),p=flightPoint(path,s,t);
      const cam=approachCamera(path,t);
      assert.ok(p.x>.1&&p.x<.9&&p.y>.15&&p.y<.85);
      assert.ok(cam.distance>=.97&&cam.distance<=3.5);
      assert.ok(p.join>=0&&p.join<=1);
      if(i===248)mid.add(JSON.stringify(p));
    }
    assert.equal(flightPoint(path,5.79,1).join,1);
    assert.deepEqual(approachCamera(path,1),{turn:0,lift:0,distance:1});
  }
  assert.equal(mid.size,paths.length);
});

test('horizontal drags orbit in either direction and stay continuous across full turns',()=>{
  for(const height of [320,844,1080,2160]){
    const right=dragAzimuth(0,height/4,height);
    const left=dragAzimuth(0,-height/4,height);
    assert.ok(right<0&&left>0);
    assert.equal(dragAzimuth(right,-height/4,height),0);
    const turn=dragAzimuth(0,height,height);
    assert.ok(Math.abs(turn+2*Math.PI)<1e-12);
    assert.ok(dragAzimuth(turn,1,height)<turn);
    assert.equal(dragAzimuth(left,0,height),left);
  }
});

test('a long swipe stops at the floor and reverses immediately on all screen sizes',()=>{
  for(const height of [320,844,1080,2160]){
    const bottom=dragElevation(elevation(0),-10*height,height);
    assert.equal(bottom,minElevation);
    assert.equal(dragElevation(bottom,-height,height),bottom);
    assert.ok(dragElevation(bottom,1,height)>bottom);
    const top=dragElevation(bottom,10*height,height);
    assert.ok(top>1.56&&top<Math.PI/2);
  }
});

test('all Surprise angles and flight paths stay above the disk',()=>{
  for(const view of views.keys())for(const path of paths.keys()){
    const base=elevation(view);
    assert.equal(limitElevation(base),base);
    for(let i=0;i<=100;i++){
      const angle=limitElevation(base+approachCamera(path,i/100).lift);
      assert.ok(angle>=Math.PI/15&&angle<Math.PI/2);
    }
  }
});

test('the eight randomized surfaces keep the released star finite throughout infall',()=>{
  for(const index of profiles.keys())for(const seed of [0,55,34199673]){
    const look=galaxyLook(index,seed);
    assert.deepEqual(look,galaxyLook(index,seed));
    let last=0;
    for(let i=0;i<190;i++){
      const fall=sink(18-i/10);
      assert.ok(fall>=last&&fall<=1);
      last=fall;
      const p=orbitPoint(look,i/20,4.42,fall,i/10);
      assert.ok([p.x,p.y,p.z].every(Number.isFinite));
    }
  }
});

test('the UI bundles its typefaces, audio and credits locally',()=>{
  const credits=readFileSync('public/licenses/audio.txt','utf8');
  for(const font of fonts){
    assert.ok(existsSync('public/licenses/'+font.file+'.txt'));
    const ext=font.file==='dudu-calligraphy'?'.ttf':'-latin-400-normal.woff2';
    assert.ok(existsSync('public/type/'+font.file+ext));
  }
  const cues=['gravity','infall','buttonsound','countdown','passage','drift'];
  for(const id of [...cues,...music.map(s=>s.id),...effects.map(s=>s.id)]){
    assert.ok(existsSync('public/audio/'+id+'.mp3'));
    assert.ok(credits.includes(id+'.mp3'));
  }
});
