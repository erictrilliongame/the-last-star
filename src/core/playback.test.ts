import assert from 'node:assert/strict';
import test from 'node:test';
import { PreviewPlayer } from './playback.js';
import { demoTime, DEADLINE_MS } from './clock.js';

test('the shared midnight is midnight in India', () => {
  assert.equal(DEADLINE_MS, Date.parse('2027-01-01T00:00:00+05:30'));
});
test('the full preview lasts sixty seconds plus the ending', () => {
  const p=new PreviewPlayer();
  p.start(60,100);
  assert.equal(p.read(100),60);
  assert.equal(p.read(50100),10);
  assert.equal(p.read(60100),0);
  assert.equal(p.read(79000),-8);
  p.toggle(80000);
  assert.equal(p.read(80000),60);
});
test('scrubbing while paused holds the frame until resume', () => {
  const p=new PreviewPlayer();
  p.start(25,0);
  p.toggle(5100);
  assert.equal(p.read(39000),19.9);
  p.seek(2,42000);
  assert.equal(p.read(56000),2);
  p.toggle(57000);
  assert.equal(p.read(59000),0);
  p.stop();
  assert.equal(p.active,false);
});

test('the demo can replay the finale after the original deadline',()=>{
  assert.equal(demoTime(DEADLINE_MS - 90_000),90_000);
  assert.ok(demoTime(DEADLINE_MS + 30_000)>60_000);
});
