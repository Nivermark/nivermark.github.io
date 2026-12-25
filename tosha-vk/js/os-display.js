import { createPointerAtlas } from './os-pointer.js?v=f11a59b5cd7d';
const W=1024,H=576;
const root=document.querySelector('#os-layer'), surface=document.querySelector('#os-surface');
const inputShift=document.querySelector('#os-input-shift');
const maps=new Map();
let activeMap=null, requestedSoft=false, receiver=null, frame=null, pending=null, lens=null;
const rasterShift=document.querySelector('#raster-shift');
let budgetFrame=0,stressed=false,flat=null,limit=1.75;
let dx=0,dy=0, timer=0, animation=0, visible=false, previousPower=-1, tint='';
const quiet=()=>document.body.classList.contains('reduced-motion');
function loadMap(soft){
  if(maps.has(soft))return maps.get(soft);
  const suffix=soft?'-soft':'';
  const base='assets/room/os-crt-';
  const uv=base+'uv'+suffix+'.png?v=23', coverage=base+'coverage'+suffix+'.png?v=23';
  async function pixels(src){
    const img=new Image();img.src=src;await img.decode();
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);
    return g.getImageData(0,0,c.width,c.height);
  }
  const promise=pixels(uv).then(field=>({field,uv,coverage,soft})).catch(err=>{maps.delete(soft);throw err;});
  maps.set(soft,promise);
  return promise;
}
function prepare(){
  requestedSoft=quiet();
  if(!tint){
    for(const image of document.querySelectorAll('#os-tube feImage[data-src]')){
      let url=image.getAttribute('data-src');
      if(requestedSoft && image.id.startsWith('os-optical-'))url=url.replace('.png','-soft.png');
      image.setAttribute('href',url);
    }
    tint=NightLight.color(G.state?.day || 1);
  }
  if(activeMap?.soft===requestedSoft)return;
  loadMap(requestedSoft).then(map=>{
    if(map.soft!==requestedSoft || activeMap===map)return;
    activeMap=map;
    document.querySelector('#raster-uv').setAttribute('href',map.uv);
    surface.style.setProperty('--crt-coverage','url("'+new URL(map.coverage,document.baseURI).href+'")');
    syncRaster();
    document.querySelector('#os-optical-uv').setAttribute('href',map.uv);
    document.querySelector('#os-optical-coverage').setAttribute('href',map.coverage);
    if(lens){lens.bend.value=map.soft ? .16 : .75;if(visible)redrawOptics();}
  }).catch(err=>console.warn('CRT calibration:',err));
}

