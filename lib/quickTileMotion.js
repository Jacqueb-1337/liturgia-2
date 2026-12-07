'use strict';
// Same semi-implicit 360/35 spring and substeps as Stream deviceCards.
function expandTile(tile,grid,content,{reduced=false,onClose=()=>{},onFrame=()=>{}}={}){
 const w=tile.offsetWidth,h=tile.offsetHeight,baseHeight=grid.clientHeight,x=tile.offsetLeft-grid.scrollLeft,y=tile.offsetTop-grid.scrollTop,baseWidth=grid.clientWidth,scrollTop=grid.scrollTop;const clamp=n=>Math.max(0,Math.min(1,n));
 const slot=document.createElement('div');slot.className='quick-tile-slot';
 const face=document.createElement('div');face.className='quick-tile-face';while(tile.firstChild)face.append(tile.firstChild);
 // Promote the existing tile, not a clone, into the grid overlay.
 const card=tile;card.classList.add('quick-module');tile.before(slot);card.append(face,content);
 grid.classList.add('quick-grid-expanded');grid.style.gridTemplateColumns='repeat(3,'+w+'px)';grid.style.gridAutoRows=h+'px';grid.append(card);grid.scrollTop=0;for(const child of grid.children)if(child!==card)child.inert=true;
 let p=0,v=0,goal=1,raf=0,fallback=0,last=performance.now(),dead=false;
 function paint(){
  const q=clamp(p),maxHeight=Math.max(baseHeight,innerHeight-56);
  const targetHeight=Math.min(maxHeight,Math.max(baseHeight,Array.from(content.children).reduce((n,el)=>n+el.offsetHeight,16)+Math.max(0,content.children.length-1)*4));
  grid.style.height=(baseHeight+(targetHeight-baseHeight)*q)+'px';
  grid.style.setProperty("--tile-progress",String(q));onFrame(q);
  Object.assign(card.style,{left:x*(1-q)+'px',top:y*(1-q)+'px',width:w+(grid.clientWidth-w)*q+'px',height:h+(grid.clientHeight-h)*q+'px',borderRadius:12-4*q+'px'});
  const r=card.getBoundingClientRect(),b=(face.querySelector(".quick-icon")||face).getBoundingClientRect();
  const top=Math.max(0,b.top-r.top),left=Math.max(0,b.left-r.left),right=Math.max(0,r.right-b.right),bottom=Math.max(0,r.bottom-b.bottom);
  content.style.clipPath='inset('+top*(1-q)+'px '+right*(1-q)+'px '+bottom*(1-q)+'px '+left*(1-q)+'px round '+(17-5*q)+'px)';
  face.style.width=w+'px';face.style.height=h+'px';face.style.opacity=String(1-q);face.inert=true;content.style.opacity=String(clamp((q-.12)/.55));
 }
 function finish(){raf=0;p=goal;v=0;paint();if(!goal){dead=true;grid.style.height='';grid.style.gridTemplateColumns='';grid.style.gridAutoRows='';grid.classList.remove('quick-grid-expanded');grid.style.removeProperty('--tile-progress');slot.replaceWith(tile);grid.scrollTop=scrollTop;card.classList.remove('quick-module');card.replaceChildren(...face.children);for(const k of ['left','top','width','height','borderRadius'])card.style[k]='';for(const child of grid.children)child.inert=false;onClose();}}
 function cancelFrame(){if(raf)cancelAnimationFrame(raf);clearTimeout(fallback);raf=0;fallback=0;}
 function schedule(){let fired=false;const frame=now=>{if(fired||dead)return;fired=true;cancelFrame();tick(now);};raf=requestAnimationFrame(frame);fallback=setTimeout(()=>frame(performance.now()),25);}
 function tick(now){const dt=Math.max(.001,Math.min(.04,(now-last)/1000));last=now;const n=Math.ceil(dt/.012),step=dt/n;for(let i=0;i<n;i++){v+=((goal-p)*360-v*35)*step;p+=v*step;}paint();if(Math.abs(goal-p)<.001&&Math.abs(v)<.01)finish();else schedule();}
 function run(next){if(dead)return;goal=next;content.inert=!next;if(reduced||document.hidden){cancelFrame();finish();return;}if(!raf&&!fallback){last=performance.now();schedule();}}
 paint();run(1);
 return {close:()=>run(0),destroy:()=>{cancelFrame();dead=true;},content};
}
module.exports={expandTile};
