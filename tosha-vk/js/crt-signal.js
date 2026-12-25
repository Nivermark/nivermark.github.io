/* Pack the video and its optical point-spread fields in one R8 texture.
   Generated only on a dirty menu frame. All working storage is reused. */
const TubeSignal = {
  width:2048, height:1536, fieldWidth:512, fieldHeight:384,
  prepare(width){
    this.width=width;
    this.height=width*3/4;
    this.fieldWidth=width/4;
    this.fieldHeight=this.height/4;
    const n=this.fieldWidth*this.fieldHeight;
    this.field=new Float32Array(n);
    this.temp=new Float32Array(n);
    this.energy=Float32Array.from({length:256},(_,i)=>
      255*Math.pow(Math.max(0,(i/255-.086)/.914),2)/16);
  },
  blur(radius) {
    // Running box sums, replicated borders. Cascading two boxes makes a
    // tent kernel. Later scales inherit the earlier convolution.
    const w=this.fieldWidth,h=this.fieldHeight,a=this.field,b=this.temp;
    const inv=1/(2*radius+1);
    for(let y=0;y<h;y++){
      const row=y*w;
      let sum=(radius+1)*a[row];
      for(let k=1;k<=radius;k++)sum+=a[row+k];
      for(let x=0;x<w;x++){
        b[row+x]=sum*inv;
        sum+=a[row+Math.min(w-1,x+radius+1)]-a[row+Math.max(0,x-radius)];
      }
    }
    for(let x=0;x<w;x++){
      let sum=(radius+1)*b[x];
      for(let k=1;k<=radius;k++)sum+=b[k*w+x];
      for(let y=0;y<h;y++){
        a[y*w+x]=sum*inv;
        sum+=b[Math.min(h-1,y+radius+1)*w+x]-b[Math.max(0,y-radius)*w+x];
      }
    }
  },
  encode(canvas,portrait,reuse){
    if(!this.field||this.width!==canvas.width)this.prepare(canvas.width);
    const length=this.width*this.width;
    if(reuse?.byteLength===length)this.packet=new Uint8Array(reuse);
    if(this.packet?.byteLength!==length)this.packet=new Uint8Array(length);
    // Keep every address normalised to the same glass, including the
    // hidden chroma planes and the on/off sample in their gutter.
    const half=this.width===1024, r=half?.5:1;
    const w=this.width,h=this.height,fw=this.fieldWidth;
    const rgba=canvas.getContext('2d').getImageData(0,0,w,h).data;
    const video=this.packet,field=this.field,lut=this.energy;
    field.fill(0);
    let sum=0;
    for(let y=0;y<h;y++){
      const offset=y*w,fieldRow=(y>>2)*fw;
      for(let x=0;x<w;x++){
        const at=(offset+x)*4;
        const value=(65*rgba[at]+160*rgba[at+1]+31*rgba[at+2]+128)>>8;
        video[offset+x]=value;sum+=value;
        // Threshold and square BEFORE averaging over a 4x4 source footprint.
        field[fieldRow+(x>>2)]+=lut[value];
      }
    }
    for(const [tile,radius] of (half?[1,2,5]:[1,4,10]).entries()){
      this.blur(radius);this.blur(radius);
      const origin=(1576*w+16+tile*544)*r;
      for(let y=0;y<this.fieldHeight;y++){
        const row=origin+y*w;
        for(let x=0;x<fw;x++)video[row+x]=Math.round(field[y*fw+x]);
      }
    }
    // Luma retains the full raster resolution. Two small chroma planes occupy
    // unused atlas space alongside the three phosphor scatter fields.
    const flag=(1960*w+1650)*r;
    video[flag]=portrait ? 255 : 0;
    if(half)video[flag-1]=video[flag-w]=video[flag-w-1]=video[flag];
    if(portrait){
      const fw=192*r,fh=240*r;
      for(let y=0;y<fh;y++){
        const sy=Math.floor((86+(y+.5)*224/fh)*h/360);
        const dst=(1576*r+y)*w+1640*r;
        for(let x=0;x<fw;x++){
          const sx=Math.floor((273+(x+.5)*190/fw)*w/480);
          const at=(sy*w+sx)*4, luma=video[sy*w+sx];
          video[dst+x]=Math.round(128+(rgba[at]-luma)*.5);
          video[dst+200*r+x]=Math.round(128+(rgba[at+2]-luma)*.5);
        }
      }
    }
    this.flux=Math.min(1.6,.025+8.1*sum/(255*w*h));
    return video;
  }
};

if(typeof WorkerGlobalScope!=='undefined' && self instanceof WorkerGlobalScope) {
  const raster=new OffscreenCanvas(1,1);
  const ctx=raster.getContext('2d',{willReadFrequently:true,alpha:false});
  self.onmessage=({data})=>{
    try {
      if(raster.width!==data.frame.width){
        raster.width=data.frame.width;raster.height=data.frame.height;
      }
      ctx.drawImage(data.frame,0,0);
    } finally {
      data.frame.close();
    }
    const pixels=TubeSignal.encode(raster,data.portrait,data.reuse);
    self.postMessage({buffer:pixels.buffer,flux:TubeSignal.flux},[pixels.buffer]);
  };
}

// Keep at most one preparation in flight and retain only the most recent
// pending state. A previous menu page must never overwrite the current one.
const TubeFrames = {
  epoch:0, active:null, pending:null, worker:null, spare:null, displayed:null,
  init(){
    if(typeof Worker!=='function' || typeof OffscreenCanvas!=='function' || typeof createImageBitmap!=='function')return;
    try { this.worker=new Worker('js/crt-signal.js?b=95'); }
    catch { return; }
    this.worker.onmessage=({data})=>{
      const buffer=data.buffer;
      if(this.active?.epoch===this.epoch && !document.hidden){
        const previous=this.displayed;
        Menu.deliverTube(new Uint8Array(buffer),data.flux);
        // Godot copies the R8 pixels synchronously; Three retains the most
        // recent array until its texture is replaced.
        this.displayed=RoomGodot.ok?null:buffer;
        this.spare=RoomGodot.ok?buffer:previous;
      }else this.spare=buffer;
      this.next();
    };
    this.worker.onerror=()=>this.recover();
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden && (G.phase==='menu' || G.phase==='room'))Menu.paintTube();
    });
  },
  submit(canvas,portrait=false){
    if(document.hidden)return;
    if(!this.worker){
      Menu.deliverTube(TubeSignal.encode(canvas,portrait),TubeSignal.flux);
      return;
    }
    const job={canvas,portrait,epoch:this.epoch};
    if(this.active)this.pending=job;
    else this.start(job);
  },
  async start(job){
    this.active=job;
    try {
      const frame=await createImageBitmap(job.canvas);
      if(this.active!==job || job.epoch!==this.epoch || !this.worker){
        frame.close(); if(this.active===job)this.next();return;
      }
      const reuse=this.spare;
      this.spare=null;
      this.worker.postMessage({frame,reuse,portrait:job.portrait},reuse?[frame,reuse]:[frame]);
    }catch{ this.recover(); }
  },
  next(){
    this.active=null;
    const next=this.pending;this.pending=null;
    if(next && next.epoch===this.epoch && !document.hidden)this.start(next);
  },
  clear(){
    this.epoch++;this.pending=null;this.displayed=null;
  },
  recover(){
    this.worker?.terminate();this.worker=null;
    const job=this.pending || this.active;
    this.pending=null;this.active=null;this.spare=null;
    if(job?.epoch===this.epoch && !document.hidden)this.submit(job.canvas,job.portrait);
  }
};
