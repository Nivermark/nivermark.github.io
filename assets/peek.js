(()=>{
const rig=ToshaRig, canvas=document.getElementById('fox'),g=canvas.getContext('2d');
const W=288,H=396,scale=2,N=112;
const PI=Math.PI, sin=Math.sin, clamp=x=>Math.max(0,Math.min(1,x));
function ease(t,a,b){let u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
const pulse=(t,a,b,c,d)=>ease(t,a,b)-ease(t,c,d)
function path(d,fill,stroke,width=1.6){
 const p=new Path2D(d);
 if(fill){g.fillStyle=fill;g.fill(p)}
 if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke(p)}
}
function draw(n,state){
 g.save();if(n.clip)g.clip(new Path2D(n.clip));g.transform(...rig.transform(n,state));
 for(const item of rig.shapes(n,state)){
  if(item.children)draw(item,state);
  else path(item.d,rig.ink[item.fill],rig.ink[item.stroke],item.width)
 }
 g.restore()
}
const colors=rig.ink;
function paw(y,turn,regrip,sign){
 // Draw in page coordinates. The near toes hook around x=0, while the
 // forearm arcs back toward the shoulder behind the player. No fake bezel.
 const curl=turn*(1-.8*regrip);
 g.save();g.translate(W+72*(1-turn),y+sign*4*regrip);
 g.scale(-1,sign);
 g.rotate(.04-.13*regrip+.15*(1-turn));
 g.scale(1-.10*curl,1+.06*curl);
 g.shadowColor='#030203b5';g.shadowBlur=4*scale;g.shadowOffsetY=3*scale;
 path('M-16 66 Q8 59 34 42 C51 31 62 14 55 2 L32 -2 Q18 18 -13 21Z',colors.base,colors.line,2.2);
 g.shadowColor='transparent';
 path('M-8 54 Q34 42 47 21 L54 19 Q42 44 -10 63Z',colors.shadow);
 path('M-7 26 Q13 22 21 17 L35 29 L16 36 L19 32 L5 38 L9 33 L-6 39Z',colors.copper);
 path('M3 47 L10 43 M24 40 L32 35',null,colors.shadow,1.3);
 path('M-9 -21 Q7 -30 20 -25 C42 -25 60 -14 58 7 Q58 18 51 24 L50 20 L44 29 L41 25 L32 32 L32 27 L22 30 L23 25 Q8 26 -6 22Z',colors.paw,colors.line,2);
 path('M-6 12 Q18 20 34 18 Q51 15 56 3 Q57 16 53 18 L50 15 L43 24 L40 21 L34 27 L32 23 L24 25 L25 21 L-4 20Z','#392724');
 path('M12 -22 C33 -31 54 -14 55 -5 Q49 -12 40 -14 L44 -15 Q33 -21 12 -22Z','#905e45');
 // Heart-shaped central pad and individually closing digits.
 g.save();g.translate(30+4*regrip,0);g.scale(1-.15*curl,1);
 path('M-10 -5 C-9 -11 -3 -12 3 -13 C11 -17 18 -13 16 -6 Q13 0 16 6 C17 14 11 16 4 13 C-1 10 -11 9 -10 -5Z','#b97c65','#301f20',1.8);
 path('M-8 -4 Q-4 -11 9 -12 Q-2 -8 -2 -5Z','#daa085');
 path('M-5 6 Q6 10 13 6 Q16 15 6 12Z','#895043');
 g.restore();
 for(let k=-1;k<=1;k++){
  const grip=clamp(curl+k*.09);
  g.save();g.translate(7+Math.abs(k)*5-6*grip,k*(19-2*grip));
  g.rotate(.29*k);g.scale(1-.2*grip,1);
  path('M10 -6 C7 -14 -7 -14 -14 -8 Q-21 0 -13 8 Q1 14 9 7',colors.paw,colors.line,1.9);
  path('M-6 -4 C-3 -9 5 -8 7 -3 Q9 4 2 6 C-6 9 -10 2 -6 -4Z','#c78a70','#311e1e',1.45);
  path('M-5 -2 Q-2 -7 3 -5 Q0 -5 -5 -2Z','#efb79b');
  g.restore()
 }
 g.restore()
}
function paint(i){
 // Seam is in the idle hold, so the first frame already shows the fox.
 const t=(i+36)%N, b=sin(4*PI*t/N), a=sin(2*PI*t/N);
 const reach=pulse(t,8,24,90,101),peek=pulse(t,26,34,73,80);
 const tuck=pulse(t,48,54,60,67),look=pulse(t,34,39,48,50);
 const top=pulse(t,1,7,101,108),bottom=pulse(t,5,12,95,103);
 const flex=pulse(t,30,34,36,41),lift=pulse(t,59,64,65,69);
 const s=rig.pose('Neutral','Idle',t/N,0);
 s.left=-4-12*pulse(t,37,39,40,44)+2*b;
 s.right=3+9*pulse(t,40,43,43.5,47)-2*b;
 s.gaze=-2.4*look+1.6*tuck;s.gazeY=2.2*look-1.6*tuck;
 s.lid=Math.max(pulse(t,23,24,24.5,26.5),pulse(t,69,70,71,72.5));
 s.aperture=1+.026*peek;s.spark=1-.56*tuck;s.tag=7*b;
 g.resetTransform();g.clearRect(0,0,canvas.width,canvas.height);g.translate(W*scale,0);g.scale(-scale,scale);
 g.lineCap='round';g.lineJoin='round';
 g.save();g.translate(W+171-243*reach-21*peek+8*tuck,198+6*b+10*look-10*lift+7*(1-reach));
 g.rotate((-62+22*reach-9*peek+14*tuck+1.2*a)*PI/180);g.scale(1.47,1.47);g.translate(-121,-92);
 draw(rig.parts.Body,s);draw(rig.parts.Collar,s);draw(rig.parts.Head,s);
 g.restore();
 paw(69+10*flex+4*peek+2*lift,top,flex,1);
 paw(322-12*lift+5*look+4*flex,bottom,lift,-1);

}
let timer, visible=true;
const still=matchMedia('(prefers-reduced-motion: reduce)');
function sync(){
 clearInterval(timer);
 if(!visible || document.hidden)return;
 paint(0);
 if(!still.matches){
   const start=performance.now();
   timer=setInterval(()=>paint(Math.floor((performance.now()-start)/70)%N),70);
 }
}
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(canvas);
still.addEventListener('change',sync);
document.addEventListener('visibilitychange',sync);
sync();
})();