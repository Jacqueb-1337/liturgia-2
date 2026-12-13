const w=require('../obs/designer/design');
test('custom widget defaults and roundtrip preserve gradient and layers',()=>{
 const d=w.defaults('timer');expect(w.normalize(JSON.stringify(d))).toEqual(d);expect(d.layers[1].text).toBe('{{timer}}');
});
test('timer variables can be embedded in text and formatted',()=>{
 expect(w.resolve('Service begins in {{timer}} ({{timer:seconds}})',{},65)).toBe('Service begins in 01:05 (65)');
 expect(w.resolve('{{timer:hh:mm:ss}} / {{title}}',{title:'Welcome'},3601)).toBe('01:00:01 / Welcome');
 expect(w.resolve('{{timer:hh:mm:ss}}',{},-8)).toBe('00:00:00');
});
test('invalid designs are rejected and geometry stays within canvas',()=>{
 expect(w.normalize('invalid')).toBeNull();const d=w.defaults();d.layers[0].x=100;d.layers[0].w=100;d.background.zoom=100;d.background.stops[0].color='url(bad)';
 const p=w.normalize(d);expect(p.layers[0].x+p.layers[0].w).toBeLessThanOrEqual(1.000001);expect(p.background.zoom).toBe(4);expect(p.background.stops[0].color).toBe('#ffffff');
});
test('rendered text is literal and not executable markup',()=>{
 const stage=document.createElement('div'),d=w.defaults();d.layers[0].text='<img src=x onerror=alert(1)> {{timer}}';w.render(stage,d,{},65);
 expect(stage.querySelector('img')).toBeNull();expect(stage.querySelector('[data-widget-layer="0"]').textContent).toBe('<img src=x onerror=alert(1)> 01:05');
});

test('image design preserves fit and transforms; rejects external URLs',()=>{
 const d=w.defaults();Object.assign(d.background,{mode:'image',imagePath:'C:/media/background.png',fit:'contain',zoom:1.4,x:30,y:70,cropLeft:12});
 const saved=w.normalize(JSON.stringify(d));expect(saved.background).toMatchObject(d.background);
 const stage=document.createElement('div');w.render(stage,saved,{imageUrl:'file:///C:/media/background.png'},60);
 const img=stage.querySelector('img');expect(img).not.toBeNull();expect(img.style.objectFit).toBe('contain');expect(img.style.objectPosition).toBe('30% 70%');
 expect(w.imagePath('https://example.com/bg.png')).toBe('');expect(w.imagePath('C:/media/script.svg')).toBe('');
});
