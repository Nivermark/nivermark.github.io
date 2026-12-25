// Only for the deferred CRT in browsers without HTML-in-canvas.
// Each map stores the *change* in transmission, white lamp and unlit return
// at the projected glass coordinates. Neither the signal nor input UVs move.
const NS='http://www.w3.org/2000/svg';
const prefix='assets/room/os-loss-';
const cache=new Map();
function source(key){
  if(cache.has(key))return cache.get(key);
  const img=new Image();
  img.decoding='async';
  img.src=prefix+key+'.png?b=46';
  cache.set(key,img);
  return img;
}
const saturated=v=>Math.min(1,Math.max(0,v));
const node=(tag,attrs)=>{
  const el=document.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
  return el;
};
const dimensions={x:0,y:0,width:1024,height:576};
function stage(id,key,input,filter){
  const origin=id+'-field',attenuation=id+'-pass',light=id+'-light',dark=id+'-attenuated';
  const rgb={'color-interpolation-filters':'linearRGB'};
  const capture=node('feImage',{...dimensions,preserveAspectRatio:'none',href:source(key).src,result:origin});
  const mask=node('feColorMatrix',{...rgb,in:origin,type:'matrix',result:attenuation});
  const dim=node('feBlend',{...rgb,mode:'multiply',in:input,in2:attenuation,result:dark});
  const response=node('feColorMatrix',{...rgb,in:origin,type:'matrix',result:light});
  const sum=node('feComposite',{...dimensions,...rgb,operator:'arithmetic',in:dark,in2:light,k2:1,k3:1,result:id});
  filter.append(capture,mask,dim,response,sum);
  let density=-1,previous='';
  return {
    adjust(amount,lamp){
      if(amount!==density){
        density=amount;
        const m=-amount;
        mask.setAttribute('values',[m,0,0,0,1, m,0,0,0,1, m,0,0,0,1, 0,0,0,0,1].join(' '));
      }
      const lift=key==='echo'?[1.32,1,.92]:[.78,1,1.31];
      const values=lift.flatMap((v,i)=>[0,amount*lamp[i],amount*v,0,0]).concat([0,0,0,0,1]).join(' ');
      if(previous!==values){response.setAttribute('values',values);previous=values;}
    },
    remove(){capture.remove();mask.remove();dim.remove();response.remove();sum.remove();}
  };
}
export function makeDeferredGlass(){
  const filter=document.querySelector('#os-tube');
  const glass=filter.lastElementChild;
  const prior=glass.getAttribute('result');
  const layers=[];
  let shape='',previous='';
  function clear(){
    for(const entry of layers.splice(0))entry.remove();
    if(prior)glass.setAttribute('result',prior);else glass.removeAttribute('result');
    shape='';previous='';
  }
  function apply(damage,echo,crossing,power,tint){
    const facet=damage<=.001?'':crossing>=3.94?'open':crossing>=3.03?'bridge':crossing>=1.32?'pair':
      crossing>=.32?'puncture':damage>=.425?'impact':'seed';
    const ghost=Math.round(saturated(echo)*36)/36;
    const state=[facet,ghost,damage,power,tint].join('|');
    if(state===previous)return;
    const name=(ghost>0?'echo+':'')+facet;
    if(name!==shape){
      clear();shape=name;
      if(name){
        glass.setAttribute('result','undamaged');
        if(ghost>0)layers.push(stage('echo','echo','undamaged',filter));
        if(facet)layers.push(stage('laminate',facet,ghost>0?'echo':'undamaged',filter));
      }
    }
    previous=state;
    if(!name)return;
    const rgb=parseInt(tint.slice(1),16);
    const lamp=[rgb>>16,(rgb>>8)&255,rgb&255].map(n=>Math.max(0,power)*Math.pow((n/255+.055)/1.055,2.4));
    if(ghost>0)layers[0].adjust(ghost,lamp);
    if(facet){
      const cover=facet==='seed'?saturated(damage/.29):crossing>.32?saturated(2*damage):1;
      layers[layers.length-1].adjust(cover,lamp);
    }
  }
  return {apply,clear};
}
