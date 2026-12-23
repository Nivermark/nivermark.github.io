(()=>{

// Only the wordmark is animated. Wheel and touch scrolling belong to the store.
const title = document.querySelector('h1'), screenLogo = title.querySelector('canvas');
const ctx = screenLogo.getContext('2d'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
const W = screenLogo.width, H = screenLogo.height;
function buffer(w,h) {
  const c = document.createElement('canvas');
  c.width=w; c.height=h;
  return c.getContext('2d');
}
const clean = buffer(W,H), grain = buffer(241,191);
const paths = [...title.querySelectorAll('path')].map(p=>new Path2D(p.getAttribute('d')));
clean.fillStyle = '#b8b8b5';
clean.scale(W/1152,1);
paths.forEach((path,i)=>{
  clean.save();clean.translate(20+i*68,0);clean.fill(path,'evenodd');clean.restore();
});
const noise=grain.createImageData(241,191);
for(let i=0;i<noise.data.length;i+=4) {
  const v=Math.random()*255;
  noise.data[i]=noise.data[i+1]=noise.data[i+2]=v;
  noise.data[i+3]=Math.random()*168;
}
grain.putImageData(noise,0,0);
const pattern=ctx.createPattern(grain.canvas,'repeat');
let last=-1000, burst=-1000, frameId, visible=true;
const play=document.querySelector('.play');
function disturb() {
  const t=performance.now();
  if(t-burst>950) burst=t;
}
play.addEventListener('pointerenter',disturb);
play.addEventListener('focus',disturb);
function paint(t) {
  const beat=t%4120;
  const hit=Math.max(0,1-Math.abs(beat-1340)/210,1-Math.abs(beat-3120)/120,1-(t-burst)/280);
  const tick=Math.floor(t/65), phase=t*.0021;
  ctx.clearRect(0,0,W,H);
  for(let y=0;y<H;) {
    const p=y/H;
    const rows=Math.min(H-y,hit>.35?10:4);
    const bend=Math.sin(phase+p*6.8)*9+Math.sin(p*10.3-phase*.84)*5+Math.sin(p*4.7-phase)*9;
    const slip=hit*(Math.sin(Math.floor(y/59)*42+tick)*17+Math.sin(y*109)*6);
    ctx.drawImage(clean.canvas,0,y,W,rows,Math.round(bend+slip),y,W,rows);
    y+=rows;
  }
  ctx.save();
  ctx.globalCompositeOperation='source-atop';
  ctx.translate(Math.floor(t*.83)%241,Math.floor(t*.37)%191);
  ctx.fillStyle=pattern; ctx.fillRect(-241,-191,W+241,H+191);
  ctx.restore();
  if(hit>0) {
    for(let i=0;i<6;i++) {
      const y=Math.floor(Math.abs(Math.sin(i*371+tick))*H);
      const shift=Math.round((i%2?-1:1)*hit*(16+i*10));
      const h=i===2?12:i+1;
      ctx.drawImage(screenLogo,0,y,W,h,shift,y,W,h);
    }
  }
}
function step(t) {
  if(t-last>=48){paint(t);last=t}
  frameId=requestAnimationFrame(step);
}
function sync() {
  cancelAnimationFrame(frameId);
  const run=visible && !document.hidden && !reduced.matches;
  if(run){last=-1000;step(performance.now())}else if(reduced.matches){paint(0)}
  title.classList.toggle('live',run || reduced.matches);
}
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(title);
reduced.addEventListener('change',sync);
document.addEventListener('visibilitychange',sync);
window.addEventListener('pageshow',sync);
sync();

})();
