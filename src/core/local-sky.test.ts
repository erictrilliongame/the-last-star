import test from 'node:test';
import assert from 'node:assert/strict';
import {addStar,parseSky} from './local-sky.js';
import {numberOf,invitationURL,readInvite,type Star} from './sky.js';

test('the local catalogue stores only star metadata',()=>{
  const stars:Star[]=[];
  const first=addStar(stars,null);
  assert.equal(numberOf(first.id),'LS-001');
  assert.deepEqual(Object.keys(first).sort(),['id','invite','partner']);
  const restored=parseSky(JSON.stringify([{...first,words:'discard this'}]));
  assert.deepEqual(restored,stars);
  assert.deepEqual(parseSky('[null,{}]'),[]);
  assert.deepEqual(parseSky('[{"id":1,"partner":2,"invite":null}]'),[]);
});

test('a local invitation joins one pair and cannot be reused',()=>{
  const stars:Star[]=[];
  const first=addStar(stars,null);
  const url=new URL(invitationURL('http://localhost:3000',first.invite!,first.id));
  const token=readInvite(url.hash);
  assert.equal(token,first.invite);
  assert.equal(addStar(stars,token).partner,1);
  assert.equal(first.partner,2);
  assert.equal(addStar(stars,token).partner,null);
  assert.deepEqual(parseSky(JSON.stringify(stars)),stars);
  assert.equal(numberOf(1000),'LS-1000');
});