// Read the projected GLB's inverse UV field, sampled exactly as the compositor
// samples its texture. Offset the input tree locally to preserve native caret,
// focus, touch scrolling and pointer capture on the optical pixel under the hand.
function displacement(x,y){
  if(!activeMap)return [0,0];
  const {width:w,height:h,data:offsets}=activeMap.field;
  const u=Math.max(0,Math.min(w-1.001,x*w/W-.5)),v=Math.max(0,Math.min(h-1.001,y*h/H-.5));
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,base=(j*w+i)*4;
  function channel(ch){
    const t=base+ch,k=t+w*4;
    return (((1-b)*(offsets[t]*(1-a)+offsets[t+4]*a)+b*(offsets[k]*(1-a)+offsets[k+4]*a))/255-.5)*160;
  }
  return [channel(0),channel(1)];
}
let pointerFrame=0, pointer=null, pointerBitmap=null, compatPointer=null, drifting=false;
const hotspots=[[2,2],[7,2],[11,12],[11,11]];
let readAt=-Infinity,readFrame=0;
function busy(){
  if(!pointer||drifting||!visible||G.paused||G.phase!=='desktop')return;
  readAt=performance.now();
  if(!readFrame)animateRead();
}
function animateRead(){
  const elapsed=performance.now()-readAt;
  const frame=elapsed<192&&visible&&!G.paused&&pointer&&!drifting?Math.floor(elapsed/32):-1;
  if(lens){
    if(lens.diskFrame.value!==frame){lens.diskFrame.value=frame;redrawOptics();}
  }else if(compatPointer){
    compatPointer.classList.toggle('busy',frame>=0);
    compatPointer.style.setProperty('--busy-u',(-16*frame)+'px');
  }
  readFrame=frame<0?0:requestAnimationFrame(animateRead);
}
function drawPointer(){
  pointerFrame=0;
  const shown=pointer && visible && !G.paused && G.phase==='desktop' && !OS.desktop.classList.contains('hidden');
  surface.classList.toggle('has-tube-pointer',!!shown);
  if(lens){
    if(!visible){lens.pointerType.value=-1;return;}
    const type=shown ? pointer.type : -1;
    if(type===lens.pointerType.value && (!shown || (lens.pointerAt.value.x===pointer.x && lens.pointerAt.value.y===pointer.y)))return;
    lens.pointerType.value=type;
    if(shown)lens.pointerAt.value.set(pointer.x,pointer.y);
    redrawOptics();
  }else if(compatPointer){
    compatPointer.hidden=!shown;
    if(shown){
      compatPointer.style.setProperty('--busy-x',pointer.x>973?'-16px':'20px');
      compatPointer.style.backgroundPosition=(-24*pointer.type)+'px 0';
      compatPointer.style.transform='translate('+pointer.x+'px,'+pointer.y+'px)';
    }
  }
}
function queuePointer(x,y,type){
  if(type<0 && !pointer)return;
  pointer=type<0?null:{x:x-hotspots[type][0],y:y-hotspots[type][1],type};
  if(!pointerFrame)pointerFrame=requestAnimationFrame(drawPointer);
}
function inAperture(x,y){
  if(!activeMap)return false;
  const {width:w,height:h,data}=activeMap.field;
  const i=Math.floor(x*w/W),j=Math.floor(y*h/H);
  return i>=0 && j>=0 && i<w && j<h && data[(j*w+i)*4+2]>64;
}
function ensurePointer(){
  if(pointerBitmap)return;
  pointerBitmap=createPointerAtlas();
  compatPointer=document.createElement('div');compatPointer.className='os-pointer';compatPointer.hidden=true;
  compatPointer.setAttribute('aria-hidden','true');
  compatPointer.style.backgroundImage='url('+pointerBitmap.toDataURL()+')';
  OS.desktop.appendChild(compatPointer);
}
surface.addEventListener('pointerleave',()=>{if(!drifting)queuePointer(0,0,-1)});
function register(e){
  if(!document.body.classList.contains('in-os') || !e.isPrimary)return;
  const r=G.stageBounds,[sx,sy]=displacement((e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height);
  // SVG feOffset rounds to the raster grid. Register both sides of the
  // inverse transform on the same physical pixel, including fractional zoom.
  const px=(devicePixelRatio||1)*G.scale;
  const prevX=dx,prevY=dy;
  dx=-Math.round(sx*px)/px;dy=-Math.round(sy*px)/px;
  const x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height;
  if(!drifting){
    const target=e.target;
    let type=0;
    if(target.closest('textarea,input[type=text]'))type=2;
    else if(target.closest('.paint-canvas'))type=3;
    else if(target.closest('button,a,.dicon,.file,.cell,.sm-item,#tosha'))type=1;
    if(e.pointerType==='touch' || !surface.contains(target) || !inAperture(x,y))type=-1;
    queuePointer(x+sx,y+sy,type);
  }
  if(prevX===dx&&prevY===dy)return;
  if(receiver){
    receiver.style.translate=dx+'px '+dy+'px';
  }else{
    root.style.translate=dx+'px '+dy+'px';
    setOffset();
  }
}
for(const type of ['pointerover','pointermove','pointerdown','pointerup'])
  document.querySelector('#stage').addEventListener(type,register,{capture:true,passive:true});

// A mouse gets a hover frame before a click. A finger can jump from one edge
// of the curved tube to the other without one. Resolve the visible control
// after register() moves the native hit tree, and deliver a single clean tap.
let touchTarget=null,consumedTap=null;
const tapSelector='button:not(:disabled),a,.file,.dicon,.sm-item,canvas[role=application],.ev-speech.ev-typing > div[role=button]';
function glassControl(e){
  if(!visible||!G.state?.campaign||G.phase!=='desktop'||G.paused||!activeMap)return null;
  const b=G.stageBounds;
  if(!inAperture((e.clientX-b.left)*W/b.width,(e.clientY-b.top)*H/b.height))return null;
  const hit=document.elementFromPoint(e.clientX,e.clientY);
  if(!hit||!root.contains(hit))return null;
  return hit.closest(tapSelector);
}
const gameStage=document.getElementById('stage');
gameStage.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch'||!e.isPrimary)return;
  touchTarget=null;consumedTap=null;
  const el=glassControl(e);if(!el)return;
  touchTarget={id:e.pointerId,el,x:e.clientX,y:e.clientY};
  // An old target might otherwise close Start on pointerdown, before the
  // release that was meant for its application list. Native pans still work.
  if(e.target.closest(tapSelector)!==el)e.stopImmediatePropagation();
},{capture:true});
gameStage.addEventListener('pointermove',e=>{
  if(touchTarget?.id===e.pointerId&&Math.hypot(e.clientX-touchTarget.x,e.clientY-touchTarget.y)>9)touchTarget=null;
},{capture:true,passive:true});
gameStage.addEventListener('pointercancel',()=>{touchTarget=null;},{capture:true});
gameStage.addEventListener('pointerup',e=>{
  const touch=touchTarget;if(!touch||touch.id!==e.pointerId)return;touchTarget=null;
  if(Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>9||glassControl(e)!==touch.el)return;
  consumeTouch(e);
  const win=WM.wins.find(w=>w.el.contains(touch.el));
  if(win&&WM.active!==win)win.focus();
  if(!touch.el.closest('#startmenu,#startbtn'))OS.hideStart();
  touch.el.focus?.({preventScroll:true});
  touch.el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window,clientX:e.clientX,clientY:e.clientY,detail:1}));
},{capture:true,passive:false});
// The release above can replace the target with a different window. A
// compatibility mousedown (before click) may then seek the new slider or
// start a drag in that window. Consume just that synthetic mouse sequence.
// A fresh pointer, including a real mouse immediately after touch, always wins.
window.addEventListener('pointerdown',e=>{
  if(e.isTrusted&&e.isPrimary)consumedTap=null;
},{capture:true,passive:true});
function consumeTouch(e){
  consumedTap={x:e.clientX,y:e.clientY,until:performance.now()+650};
  e.preventDefault();e.stopImmediatePropagation();
}
function swallowCompatibilityMouse(e){
  const tap=consumedTap;
  if(!tap||!e.isTrusted||performance.now()>tap.until||e.detail===0||
     e.sourceCapabilities?.firesTouchEvents===false||Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>10)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(e.type==='click')consumedTap=null;
}
for(const type of ['mousedown','mouseup','click'])
  window.addEventListener(type,swallowCompatibilityMouse,{capture:true,passive:false});

