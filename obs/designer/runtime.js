const query=new URLSearchParams(location.search),params=Object.fromEntries(query),stage=document.getElementById('stage');
const design=WidgetDesign.normalize(query.get('design'),query.get('kind')||'timer');
if(design?.background.mode==='image'&&design.background.imagePath){
 if(location.protocol==='http:'||location.protocol==='https:')params.imageUrl='/media?path='+encodeURIComponent(design.background.imagePath);
 else if(!/^file:\/\/\//i.test(params.imageUrl||''))delete params.imageUrl;
}else delete params.imageUrl;
const end=Date.now()+Math.max(0,Math.min(604800,Number(params.seconds)||0))*1000;
let previous='',geometry='';
function tick(){if(!design)return;const now=new Date(),remaining=Math.max(0,Math.ceil((end-Date.now())/1000)),size=stage.clientWidth+'|'+stage.clientHeight,key=remaining+'|'+Math.floor(Date.now()/1000);
 if(size!==geometry){geometry=size;WidgetDesign.render(stage,design,params,remaining,now);}
 else if(key!==previous){for(const el of stage.querySelectorAll('[data-widget-layer]')){const layer=design.layers[Number(el.dataset.widgetLayer)];if(layer)el.textContent=WidgetDesign.resolve(layer.text,params,remaining,now);}}
 previous=key;
}
tick();setInterval(tick,250);addEventListener('resize',tick);