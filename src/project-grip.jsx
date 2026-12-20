import React, {useLayoutEffect, useRef} from 'react';
import {GripVertical} from 'lucide-react';

const number = index => String(index+1).padStart(2,'0');

export function ProjectGrip({items,index,title,move}) {
  const active = useRef(null);
  // A new draft or a tab switch invalidates the drag's original indices.
  useLayoutEffect(() => () => active.current?.cancel(),[items]);

  function place(button,target) {
    if(target===index || target<0 || target>=items.length)return;
    move(target-index);
    requestAnimationFrame(() => {
      button.focus({preventScroll:true});
      button.scrollIntoView({block:'nearest'});
    });
  }
  function begin(event) {
    if(!event.isPrimary || event.button!==0 || items.length<2 || active.current)return;
    const {currentTarget:button,pointerId,clientY:origin}=event;
    const row=button.closest('.edit-record');
    const rows=[...row.parentElement.querySelectorAll(':scope > .edit-record')];
    const side=row.closest('.workspace-side');
    const tabs=side.querySelector('[data-slot=tabs-list]');
    const scroll=side.scrollHeight>side.clientHeight+1 ? side : document.scrollingElement;
    let y=origin, target=index, marker, badge, frame, last=0, edgeSince=0, direction=0;
    button.setPointerCapture(pointerId);

    function position() {
      const rect=side.getBoundingClientRect();
      const top=Math.max(0,rect.top,tabs.getBoundingClientRect().bottom);
      const bottom=Math.min(innerHeight,rect.bottom);
      // The source remains in the layout but does not occupy a destination slot.
      target=0;
      for(const other of rows){
        if(other===row)continue;
        const box=other.getBoundingClientRect();
        if(y<box.top+box.height/2)break;
        target++;
      }
      if(marker!==rows[target]){
        if(marker)delete marker.dataset.drop;
        marker=rows[target];
        if(target!==index)marker.dataset.drop=target<index?'before':'after';
        badge.textContent=number(index)+' → '+number(target)+'　'+title;
      }
      badge.style.left=(rect.left+14)+'px';
      badge.style.width=(rect.width-28)+'px';
      badge.style.top=Math.max(top,Math.min(bottom-38,y+(y>bottom-64?-48:16)))+'px';
      const edge=Math.max(1,Math.min(64,(bottom-top)/4));
      return Math.max(-1,Math.min(1,(Math.max(0,y-bottom+edge)-Math.max(0,top+edge-y))/edge));
    }
    function tick(time) {
      const speed=position();
      // Let a quick drop at the edge settle before starting to scroll.
      if(direction!==Math.sign(speed)){
        direction=Math.sign(speed);
        edgeSince=time;
      }
      if(direction && time-edgeSince>150){
        const ramp=Math.min(1,(time-edgeSince-150)/200);
        scroll.scrollTop+=direction*Math.ceil(Math.abs(speed)*ramp*Math.min(32,time-last));
      }
      last=time;
      frame=requestAnimationFrame(tick);
    }
    function update(e) {
      y=e.clientY;
      if(!badge && Math.abs(y-origin)>=4){
        row.classList.add('sorting');
        badge=document.createElement('div');
        badge.className='project-drag-label';
        badge.setAttribute('aria-hidden','true');
        document.body.append(badge);
        frame=requestAnimationFrame(tick);
      }
    }
    function finish(commit) {
      if(!active.current)return;
      active.current=null;
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown',escape);
      window.removeEventListener('blur',cancel);
      if(button.hasPointerCapture(pointerId))button.releasePointerCapture(pointerId);
      if(!badge)return;
      if(commit)position();
      if(marker)delete marker.dataset.drop;
      row.classList.remove('sorting');
      badge.remove();
      if(commit)place(button,target);
    }
    const cancel=()=>finish(false);
    const escape=e=>{if(e.key==='Escape')cancel()};
    window.addEventListener('keydown',escape);
    window.addEventListener('blur',cancel);
    active.current={cancel,update,release:e=>{
      update(e);
      const {left,right}=side.getBoundingClientRect();
      finish(e.clientX>=left && e.clientX<=right);
    }};
  }
  return <button className="project-grip" type="button" title="拖動排序 · 方向鍵微調 · Home / End 移至首尾"
    aria-label={'拖動排序，第'+(index+1)+'件，'+title}
    onPointerDown={begin} onPointerMove={e=>active.current?.update(e)}
    onPointerUp={e=>active.current?.release(e)} onLostPointerCapture={()=>active.current?.cancel()}
    onPointerCancel={()=>active.current?.cancel()}
    onKeyDown={e=>{
      const target={ArrowUp:index-1,ArrowDown:index+1,Home:0,End:items.length-1}[e.key];
      if(!Number.isInteger(target) || active.current)return;
      e.preventDefault();
      place(e.currentTarget,target);
    }}>
    <GripVertical size={16}/>{number(index)}
  </button>;
}