// The backdrop is also the native hit tree. A tap on glass or plastic must
// not activate an underlying taskbar button or desktop icon.
function guardSurround(e){
  if(!visible || !activeMap || !surface.contains(e.target) || (e.type==='click' && e.detail===0))return;
  const r=G.stageBounds;
  if(inAperture((e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height))return;
  e.preventDefault();e.stopImmediatePropagation();
}
for(const type of ['pointerdown','click','contextmenu','wheel'])
  surface.addEventListener(type,guardSurround,{capture:true,passive:false});

// The SVG optical path shares the physical pane's faults even when a
// browser cannot upload the HTML subtree to a WebGL CanvasTexture.
let alternate=null,loadingLoss=null;
let loss=0,silhouette=0,stageTime=-1;
function refreshLoss(){
  if(!visible||lens||!alternate)return;
  alternate.apply(loss,silhouette,stageTime,previousPower,tint);
}
function setLoss(glass,echo,crossing){
  if(loss===glass&&silhouette===echo&&stageTime===crossing)return;
  loss=glass;silhouette=echo;stageTime=crossing;syncRaster();
  if(alternate){refreshLoss();return;}
  if(glass<=.001&&echo<=.001)return;
  loadingLoss ||= import('./os-laminate.js?v=16cf2aa6c1c3').then(module=>{
    alternate=module.makeDeferredGlass();
    refreshLoss();
  }).catch(err=>console.warn('CRT optical coefficients:',err));
}
function resetLoss(){
  loss=0;silhouette=0;stageTime=-1;alternate?.clear();syncRaster();
}
function putBack(){
  if(!receiver)return;
  surface.prepend(root);root.removeAttribute('drawable');receiver.remove();
  receiver=null;frame?.dispose();frame=null;
  lens?.dispose();lens?.canvas.remove();lens=null;
  surface.classList.remove('native-tube');
  root.style.translate=dx+'px '+dy+'px';
  setOffset();syncRaster();
}
let opticalDirty=false, sourceDirty=true, signalLost=false;
const paintChanges=typeof CanvasPaintEvent!=='undefined' && 'changedElements' in CanvasPaintEvent.prototype;
function redrawOptics(){
  if(!lens || !visible)return;
  if(receiver && paintChanges){opticalDirty=true;receiver.requestPaint();}
  else lens.draw();
}
// The slow SVG path used to re-run two full colour conversions, the halo
// and both glass layers on each pointer move. Keep the original inverse
// projection but composite the fixed glass separately under sustained load.
function setOffset(){
  const target=surface.classList.contains('raster-mode')?rasterShift:inputShift;
  target.setAttribute('dx',-dx);target.setAttribute('dy',-dy);
}
function syncRaster(){
  const on=!!(stressed&&!lens&&activeMap&&loss<=.001&&silhouette<=.001&&stageTime<0);
  if(on&&!flat){
    flat=document.createElement('div');flat.className='raster-video';
    const focus=root.contains(document.activeElement)?document.activeElement:null;
    root.before(flat);
    if(flat.moveBefore)flat.moveBefore(root,null);
    else{flat.append(root);focus?.focus({preventScroll:true});}
    for(const layer of ['coverage','frame','glow']){
      const el=document.createElement('div');el.className='raster-'+layer;
      el.setAttribute('aria-hidden','true');surface.append(el);
    }
    surface.style.setProperty('--crt-power',String(Math.max(0,Math.min(1,previousPower))));
  }
  if(surface.classList.contains('raster-mode')===on)return;
  surface.classList.toggle('raster-mode',on);
  setOffset();
}
function monitorBudget(){
  cancelAnimationFrame(budgetFrame);
  if(stressed||!visible)return;
  let last=0,start=0,count=0,slow=0;
  const sample=now=>{
    if(!visible||stressed)return;
    const dt=now-last;last=now;
    if(document.hidden||G.paused||G.phase!=='desktop'||!start||dt>350){
      start=now;count=slow=0;
    }else{
      count++;if(dt>23)slow++;
      if(now-start>=1650){
        if(count>5&&slow/count>.52){
          stressed=true;
          if(lens){limit=1.25;lens.resizeDisplay?.();}
          else syncRaster();
          return;
        }
        start=now;count=slow=0;
      }
    }
    budgetFrame=requestAnimationFrame(sample);
  };
  budgetFrame=requestAnimationFrame(sample);
}
function stopLight(){
  clearTimeout(timer);cancelAnimationFrame(animation);timer=0;animation=0;
}
function lighting(){
  stopLight();
  if(!visible || document.hidden)return;
  const now=performance.now(),safe=quiet();
  const sampled=NightLight.sample(now,safe);
  const power=G.state?.sync?.physical.lamp===false||G.state?.campaign?.flags.deskLampOff?0:sampled,color=NightLight.color(G.state?.day || 1);
  if(power!==previousPower || color!==tint){
    if(flat)surface.style.setProperty('--crt-power',String(Math.min(1,power)));
    previousPower=power;tint=color;
    if(lens){
      lens.lamp.value.set(color);lens.power.value=power;redrawOptics();
    }else{
      const rgb=parseInt(color.slice(1),16);
      const radiance=byte=>power*Math.pow((byte/255+.055)/1.055,2.4);
      document.querySelector('#os-coat-tint').setAttribute('values',
        [radiance(rgb>>16),0,0,0,0,0,radiance((rgb>>8)&255),0,0,0,0,0,radiance(rgb&255),0,0,0,0,0,1,0].join(' '));
      refreshLoss();
    }
  }
  if(!safe){
    if(now<NightLight.endDip)animation=requestAnimationFrame(lighting);
    else timer=setTimeout(lighting,Math.max(1,NightLight.nextDip-now));
  }
}
// Composite inside the calibrated input surface, below the curved glass.
const analog=surface.querySelector('.os-analog');
const grainCanvas=analog.querySelector('canvas');
const grainCtx=grainCanvas.getContext('2d');
const grainField=grainCtx.createImageData(384,216);
const field32=new Uint32Array(grainField.data.buffer);
let fieldTimer=0,noiseRows=null;
function stopTape(){
  clearTimeout(fieldTimer);fieldTimer=0;
}
function tapeField(){
  stopTape();
  if(!visible||document.hidden||G.settings.safe)return;
  if(!G.paused){
    // Reuse precomputed noise rows with a new offset and line phase.
    // Avoid tens of thousands of random samples per desktop update.
    if(!noiseRows){
      noiseRows=new Uint32Array(384*512);
      for(let i=0;i<noiseRows.length;i++){
        const level=(Math.random()-.5)*21+(Math.random()-.5)*2.4;
        noiseRows[i]=((Math.abs(level)|0)<<24)|(level>0?0xdadcd2:0x0d0804);
      }
    }
    const phase=performance.now()*.000081%1;
    const offset=Math.floor(Math.random()*(noiseRows.length-field32.length));
    field32.set(noiseRows.subarray(offset,offset+field32.length));
    if(phase>.91&&phase<.929)field32.fill(0x0cdadcd2,118*384,121*384);
    grainCtx.putImageData(grainField,0,0);
  }
  fieldTimer=setTimeout(tapeField,Graphics.resolved==='low'?121:78);
}
document.addEventListener('visibilitychange',tapeField);
function settings(){
  if(!visible)return;
  prepare();
  // The text and optics of the physical CRT have their own calibrated signal.
  root.style.setProperty('--os-analog-strength',G.settings.safe?'0':'.71');
  tapeField();
  const strength=G.settings.crt??1,scatter=document.querySelector('#os-scatter');
  if(scatter){scatter.setAttribute('k2',.057*strength);scatter.setAttribute('k3',.023*strength);document.querySelector('#os-core').setAttribute('k3',-.080*strength);}
  if(lens){
    lens.grain.value=quiet()?0:(G.settings.disturbance??1);
    lens.signalStrength.value=G.settings.crt??1;
    if(quiet())lens.timebase.value=0;
    lens.tier.value={low:0,medium:1,high:2}[Graphics.profile().key] ?? 1;
    lens.resizeDisplay?.();
  }
  previousPower=-1;lighting();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopLight();else lighting();});
