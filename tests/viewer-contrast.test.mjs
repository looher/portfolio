import test from 'node:test';
import assert from 'node:assert/strict';
import { closeInk } from '../src/viewer-contrast.js';

test('the X changes contrast using pixels on its strokes',()=>{
  const pixels=new Uint8ClampedArray(12*12*4);
  assert.equal(closeInk(pixels),'white');
  pixels.fill(255);
  assert.equal(closeInk(pixels),'black');
  for(let y=0;y<12;y++)for(let x=0;x<12;x++){
    if(Math.abs(x-y)<=1 || Math.abs(x+y-11)<=1)pixels.fill(0,(y*12+x)*4,(y*12+x+1)*4);
  }
  assert.equal(closeInk(pixels),'white');
});
test('small variations near the threshold keep the existing ink',()=>{
  const mid=new Uint8ClampedArray(12*12*4).fill(117);
  assert.equal(closeInk(mid,'black'),'black');
  assert.equal(closeInk(mid,'white'),'white');
});
