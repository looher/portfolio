import test from 'node:test';
import assert from 'node:assert/strict';
import { zoomStep,boundedView } from '../src/viewer-zoom.js';

test('buttons step from arbitrary pinch percentages and stop at both limits',()=>{
  assert.equal(zoomStep(100,1),125);
  assert.equal(zoomStep(100,-1),75);
  assert.equal(zoomStep(147,1),150);
  assert.equal(zoomStep(147,-1),125);
  assert.equal(zoomStep(400,1),400);
  assert.equal(zoomStep(50,-1),50);
});
test('panning stays within image edges after resizing, and fit always recentres',()=>{
  assert.deepEqual(boundedView({percent:400,x:480,y:460},286,718,286,400),{percent:400,x:429,y:441});
  assert.deepEqual(boundedView({percent:125,x:-90,y:120},286,718,286,400),{percent:125,x:-35.75,y:0});
  assert.deepEqual(boundedView({percent:100,x:80,y:-120},800,600,400,600),{percent:100,x:0,y:0});
  assert.deepEqual(boundedView({percent:50,x:50,y:-60},800,600,400,600),{percent:50,x:0,y:0});
});

test('full-viewport bounds keep art underneath the rails even at the end of a drag',()=>{
  assert.deepEqual(boundedView({percent:400,x:999,y:999},390,844,286,400),{percent:400,x:377,y:378});
  const phone=boundedView({percent:158,x:-999,y:300},402,754,298,417);
  assert.ok(Math.abs(phone.x+34.42)<.001);
  assert.equal(phone.y,0);
  assert.equal(boundedView({percent:400,x:999,y:0},1470,750,437.578125,637.5).x,140.15625);
  assert.deepEqual(boundedView({percent:200,x:0,y:-999},844,390,240,334,0,20),{percent:200,x:0,y:-119});
});
