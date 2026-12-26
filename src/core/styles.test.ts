import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('preview stylesheet contains the opening layout and no application source',()=>{
  const css=readFileSync('src/styles.css','utf8');
  assert.doesNotMatch(css,/^\s*(import |export )/m);
  for(const selector of [':root','#app','#enter','#thought','#try-star','.reading']){
    assert.ok(css.includes(selector),selector);
  }
});
