import { crtCalibration as C } from './crt-optics.js?v=13d0aa24ca63';

// Same optical address as crt_address(), before the sub-texel beam/noise terms.
function sourcePoint(hit) {
  if (!hit || hit[0]<0) return null;
  const x=2*hit[0]-1, y=2*hit[1]-1, r=x*x+y*y;
  const ax=Math.max(-1.2,Math.min(1.2,hit[2]))-4*C.SAG_X*x/C.W;
  const ay=Math.max(-1.2,Math.min(1.2,hit[3]))-4*C.SAG_Y*y/C.H;
  const inv=1/Math.sqrt(C.IOR*C.IOR+(C.IOR*C.IOR-1)*(ax*ax+ay*ay));
  const bend=1+C.K1*r+C.K2*r*r;
  const u=.5+.5*x*bend-C.THICK/C.W*ax*(1-inv), v=.5+.5*y*bend-C.THICK/C.H*ay*(1-inv);
  return u>=0 && v>=0 && u<=1 && v<=1 ? {x:480*u,y:360*v} : null;
}

const input = {
  hovered:null, pressed:null,
  hit(e) {
    if (G.phase!=='menu' || !Menu.el?.classList.contains('textured-menu')) return null;
    const stage=G.stageBounds, x=(e.clientX-stage.left)/stage.width,y=(e.clientY-stage.top)/stage.height;
    const raw=RoomGodot.ok ? RoomGodot._api()?.pick?.(x,y) : window.Room3D?.pickTube(x,y);
    const point=sourcePoint(raw);
    if (!point) return null;
    const panel=Menu.el.firstElementChild;
    if(!panel)return null;
    // Touch glass has a narrow unlit band between rows. Aiming at
    // either edge of a cell should select the nearest enabled line.
    let near=null, distance=Infinity;
    for (const el of panel.querySelectorAll('button:not(:disabled),input,.mtext')) {
      const b=CrtPanel.bounds(panel,el);
      if(point.x>=b.x && point.x<=b.x+b.w && point.y>=b.y && point.y<=b.y+b.h) return {el,point};
      if(e.pointerType==='touch'&&!el.matches('.mtext')){
        const dx=Math.max(0,b.x-point.x,point.x-b.x-b.w);
        const dy=Math.max(0,b.y-point.y,point.y-b.y-b.h);
        if(dx<6 && dy<=(el.matches('input')?7:2.5) && dx+dy<distance){
          distance=dx+dy;near=el;
        }
      }
    }
    return {el:near,point};
  },
  hover(el) {
    if(this.hovered===el) return;
    this.hovered=el;
    G.stage.style.cursor=el?.matches('button,input') ? 'pointer' : '';
    if(Menu.portrait && el) Menu.selectRow?.([...Menu.el.querySelectorAll('button')].indexOf(el));
    else if(Menu.el?.classList.contains('textured-menu')) Menu.paintTube();
  },
  adjust(range,x) {
    const b=CrtPanel.bounds(Menu.el.firstElementChild,range);
    const f=Math.max(0,Math.min(1,(x-b.x-6)/(b.w-12)));
    const value=Math.round(+range.min+f*(+range.max- +range.min));
    if(range.valueAsNumber!==value){range.value=value;range.dispatchEvent(new Event('input',{bubbles:true}));}
  },
  reset() { this.hovered=null;this.pressed=null;if(G.stage)G.stage.style.cursor=''; },
  init(stage) {
    // A touch can synthesize a trusted click after pointerup. If that tap
    // changed pages, the browser may retarget the click to the next form.
    let handledRelease=false;
    stage.addEventListener('click',e=>{
      if(handledRelease && e.isTrusted && e.detail>0){
        handledRelease=false;e.preventDefault();e.stopImmediatePropagation();
      }
    },true);
    const move=e=>{
      if (!e.isPrimary) return;
      const h=this.hit(e), drag=this.pressed;
      if(e.pointerType!=='touch')this.hover(h?.el || null);
      if (!drag || drag.id!==e.pointerId || !h) return;
      if(drag.el.matches('input')) this.adjust(drag.el,h.point.x);
      if(drag.el.matches('.mtext')) drag.el.scrollTop=drag.scroll+(drag.y-h.point.y)*Menu.el.firstElementChild.offsetWidth/480;
    };
    stage.addEventListener('pointermove',move);
    stage.addEventListener('pointerleave',()=>this.hover(null));
    stage.addEventListener('pointerdown',e=>{
      if (!e.isPrimary || e.button!==0) return;
      handledRelease=false;
      const h=this.hit(e);
      if(!h?.el)return;
      e.preventDefault();
      // A quick tap changes the monitor page on release. No cursor is
      // visible on touch, so don't queue a second full atlas for hover.
      if(e.pointerType!=='touch')this.hover(h.el);
      this.pressed={el:h.el,id:e.pointerId,y:h.point.y,scroll:h.el.scrollTop};
      stage.setPointerCapture(e.pointerId);
      if(e.pointerType!=='touch'||!h.el.matches('button'))h.el.focus({preventScroll:true});
      if(h.el.matches('input'))this.adjust(h.el,h.point.x);
    });
    stage.addEventListener('pointerup',e=>{
      const drag=this.pressed;
      if(!drag || e.pointerId!==drag.id)return;
      const h=this.hit(e);this.pressed=null;handledRelease=true;e.preventDefault();
      if(drag.el.matches('input'))drag.el.dispatchEvent(new Event('change',{bubbles:true}));
      if(h?.el===drag.el && drag.el.matches('button'))drag.el.click();
    });
    stage.addEventListener('pointercancel',()=>this.reset());
    stage.addEventListener('lostpointercapture',e=>{if(this.pressed?.id===e.pointerId)this.pressed=null;});
    stage.addEventListener('wheel',e=>{
      const h=this.hit(e);
      if(h?.el?.matches('.mtext')){
        e.preventDefault();h.el.scrollTop+=e.deltaY*(e.deltaMode===1?16:1);
      }
    },{passive:false});
  }
};
window.CrtInput=input;
