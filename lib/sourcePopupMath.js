// Motion model independently expressed in JS from prism_ui popup.dart and motion.dart.
'use strict';
(function(root){
 const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v)),mix=(a,b,t)=>a+(b-a)*t;
 const spring=(t,k,z)=>{const w=Math.sqrt(k),d=w*Math.sqrt(1-z*z);return 1-Math.exp(-z*w*t)*(Math.cos(d*t)+z*w/d*Math.sin(d*t));};
 const pulse=(t,peak,n)=>t<=0?0:(t/peak)**n*Math.exp(n*(1-t/peak));
 function bezier(x,x1,y1,x2,y2){let lo=0,hi=1;const b=(u,a,c)=>3*(1-u)**2*u*a+3*(1-u)*u*u*c+u**3;for(let i=0;i<16;i++){const m=(lo+hi)/2;if(b(m,x1,x2)<x)lo=m;else hi=m;}return x<=0?0:x>=1?1:b((lo+hi)/2,y1,y2);}
 const easeIn=x=>bezier(clamp(x),.42,0,1,1),easeOut=x=>bezier(clamp(x),0,0,.58,1),easeBoth=x=>bezier(clamp(x),.42,0,.58,1);
 const rect=(x,y,w,h)=>({x,y,w:Math.max(.001,w),h:Math.max(.001,h)});
 const shortest=a=>Math.min(a.w,a.h);
 function opened(t,a,c){
  const p=spring(t,400,.754),q=clamp(p),s=mix(.41*shortest(a)/c.w,1,p),h=mix(c.w,c.h,p),dy=c.y-a.y,d=Math.abs(dy);
  const dip=Math.sign(dy)*(Math.min(1,d/30)*23+.124*d)*pulse(t,.098,3.3);
  const box=rect(mix(a.x,c.x,p),mix(a.y,c.y,p)+dip,c.w*s+Math.max(0,a.w-a.h)*(1-q),h*s+Math.max(0,a.h-a.w)*(1-q));
  const corner=Math.max(0,Math.min(h/2,24+c.w*.48*(1-spring(Math.max(0,t-.07),324,.75)))*s);
  const m=Math.max(a.w,a.h)*.125+36;
  const dx=c.w>2*m?clamp(mix(a.x,c.x,.25),c.x-c.w/2+m,c.x+c.w/2-m):c.x;
  const yy=c.h>2*m?clamp(mix(a.y,c.y,.25),c.y-c.h/2+m,c.y+c.h/2-m):c.y;
  const drop=rect(mix(a.x,dx,p),mix(a.y,yy,p),a.w*mix(1,.25,p),a.h*mix(1,.25,p));if(Number.isFinite(a.radius))drop.radius=mix(a.radius,shortest(drop)/2,q);
  return {box,corner,drop,blend:28,reveal:q,blur:Math.hypot(4*(1-q),1.9*pulse(t,.069,2.1)),glyph:1-Math.min(1,q/.25),glyphBlur:4*Math.min(1,q/.25),contentScale:box.w/c.w};
 }
 function settled(a,c){return {box:c,corner:24,drop:rect(mix(a.x,c.x,.25),mix(a.y,c.y,.25),a.w*.25,a.h*.25),blend:0,reveal:1,blur:0,glyph:0,glyphBlur:0,contentScale:1};}
 function closed(t,a,c,start){
  const f=start.box,b=start.drop,ring=1-easeIn((t-.4)/.1),p=1+(spring(t,165,.8)-1)*ring,q=clamp(p),dy=f.y-a.y;
  const dip=Math.min(.21*Math.abs(dy),22)*pulse(t,.072,2.4)*Math.sign(dy)*ring;
  const lift=Math.min(.25*Math.abs(dy),19)*pulse(t,.176,4.9)*Math.sign(dy)*ring;
  const s=mix(1,.41*shortest(a)/Math.max(f.w,f.h),p);
  const box=rect(mix(f.x,a.x,p),mix(f.y,a.y,p)+dip,f.w*s+Math.max(0,a.w-a.h)*q,mix(f.h,f.w,p)*s+Math.max(0,a.h-a.w)*q);
  const corner=Math.max(0,mix(start.corner,f.w/2,p)*s),drop=rect(mix(b.x,a.x,p),mix(b.y,a.y,p)-lift,mix(b.w,a.w,p),mix(b.h,a.h,p));
  if(Number.isFinite(a.radius))drop.radius=mix(Number.isFinite(b.radius)?b.radius:shortest(b)/2,a.radius,q);
  const reveal=start.reveal*(1-easeOut(t/.1));
  return {box,corner,drop,blend:28*Math.min(1,t/.05)*(1-easeBoth((t/.5-.6)/.3)),reveal,blur:8*(1-reveal),glyph:mix(.2,1,bezier(clamp(t/.47),.25,.1,.25,1)),glyphBlur:0,contentScale:Math.min(box.w/c.w,box.h/c.h)};
 }
 const sdf=(a,r,x,y)=>{r=clamp(r,0,shortest(a)/2);const u=Math.abs(x-a.x)-a.w/2+r,v=Math.abs(y-a.y)-a.h/2+r;return Math.hypot(Math.max(0,u),Math.max(0,v))+Math.min(Math.max(u,v),0)-r;};
 const smooth=(a,b,k)=>{if(k<=0)return Math.min(a,b);const h=clamp(.5+.5*(b-a)/k);return mix(b,a,h)-k*h*(1-h);};
 const polygon=pts=>pts.length?'M'+pts.map(p=>p.map(n=>n.toFixed(2)).join(' ')).join('L')+'Z':'';
 function outline(a,r,b,k){
  const round=(a,r)=>{r=clamp(r,0,shortest(a)/2);const l=a.x-a.w/2,t=a.y-a.h/2,h=a.h,w=a.w,pts=[];for(let i=0;i<4;i++){const cx=i===0||i===3?l+w-r:l+r,cy=i<2?t+h-r:t+r;for(let j=0;j<=16;j++){const theta=(i*90+j*90/16)*Math.PI/180;pts.push([cx+r*Math.cos(theta),cy+r*Math.sin(theta)]);}}return polygon(pts);};
  const rb=Number.isFinite(b.radius)?b.radius:shortest(b)/2,depth=Math.max(...[-1,1].flatMap(i=>[-1,1].map(j=>sdf(a,r,b.x+i*b.w/2,b.y+j*b.h/2))));
  if(depth<=-k)return round(a,r);
  if(k<=0)return round(a,r)+round(b,rb);
  const pts=[],limit=Math.max(a.w,a.h)+Math.max(b.w,b.h)/2+k;
  for(let i=0;i<128;i++){const theta=i*Math.PI/64,ux=Math.cos(theta),uy=Math.sin(theta);let prev=0,d=0;for(let n=0;n<512&&d<limit;n++){const x=b.x+ux*d,y=b.y+uy*d,da=sdf(a,r,x,y),db=sdf(b,rb,x,y),f=smooth(da,db,k);if(da<-k){prev=d;break;}if(f>=0){let hi=d,lo=prev;for(let j=0;j<5;j++){const mid=(lo+hi)/2,X=b.x+ux*mid,Y=b.y+uy*mid;if(smooth(sdf(a,r,X,Y),sdf(b,rb,X,Y),k)<0)lo=mid;else hi=mid;}prev=(hi+lo)/2;break;}prev=d;d+=Math.max(.5,Math.min(-f,da+k));}pts.push([b.x+ux*prev,b.y+uy*prev]);}
  return round(a,r)+round(b,rb)+polygon(pts);
 }
 const api={spring,pulse,opened,settled,closed,outline,rect};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.sourcePopupMath=api;
})(globalThis);
