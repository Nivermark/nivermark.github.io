/* Optional standalone deployment: decode precompressed Godot files without
   relying on the host to set Content-Encoding. Scoped to the Godot iframe. */
'use strict';
(() => {
  const supported = typeof ReadableStream === 'function';
  const script = document.currentScript;
  if (!supported) {
    // Let the parent offer a retry instead of displaying an old room.
    parent.postMessage({type:'tosha-godot-room',detail:{event:'load-failed', reason:'stream-decompression-unavailable'}}, location.origin);
    return;
  }
  // WebKit's preserved drawing buffer can alias its presentation target
  // on the next colour resolve. Acquire that same canvas once, with the
  // usual non-preserved swap. Godot retains the off-screen multisample
  // targets and captures evidence via its own SubViewport, never this buffer.
  const agent=navigator.userAgent;
  const webkit=/AppleWebKit\//.test(agent)&&!/(?:Chrome|Chromium|Edg|SamsungBrowser)\//.test(agent);
  if(webkit){
    document.getElementById('canvas')?.getContext('webgl2',{
      alpha:false,antialias:false,depth:true,stencil:false,preserveDrawingBuffer:false
    });
  }
  const fetchOriginal = window.fetch.bind(window);
  // Some devices provide WebGL 2 and Response streams but no native gzip
  // transform. Load the fallback only for those devices and only for actual
  // gzip payloads. Keep backpressure, incremental progress and cancellation.
  let gzipModule;
  async function unpack(raw) {
    if(typeof DecompressionStream==='function'){
      try{return raw.pipeThrough(new DecompressionStream('gzip'));}
      catch(err){if(raw.locked)throw err;}
    }
    if(!gzipModule)gzipModule=import('../../lib/fflate-0.8.2.js').catch(e=>{gzipModule=null;throw e;});
    const {Gunzip}=await gzipModule;
    const input=raw.getReader();
    let decoder,emitted=false,cancelled=false;
    return new ReadableStream({
      start(out){
        decoder=new Gunzip(bytes=>{
          if(bytes.length){emitted=true;out.enqueue(bytes);}
        });
      },
      async pull(out){
        try{
          // A read can contain only part of the header or of a Huffman
          // code. Satisfy this pull before waiting for the consumer again.
          emitted=false;
          while(!emitted&&!cancelled){
            const next=await input.read();
            if(cancelled)return;
            if(next.done){decoder.push(new Uint8Array(0),true);out.close();return;}
            decoder.push(next.value);
          }
        }catch(error){input.cancel(error).catch(()=>{});throw error;}
      },
      cancel(reason){cancelled=true;return input.cancel(reason);}
    });
  }
  const versions = { 'index.wasm':script.dataset.wasm, 'index.pck':script.dataset.pck };
  // A launch downloads the common room and just one set of surface maps.
  // The header, offsets and digests are produced offline from the same
  // Godot export. Stream the three parts directly into the normal loader.
  let bank=null;
  if(script.dataset.fine && script.dataset.compact){
    let choice;
    try{choice=window.parent.Graphics?.requested||JSON.parse(localStorage.getItem('tosha_settings_v1')||'{}').quality;}catch{}
    const low=choice==='low'||(choice!=='high'&&choice!=='medium'&&(
      /Android|iPhone|iPad|iPod|Mobile/i.test(agent)||
      matchMedia('(pointer:coarse)').matches&&Math.min(innerWidth,innerHeight)<900||
      navigator.deviceMemory>0&&navigator.deviceMemory<=4||
      navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=4));
    const key=low?'compact':'fine';
    const [sha,size,head]=script.dataset[key].split(':');
    bank={key,head:Uint8Array.from(atob(head),c=>c.charCodeAt(0)),size:Number(size)};
    versions[key]=sha;
    window.toshaRoomFileSize=bank.size;
    window.toshaRoomSurfaces=key;
  }
  function request(input,options){
    return fetchOriginal(input+'.gz?v='+versions[input],options);
  }
  async function pack(options){
    // Fetch both headers in parallel. Only inflate the next part once the
    // consumer actually requests it. Cancelling also stops raw network reads.
    const ctl=new AbortController(), signal=options?.signal;
    const abort=()=>ctl.abort();
    if(signal?.aborted)abort();
    else signal?.addEventListener('abort',abort,{once:true});
    const detach=()=>signal?.removeEventListener('abort',abort);
    const parts=[];
    let active=null,stop=false,consumed=bank.head.length;
    const cancel=err=>{
      if(stop)return;
      stop=true;detach();abort();
      const readers=active?[...parts,active]:parts;
      return Promise.all(readers.map(r=>r.cancel(err).catch(()=>{})));
    };
    try{
      await Promise.all(['index.pck',bank.key].map(async (key,i)=>{
        const res=await request(key,{...options,signal:ctl.signal});
        if(!res.ok||!res.body)throw new Error('Room package unavailable');
        if(stop)return res.body.cancel();
        parts[i]=res.body.getReader();
      }));
    }catch(error){cancel(error);throw error;}
    const bytes=new ReadableStream({
      start(c){c.enqueue(bank.head);},
      async pull(c){
        try{
          while(parts.length&&!stop){
            if(!active)active=(await payload(parts[0])).getReader();
            if(stop)return;
            const next=await active.read();
            if(stop)return;
            if(next.done){active=null;parts.shift();continue;}
            consumed+=next.value.length;
            if(consumed>bank.size)throw new Error('Oversized room package');
            c.enqueue(next.value);return;
          }
          if(consumed!==bank.size)throw new Error('Incomplete room package');
          detach();c.close();
        }catch(e){if(!stop){cancel(e);throw e;}}
      },
      cancel
    });
    return new Response(bytes,{headers:{'content-type':'application/octet-stream','content-length':String(bank.size)}});
  }
  window.fetch = async (input, options) => {
    if (typeof input !== 'string' || !Object.prototype.hasOwnProperty.call(versions,input)) return fetchOriginal(input, options);
    if(input==='index.pck'&&bank)return pack(options);
    const response=await request(input,options);
    if (!response.ok || !response.body) return response;
    const raw=response.body.getReader();
    try{
      return new Response(await payload(raw), {
        headers:{'content-type':input.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'}
      });
    }catch(e){raw.cancel(e).catch(()=>{});throw e;}
  };
  async function payload(reader){
    // Some hosts transparently decode the .gz resource or add another
    // compression layer to it. Detect the actual bytes, not the headers.
    let first = await reader.read();
    while (!first.done && first.value.length === 0) first = await reader.read();
    if (first.done) throw new Error('Empty Godot resource');
    let prefix = [first.value];
    if (first.value.length === 1) {
      let second = await reader.read();
      while (!second.done && second.value.length === 0) second = await reader.read();
      if (second.done) throw new Error('Truncated Godot resource');
      prefix.push(second.value);
    }
    const gzip = prefix[0][0] === 0x1f && (prefix[0].length > 1 ? prefix[0][1] : prefix[1][0]) === 0x8b;
    const bytes = new ReadableStream({
      async pull(controller) {
        if (prefix.length) { controller.enqueue(prefix.shift()); return; }
        const next = await reader.read();
        if (next.done) controller.close(); else controller.enqueue(next.value);
      },
      cancel(reason) { return reader.cancel(reason); }
    });
    return gzip?unpack(bytes):bytes;
  }
  // Godot Compatibility asks the driver for synchronous compile status.
  // Keep the compiled handles in this canvas. The matching export can claim
  // each once. Identical source and shader type are required. Godot retains
  // ownership of validation, real programs, state and every visible draw.
  const firstLight=script.dataset.programs;
  const enoughMemory=!navigator.deviceMemory||navigator.deviceMemory>=4;
  const coarse=matchMedia('(pointer:coarse)').matches;
  const enoughCores=(navigator.hardwareConcurrency||4)>=(coarse?6:4);
  // The cache no longer queries COMPLETION_STATUS_KHR. Standard WebGL2
  // shaders work even on phones without KHR_parallel_shader_compile. Use a
  // smaller rolling set there. Missing catalogues never block the game.
  let lean=!enoughMemory||!enoughCores||coarse;
  if(firstLight){
    versions['first-light']=firstLight;
    let catalogue=null;
    const submitted=new WeakSet();
    const priority=new WeakMap();
    // A program scheduled for another scene must not pin its full GLSL
    // forever. Consume once or retire oldest entries under pressure.
    const queued=new Map(),lru=new Set(),programs=new Map(),ordered=new Set();
    function retire(job,remove=true){
      if(!ordered.delete(job))return;
      const group=programs.get(job.v);
      if(group){group.delete(job);if(!group.size)programs.delete(job.v);}
      if(remove&&!owner.isContextLost())owner.deleteProgram(job.program);
    }
    // A fast Continue can skip the opening. Several stair materials were
    // already prepared there but have not been used by Godot yet. Keep
    // those exact handles near the back of the eviction queue while
    // preparing the next location. No extra GL queries or larger cache.
    let lastGroup=null;
    function prefer(group){
      if(lastGroup===group)return;
      lastGroup=group;
      for(const job of [...ordered]){
        if(!group.includes(job.row))continue;
        ordered.delete(job);ordered.add(job);
        for(const code of [job.v,job.f]){
          for(const item of queued.get(code)||[]){
            lru.delete(item);lru.add(item);
          }
        }
      }
    }
    function hold(job){
      if(!programs.has(job.v))programs.set(job.v,new Set());
      programs.get(job.v).add(job);ordered.add(job);
      while(ordered.size>(lean?96:160))retire(ordered.values().next().value);
    }
    window.toshaTakeProgram=(gl,v,f,feedback)=>{
      if(owner!==gl||gl.isContextLost())return;
      const group=programs.get(v);
      if(group)for(const job of group){
        if(job.f!==f||job.feedback!==feedback)continue;
        retire(job,false);
        return job.program;
      }
    };
    let owner=null;
    const discard=(item,remove=true)=>{
      if(!lru.delete(item))return;
      const group=queued.get(item.code);
      if(group){group.delete(item);if(!group.size)queued.delete(item.code);}
      if(remove&&!owner.isContextLost())owner.deleteShader(item.shader);
    };
    const keep=(gl,type,shader,code)=>{
      if(!owner){
        owner=gl;
        gl.canvas.addEventListener('webglcontextlost',()=>{
          queued.clear();lru.clear();programs.clear();ordered.clear();catalogue=null;
        },{once:true});
      }
      const item={type,shader,code};
      if(!queued.has(code))queued.set(code,new Set());
      queued.get(code).add(item);lru.add(item);
      while(lru.size>(lean?194:322))discard(lru.values().next().value);
    };
    window.toshaTakeShader=(gl,type,code)=>{
      if(gl!==owner)return;
      const group=queued.get(code);
      if(group)for(const item of group){
        if(item.type!==type)continue;
        discard(item,false);return item.shader;
      }
    };
    window.fetch('first-light',{priority:'low'}).then(res=>res.json()).then(data=>{
      if(!Array.isArray(data?.[0])||!(data?.[1]?.length>=4))return;
      catalogue=data;
      // The room always uses this same canvas. Give the driver the first
      // material requests during WASM decompression instead of only after
      // Godot has booted. Preserve the context options in this web export.
      const prime=()=>{
        if(!catalogue||owner||!parent.Graphics?.requested||!window.ToshaPackedRuntime)return;
        const canvas=document.getElementById('canvas');
        if(!canvas)return;
        const gl=canvas.getContext('webgl2',{
          alpha:false,antialias:false,depth:true,stencil:false,
          premultipliedAlpha:true,preserveDrawingBuffer:!webkit,
          powerPreference:'default',failIfMajorPerformanceCaveat:false
        });
        if(gl&&!gl.isContextLost())window.toshaPrepareMaterials(0);
      };
      if(parent.Graphics?.requested)prime();
      else if(parent.document.readyState!=='complete'){
        parent.document.addEventListener('DOMContentLoaded',prime,{once:true});
      }
    }).catch(()=>{}); // The normal Godot path always works independently.
    window.toshaPrepareMaterials=slot=>{
      if(!catalogue)return false;
      const tier=window.parent.Graphics?.profile?.().key||'high';
      const groups=catalogue[{high:1,medium:2,low:3}[tier]]||catalogue[1];
      if(!priority.has(groups)){
        const plan=catalogue[4]?.[tier]||{};
        const jobs=(...names)=>[...new Set(names.flatMap(key=>
          (plan[key]||[]).map(([g,n])=>groups[g]?.[n]).filter(Boolean)))];
        // Warm the next shot only. Cold save groups are recorded from the
        // first resumed frame of each location, independently of the prologue.
        priority.set(groups,{
          0:jobs('menu'),1:jobs('opening','walk','lamp'),2:jobs('opening'),
          3:jobs('entry','tea','torch','second'),4:jobs('opening'),
          5:jobs('entry'),6:jobs('morph','tape'),7:jobs('opening','walk','lamp'),
          8:jobs('paper'),9:jobs('boundary'),10:jobs('tea'),
          11:jobs('torch'),12:jobs('torch'),13:jobs('gate','fold'),14:jobs('farewell'),
          15:jobs('walk','lamp'),16:jobs('second','tape'),
          17:jobs('fold'),18:jobs('entry','tea'),
          19:jobs('resume-stairs','resume-hall','resume-room'),
          ...Object.fromEntries(Object.keys(plan).filter(key=>key.startsWith('resume-')).map(key=>[key,jobs(key)]))
        });
      }
      const group=priority.get(groups)[slot===1&&lean&&tier!=='low'?2:slot];
      if(!group)return false;
      prefer(group);
      // A single location can be prepared under the studio card. During
      // play, never send a full batch or change the current draw state.
      const cold=typeof slot==='string'&&slot.startsWith('resume-');
      const limit=cold?(lean?84:136):slot<=2?Infinity:lean?1:2;
      const list=[];
      let more=false;
      for(const row of group){
        if(submitted.has(row))continue;
        if(list.length>=limit){more=true;break;}
        list.push(row);
      }
      if(!list.length)return false;
      const gl=document.getElementById('canvas').getContext('webgl2');
      if(!gl||gl.isContextLost()){catalogue=null;return false;}
      if(!owner&&!gl.getExtension('KHR_parallel_shader_compile'))lean=true;
      const pool=catalogue[0];
      
      const add=(program,type,ids)=>{
        const shader=gl.createShader(type);
        if(!shader)return;
        try{
          const code=ids.map(i=>pool[i]).join('');
          gl.shaderSource(shader,code);
          gl.compileShader(shader);
          gl.attachShader(program,shader);
          keep(gl,type,shader,code);return code;
        }catch(error){gl.deleteShader(shader);throw error;}
      };
      try{
        for(const pair of list){
          const [vertex,fragment]=pair;
          const program=gl.createProgram();
          if(!program)break;
          const v=add(program,gl.VERTEX_SHADER,vertex);
          const f=add(program,gl.FRAGMENT_SHADER,fragment);
          if(!v||!f){gl.deleteProgram(program);break;}
          // Only the four captured skinning combinations have feedback
          // outputs. Match the names and layout of the Godot GL calls.
          if(pair[2]===1)gl.transformFeedbackVaryings(program,['out_vertex','out_normal','out_tangent'],gl.INTERLEAVED_ATTRIBS);
          gl.linkProgram(program);
          hold({program,v,f,row:pair,feedback:pair[2]||0});
          submitted.add(pair);
        }
        gl.flush();
      }catch{
        for(const job of ordered)retire(job);
        for(const item of lru)discard(item);
        catalogue=null;
      }
      // No synchronous status poll on the presentation thread. Godot
      // validates the exact handles itself when it needs them.
      return more&&!!catalogue;
    };
  }
  window.ToshaPackedRuntime = true;
})();