async function attach(){
  if(Room._canvasOnly || !('drawElementImage' in CanvasRenderingContext2D.prototype) ||
     !('updateElementGeometry' in HTMLCanvasElement.prototype))return;
  const output=document.createElement('canvas');output.className='os-video';output.setAttribute('aria-hidden','true');
  try{
    const [{CanvasTexture,LinearFilter},{makeTube}]=await Promise.all([
      import('three'),import('./os-tube.js?v=700e7b603484')
    ]);
    lens=await makeTube(output);
    // Launch compilation while the camera is still in the corridor. The
    // foreground paint only needs the actual pixels once the tube lights.
    if(!visible)lens.compile().catch(e=>console.warn('Tube preparation:',e));
    receiver=document.createElement('canvas');receiver.width=W;receiver.height=H;
    receiver.className='os-source';receiver.style.translate=dx+'px '+dy+'px';receiver.setAttribute('content','drawable');
    const ctx=receiver.getContext('2d',{alpha:false});
    function allocateVideo(){
      frame?.dispose();
      frame=new CanvasTexture(receiver);
      frame.flipY=false;
      frame.minFilter=LinearFilter;frame.generateMipmaps=false;lens.video.value=frame;
    }
    allocateVideo();
    const sprite=new CanvasTexture(pointerBitmap);sprite.flipY=false;sprite.generateMipmaps=false;sprite.minFilter=LinearFilter;
    lens.pointerAtlas.value=sprite;
    compatPointer.hidden=true;
    function resize(){
      if(!lens)return;
      const r=surface.getBoundingClientRect();
      if(!root.classList.contains('hidden') && r.width) {
        const scale=Math.min(Graphics.profile().key==='low'?1.25:limit,Math.max(1,r.width*devicePixelRatio/W));
        const w=Math.round(W*scale),h=Math.round(H*scale);
        if(output.width!==w || output.height!==h || receiver.width!==w){
          lens.size(w,h);receiver.width=w;receiver.height=h;
          allocateVideo();
          sourceDirty=true;receiver.requestPaint();
        }
      }
    }
    const observer=new ResizeObserver(resize);observer.observe(surface);
    function fail(){
      observer.disconnect();sprite.dispose();putBack();previousPower=-1;lighting();
    }
    output.addEventListener('webglcontextlost',()=>{
      if(output!==lens?.canvas)return;
      signalLost=true;
      fail();
    },{once:true});
    receiver.onpaint=event=>{
      if(!lens || root.classList.contains('hidden') || document.hidden)return;
      try{
        const changed=sourceDirty || !paintChanges || Array.from(event.changedElements).includes(root);
        if(changed){
          ctx.drawElementImage(root,0,0,receiver.width,receiver.height,{preserveElementGeometry:true});
          if(sourceDirty)receiver.updateElementGeometry(root,{canvasTransform:new DOMMatrix()});
          sourceDirty=false;
          if(OS.desktop.classList.contains('hidden'))lens.pointerType.value=-1;
          frame.needsUpdate=true;
        }
        if(changed || opticalDirty){
          lens.timebase.value=quiet()?0:Math.sin(performance.now()*.00072);
          lens.draw();
        }
        opticalDirty=false;
      }catch(err){console.warn('CRT source:',err);fail();}
    };
    root.style.translate='none';root.setAttribute('drawable','');
    syncRaster();surface.append(receiver,output);receiver.append(root);surface.classList.add('native-tube');
    lens.resizeDisplay=resize;lens.bend.value=activeMap?.soft ? .16 : .75;
    settings();resize();receiver.requestPaint();
  }catch(err){console.warn('CRT colour capture:',err);putBack();output.remove();}
}
window.OsDisplay={
  prepare,settings,busy,consumeTouch,updateLight:lighting,
  recover(){
    if(!signalLost)return;
    signalLost=false;sourceDirty=true;pending=null;
    return this.preload();
  },
  preload(){ensurePointer();prepare();pending ||= attach();return pending;},
  fault(glass,echo,crossing=-1){
    if(!lens?.damage){setLoss(glass,echo,crossing);return;}
    const c=G.state?.campaign;
    if(c?.late&&!lens.visitor.value)lens.prepareFault();
    if(lens.damage.value===glass&&lens.apparition.value===echo&&lens.crossing.value===crossing)return;
    lens.crossing.value=crossing;
    lens.aperture.value=Math.min(1,glass*2)*Math.min(1,Math.max(.0,crossing)*3);
    lens.damage.value=glass;lens.apparition.value=echo;
    redrawOptics();
  },
  copySource(target){
    if(!receiver||!lens||!frame||!visible||!lens.hasSignal.value)return false;
    target.getContext('2d').drawImage(receiver,0,0,target.width,target.height);return true;
  },
  drift(x,y){
    drifting=x!=null;
    if(drifting)queuePointer(x,y,0);else queuePointer(0,0,-1);
  },
  show(){ensurePointer();sourceDirty=true;visible=true;surface.classList.remove('hidden');settings();pending ||= attach();receiver?.requestPaint();monitorBudget();},
  hide(){visible=false;cancelAnimationFrame(budgetFrame);resetLoss();drifting=false;queuePointer(0,0,-1);stopTape();stopLight();surface.classList.add('hidden');},
  point(e){
    const r=G.stageBounds,x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height;
    const d=displacement(x,y);return {x:x+d[0],y:y+d[1]};
  }
};
