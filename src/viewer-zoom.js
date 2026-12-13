import { useCallback, useLayoutEffect, useRef, useState } from 'react';

// 100% is the fitted image. Offsets are screen pixels relative to the stage centre.
const levels = [50,75,100,125,150,200,250,300,400];
const fit = { percent:100, x:0, y:0 };
const clamp = (x,min,max) => Math.min(max, Math.max(min,x));

export function zoomStep(percent, direction) {
  return direction>0 ? levels.find(n=>n>percent) ?? levels.at(-1)
    : levels.findLast(n=>n<percent) ?? levels[0];
}

// The fitted size is measured inside the rails. The only crop and pan
// boundaries are the edges of the whole viewer, including the control area.
export function boundedView(view,width,height,imageWidth,imageHeight,offsetX=0,offsetY=0) {
  const percent = clamp(Math.round(view.percent),levels[0],levels.at(-1));
  function pan(value,available,imageSize,offset){
    if(percent<=100)return 0;
    const excess=(imageSize*percent/100-available)/2;
    // On short landscape screens the image starts slightly above centre.
    if(excess<=0)return clamp(0,offset+excess,offset-excess);
    return clamp(value,offset-excess,offset+excess);
  }
  return {percent,x:pan(view.x,width,imageWidth,offsetX),y:pan(view.y,height,imageHeight,offsetY)};
}

function point(event) {
  return {x:event.clientX,y:event.clientY};
}

function pair(points) {
  const [a,b]=points.values();
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
}

export function useViewerZoom(open,step,close) {
  const [stage,setStage]=useState(null);
  const points=useRef(new Map());
  const gesture=useRef(null);
  const [view,setView]=useState(fit);
  const [dragging,setDragging]=useState(false);
  const bound=useCallback(next=>{
    const image=stage?.querySelector('img');
    if(!image)return fit;
    const viewport=stage.parentElement.getBoundingClientRect();
    const area=stage.getBoundingClientRect();
    const dx=(viewport.left+viewport.right-area.left-area.right)/2;
    const dy=(viewport.top+viewport.bottom-area.top-area.bottom)/2;
    // offsetWidth rounds the fit to an integer; at 400% that can leave
    // a visible gap at the edge of the screen after a drag.
    const size=getComputedStyle(image);
    return boundedView(next,viewport.width,viewport.height,parseFloat(size.width),parseFloat(size.height),dx,dy);
  },[stage]);
  const reset=()=>{
    gesture.current=null;
    points.current.clear();
    setDragging(false);
    setView(fit);
  };
  const zoom=direction=>setView(old=>{
    const percent=zoomStep(old.percent,direction);
    return bound({percent,x:old.x*percent/old.percent,y:old.y*percent/old.percent});
  });

  useLayoutEffect(()=>{
    // Radix mounts its portal after the open state changes. Observe the
    // mounted node so a rotation can never retain off-screen offsets.
    if (!open || !stage) return;
    const observer=new ResizeObserver(()=>setView(previous=>{
      const next=bound(previous);
      return previous.x===next.x && previous.y===next.y ? previous : next;
    }));
    observer.observe(stage);
    observer.observe(stage.parentElement);
    return ()=>observer.disconnect();
  },[open,stage,bound]);

  function down(e) {
    if(e.button!==0 || points.current.size>=2)return;
    const box=e.currentTarget;
    box.setPointerCapture(e.pointerId);
    points.current.set(e.pointerId,point(e));
    if(points.current.size===1) {
      gesture.current={...point(e),view,background:e.target===box};
    } else {
      const rect=box.getBoundingClientRect();
      const centre=pair(points.current);
      gesture.current={...centre,view,pinch:true,cx:rect.left+rect.width/2,cy:rect.top+rect.height/2};
    }
    setDragging(true);
  }
  function move(e) {
    const g=gesture.current;
    if(!g || !points.current.has(e.pointerId))return;
    points.current.set(e.pointerId,point(e));
    if(g.pinch) {
      const centre=pair(points.current);
      const percent=clamp(Math.round(g.view.percent*centre.distance/g.distance),levels[0],levels.at(-1));
      const ratio=percent/g.view.percent;
      // Keep the point between both fingers stationary as they spread.
      setView(bound({percent,x:centre.x-g.cx-(g.x-g.cx-g.view.x)*ratio,
        y:centre.y-g.cy-(g.y-g.cy-g.view.y)*ratio}));
    } else if(g.view.percent>100) {
      setView(bound({percent:g.view.percent,x:g.view.x+e.clientX-g.x,y:g.view.y+e.clientY-g.y}));
    }
  }
  function end(e) {
    const g=gesture.current;
    if(!g || !points.current.delete(e.pointerId))return;
    if(points.current.size) {
      gesture.current={...points.current.values().next().value,view,afterPinch:true};
      return;
    }
    gesture.current=null;
    setDragging(false);
    if(e.type!=='pointerup'||g.afterPinch||g.pinch)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(g.background && Math.hypot(dx,dy)<5)close();
    else if(g.view.percent<=100 && e.pointerType!=='mouse' && Math.abs(dx)>45 && Math.abs(dx)>1.4*Math.abs(dy))step(dx>0?-1:1);
  }

  return {view,reset,zoom,dragging,stage,stageProps:{ref:setStage,onPointerDown:down,onPointerMove:move,
    onPointerUp:end,onPointerCancel:end,onLostPointerCapture:end}};
}
