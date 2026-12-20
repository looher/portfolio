import test from 'node:test';
import assert from 'node:assert/strict';
import { trackViewport } from '../src/visual-viewport.js';

test('rubber-band offsets do not move the header, pinch zoom still tracks panning',t=>{
  const view=Object.assign(new EventTarget(),{width:390,height:844,scale:1,offsetLeft:0,offsetTop:0});
  const properties=new Map();
  let magnified=false;
  const root={
    toggleAttribute:(key,on)=>{if(key==='data-magnified') magnified=on;},
    style:{getPropertyValue:key=>properties.get(key),setProperty:(k,v)=>properties.set(k,v)}
  };
  const previousWindow=globalThis.window,previousDocument=globalThis.document;
  globalThis.window=Object.assign(new EventTarget(),{visualViewport:view});
  globalThis.document={documentElement:root};
  const cleanup=trackViewport();
  t.after(()=>{cleanup();globalThis.window=previousWindow;globalThis.document=previousDocument;});
  const change=(scale,offsetTop,offsetLeft=0)=>{
    Object.assign(view,{scale,offsetTop,offsetLeft});
    view.dispatchEvent(new Event('scroll'));
    return [magnified,properties.get('--visible-x'),properties.get('--visible-y')];
  };
  for(const dy of [0,42,120,-24])assert.deepEqual(change(1,dy,2),[false,'0px','0px']);
  assert.deepEqual(change(2,64,28),[true,'28px','64px']);
  assert.equal(properties.get('--bar-scale'),'0.5');
  assert.deepEqual(change(1,20),[false,'0px','0px']);
});
