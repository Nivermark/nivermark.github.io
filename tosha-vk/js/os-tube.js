import * as T from 'three';
import {pressureModel} from './tube-break.js?v=f0ceaa0ac843';
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js';
import { crtOptics } from './crt-optics.js?v=13d0aa24ca63';

const vertex=`
  varying vec2 tubeUV; varying vec3 point, outward;
  void main(){
    tubeUV=uv; point=(modelMatrix*vec4(position,1.)).xyz;
    outward=normalize(mat3(modelMatrix)*normal);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const common='varying vec2 tubeUV; varying vec3 point, outward;\n'+crtOptics;
// Each phosphor vertex and its polished counterpart are already paired in
// the authored GLB. Project the eye ray onto the front tangent plane; the
// source address still comes from the original rear mesh.
const phosphorVertex=vertex
  .replace('void main()', 'attribute vec3 polishedPoint,polishedNormal; varying vec3 skinPoint,skinNormal; void main()')
  .replace('gl_Position=', `
    vec3 eye=normalize(cameraPosition-point);
    vec3 front=(modelMatrix*vec4(polishedPoint,1.)).xyz;
    vec3 n=normalize(mat3(modelMatrix)*polishedNormal);
    vec3 walk=eye*dot(front-point,n)/max(.2,dot(eye,n));
    skinPoint=point+walk;
    skinNormal=normalize(n+vec3(walk.xy*vec2(.034/.03553225,.020/.02030625),0.));
    gl_Position=`);
const optics=common+`
  uniform vec3 lamp;
  uniform float power,tier,fieldMode;
  vec3 encodeLight(vec3 x){
    x=max(x,0.);
    return mix(12.92*x,1.055*pow(x,vec3(1./2.4))-.055,step(vec3(.0031308),x));
  }
  vec3 linearLight(vec3 x){
    return mix(x/12.92,pow((x+.055)/1.055,vec3(2.4)),step(vec3(.04045),x));
  }
  void interfaces(vec3 at,vec3 normal,out vec3 transmit,out vec3 reflected){
    vec3 eye=normalize(cameraPosition-at);
    vec2 mm=(at.xy-vec2(.02,1.06))*1000.;
    vec2 polish=mm*.078;
    vec2 g=floor(polish),f=fract(polish);f=f*f*(3.-2.*f);
    float seed=dot(g,vec2(1.,57.));
    float finish=mix(mix(crt_hash(seed),crt_hash(seed+1.),f.x),
                     mix(crt_hash(seed+57.),crt_hash(seed+58.),f.x),f.y);
    float rough=mix(.073,.112,finish);
    vec3 n=normalize(normal);
    float cosI=clamp(dot(eye,n),.01,1.);
    float f0=pow((CRT_IOR-1.)/(CRT_IOR+1.),2.);
    float fresnel=f0+(1.-f0)*pow(1.-cosI,5.);
    float cosT=sqrt(1.-(1.-cosI*cosI)/(CRT_IOR*CRT_IOR));
    vec3 beer=exp(-vec3(6.7,3.8,5.5)*CRT_THICK/cosT);
    // Two reciprocal boundaries: sum the dielectric returns, then apply
    // absorption over the dominant (single traversal) optical path.
    transmit=beer*((1.-fresnel)/(1.+fresnel));

    vec3 ray=reflect(-eye,n);
    vec3 env=crt_environment(at,n,eye,lamp,power,tier,rough);
    // Faint return from the actual desktop below the tube. Its silhouette
    // moves across the glass with the eye, independently of the OS signal.
    float travel=(.779-at.y)/min(-.001,ray.y);
    vec3 desk=at+ray*travel;
    float table=(1.-smoothstep(.85,.96,abs(desk.x-.05)))*
                (1.-smoothstep(.49,.57,abs(desk.z+.68)))*step(.0,-ray.y);
    env+=vec3(.019,.013,.008)*table+vec3(.041,.052,.055)*(.55+.45*smoothstep(-.4,.65,ray.y));
    if(tier>.5){
      // Stable millimetre-space defects. Sub-pixel marks conserve coverage
      // as their projected footprint grows at lower render resolutions.
      vec2 cell=floor(mm/3.7);
      float seed=crt_hash(dot(cell,vec2(7.13,41.9)));
      vec2 d=(fract(mm/3.7)-vec2(.25+.48*seed,.65-.34*seed))*3.7;
      float aa=max(.035,length(fwidth(mm))*.42);
      float speck=step(.987,seed)*(1.-smoothstep(.028,.055+aa,length(d)))*.055/(.055+aa);
      float line=d.y+(.08+.51*sin(seed*94.))*d.x+.085*d.x*d.x;
      float scratch=step(.957,seed)*(1.-smoothstep(.005,.013+aa,abs(line)))
                    *(1.-smoothstep(.25,1.12,abs(d.x)))*.021/(.021+aa);
      // Frosted dust scatters a little; a polished groove can also turn
      // specular light away. Neither modulates the emitted video.
      env*=1.+.64*speck+(.64*finish-.32)*scratch;
    }
    reflected=env*fresnel;
  }
`;
const signal=optics+pressureModel+`
  uniform sampler2D video;
  uniform sampler2D broken, visitor;
  uniform float damage, apparition;
  varying vec3 skinPoint,skinNormal;
  uniform float resolutionY,timebase,bend,grain,hasSignal,signalStrength;
  uniform sampler2D pointerAtlas;
  uniform vec2 pointerAt;
  uniform float pointerType;
  uniform float diskFrame;
  vec3 sourceCode(vec2 uv){
    vec3 rgb=texture2D(video,uv).rgb;
    vec2 d=uv*vec2(1024.,576.)-pointerAt;
    if(pointerType>=0. && all(greaterThanEqual(d,vec2(0.))) && all(lessThan(d,vec2(24.)))){
      vec4 c=texture2D(pointerAtlas,(d+vec2(pointerType*24.,0.))/vec2(96.,40.));
      rgb=mix(rgb,c.rgb,c.a);
    }
    if(diskFrame>=0. && pointerType>=0.){
      vec2 b=d-vec2(pointerAt.x>973.?-16.:20.,0.);
      if(all(greaterThanEqual(b,vec2(0.))) && all(lessThan(b,vec2(16.)))){
        vec4 dotColor=texture2D(pointerAtlas,(b+vec2(diskFrame*16.,24.))/vec2(96.,40.));
        rgb=mix(rgb,dotColor.rgb,dotColor.a);
      }
    }
    return rgb;
  }
  vec3 sampleSource(vec2 uv){return linearLight(sourceCode(uv));}
  vec3 brightEnergy(vec3 col){
    float y=dot(col,vec3(.2126,.7152,.0722));
    return col*smoothstep(.09,.60,mix(y,max(col.r,max(col.g,col.b)),.15));
  }
  vec3 excitation(vec2 uv){
    // Cubic sRGB decoding is sufficient for the low-energy scatter taps.
    // The visible core and the final output still use the full transfer curve.
    vec3 x=sourceCode(uv);
    return brightEnergy(x*(x*(.305306*x+.682171)+.012523));
  }
  vec2 videoAddress(vec3 eye){
    vec2 p=2.*tubeUV-1.;
    vec2 slope=eye.xy/eye.z*vec2(1.,-1.);
    float r=dot(p,p);
    vec2 radial=p*(CRT_K1*r+CRT_K2*r*r);
    vec2 refraction=2.*(crt_address(tubeUV,slope)-tubeUV)-radial;
    // Calibrate raster size at each edge of the moulded opening. Refraction
    // stays physical when the user turns down the deflection of the beam.
    vec2 span=.949*(1.-vec2(.018,.033)*p.yx*p.yx);
    vec2 edgeR=span*span+p.yx*p.yx;
    return .5+.5*(p+bend*radial+refraction)/(span*(1.+bend*edgeR*(CRT_K1+CRT_K2*edgeR)));
  }
  void main(){
    vec2 uv=videoAddress(cameraPosition-point);
    vec2 rasterBounds=uv;
    // Keep the first icon and the tray clock inside the rounded corner.
    // Outside the raster the edge texels continue under the optical mask.
    uv.x=.5+(uv.x-.5)*(1.+.024*smoothstep(.70,1.,abs(2.*uv.y-1.)));
    vec2 screen=gl_FragCoord.xy/vec2(resolutionY*16./9.,resolutionY);
    screen.y=1.-screen.y;
    if(fieldMode==1.){
      gl_FragColor=vec4(.5+(uv-screen)*vec2(1024.,576.)/160.,0.,1.);return;
    }
    vec2 q=abs(rasterBounds-.5)*vec2(1024.,576.)-vec2(512.-34.,288.-34.);
    float inside=34.-(length(max(q,0.))+min(max(q.x,q.y),0.));
    float bounds=smoothstep(-1.,1.6,inside);
    vec2 p=tubeUV*2.-1.;
    float depth=1.-.085*smoothstep(.35,1.8,dot(p,p));
    depth*=mix(.78,1.,smoothstep(-2.,12.,inside));
    float pitch=uv.y*355.;
    float rate=max(.001,fwidth(pitch));
    float resolved=(1.-smoothstep(.40,.66,rate))*sin(3.14159*min(rate,1.))/(3.14159*rate);
    vec3 transmission,reflection;
    interfaces(skinPoint,skinNormal,transmission,reflection);
    if(fieldMode==2.){
      float scan=1.-.025*(.5+.5*resolved*cos(pitch*6.2831853));
      gl_FragColor=vec4(encodeLight(bounds*depth*scan*transmission),1.);return;
    }
    vec3 emission=vec3(0.);
    if(hasSignal>.5){
      uv.x+=.00010*timebase*sin(floor(pitch)*.08);
      vec2 pixel=1./vec2(textureSize(video,0));
      vec3 core=sampleSource(uv);
      if(tier>.5){
        vec2 lateral=.48*pixel*p*dot(p,p)*.5;
        core.r=sampleSource(uv+lateral).r;core.b=sampleSource(uv-lateral).b;
      }
      float peak=max(core.r,max(core.g,core.b));
      float trough=.5+.5*cos(pitch*6.2831853);
      float duty=.5-.0625*peak;
      float scan=1.-(.062-.028*peak)*(duty+resolved*(trough*mix(1.,trough,.5*peak)-duty));
      float stripe=uv.x*580.;
      float cycles=max(.0001,fwidth(stripe));
      float mask=.016*(1.-smoothstep(.30,.54,cycles))*sin(3.14159*cycles)/(3.14159*cycles);
      vec3 triad=cos(6.2831853*(stripe+vec3(0.,.333333,.666667)));
      triad-=dot(triad,vec3(.2126,.7152,.0722));
      vec3 raster=mix(core,core*scan*(1.+mask*triad),signalStrength);
      vec2 signalPixel=1./vec2(1024.,576.);
      vec2 inner=signalPixel*1.35;
      vec3 nearLight=.25*(excitation(uv+inner)+excitation(uv-inner)+excitation(uv+vec2(inner.x,-inner.y))+excitation(uv+vec2(-inner.x,inner.y)));
      vec3 bright=brightEnergy(core);
      emission=raster+.057*(nearLight-bright);
      if(tier>.5){
        vec2 outer=signalPixel*1.95;
        vec3 farLight=.25*(excitation(uv+vec2(outer.x,0.))+excitation(uv-vec2(outer.x,0.))+
                            excitation(uv+vec2(0.,outer.y))+excitation(uv-vec2(0.,outer.y)));
        emission+=.023*(farLight-bright);
        vec3 eye=normalize(cameraPosition-skinPoint);
        vec3 internal=refract(-eye,normalize(skinNormal),1./CRT_IOR);
        vec2 shift=2.*CRT_THICK*(internal.xy+eye.xy)/vec2(CRT_W,CRT_H)*vec2(1.,-1.);
        emission+=.006*(excitation(uv+shift)-bright);
      }
      emission*=1.+grain*.006*(crt_hash(dot(floor(uv*vec2(900.,620.)),vec2(.31,1.7)))-.5);
      emission*=1.+.0016*timebase*sin(uv.y*13.+timebase*.4);
      emission=vec3(.000055,.000095,.000078)+bounds*depth*emission;
    }
    if(apparition>.001){
      vec3 v=normalize(cameraPosition-skinPoint);
      vec3 ray=reflect(-v,normalize(skinNormal));
      vec3 hit=skinPoint+ray*(.796-skinPoint.z)/max(.21,ray.z);
      vec2 st=vec2(.5,.52)-(hit.xy-vec2(-.36,1.105))/vec2(1.467,1.65);
      vec4 figure=texture2D(visitor,st);
      float opacity=figure.a*apparition*smoothstep(.02,.13,st.y)*(1.-smoothstep(.51,.91,st.y))*.58;
      reflection+=linearLight(figure.rgb)*vec3(.094,.069,.061)*opacity;
      emission*=1.-opacity;
    }
    if(damage>.001){
      vec2 px=vec2(.0013,.0017);
      float dist=length((tubeUV-vec2(.296,.451))*vec2(1.,.75));
      float other=second_depth(tubeUV,damage);
      float coverage=max(other,smoothstep(-.018,.055,damage*.72-dist));
      vec2 raw=first_contact(tubeUV);
      vec3 ridge=max(texture2D(broken,raw).rgb,texture2D(broken,second_contact(tubeUV)).rgb*other);
      vec2 slope=vec2(texture2D(broken,raw+vec2(px.x,0.)).g-texture2D(broken,raw-vec2(px.x,0.)).g,
                      texture2D(broken,raw+vec2(0.,px.y)).g-texture2D(broken,raw-vec2(0.,px.y)).g);
      slope+=vec2(dFdx(ridge.g),dFdy(ridge.g))*other*.68;
      vec3 n=normalize(skinNormal+vec3(slope.x,-slope.y,.0)*1.8);
      vec3 alt,r;
      interfaces(skinPoint,n,alt,r);
      vec3 v=normalize(cameraPosition-skinPoint);
      float shadow=texture2D(broken,raw+v.xy*vec2(.0055,-.006)).r;
      float mask=clamp((ridge.r*1.34+ridge.b*.68+length(slope)*.31)*coverage,.0,1.);
      float spark=pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.63,.4,.62)))),6.);
      vec3 rim=mix(vec3(.019,.026,.039),lamp*(.19+spark),power);
      reflection=mix(reflection,r,mask)+rim*.64*mask;
      emission*=1.-.37*mask-.20*shadow*coverage;
      if(aperture>.001){
        float chip=rupture(tubeUV,crossing,.004);
        float bevel=1.-smoothstep(.0,.0049+.47*fwidth(chip),abs(chip));
        float hole=1.-smoothstep(-.004,.012,chip);
        // The break cuts the outer pane, not the live input plane. Keep
        // speech, window edges and the real desktop cursor usable behind it.
        vec2 face=normalize(vec2(dFdx(chip),-dFdy(chip))+vec2(.00001));
        float lit=max(.0,dot(face,normalize(vec2(-.83,.56)+v.xy*.46)));
        emission*=1.-aperture*hole*(vec3(.30,.26,.23)+.32*bevel);
        float skew=dot(v.xy,face);
        float back=1.-smoothstep(.0001,.0012+.53*fwidth(chip),abs(chip+.008-.0051*skew));
        reflection=mix(reflection,(vec3(.006,.013,.017)+rim*(.10+.47*lit*lit))*bevel,aperture*max(bevel,hole));
        reflection+=vec3(.012,.019,.022)*back*aperture*(1.-.57*lit);
      }
    }
    gl_FragColor=vec4(encodeLight(reflection+transmission*emission),1.);
  }`;

// Only the exposed return outside the rear coating needs this separate draw.
const glass=optics+`
  void main(){
    vec3 transmission,reflection;
    interfaces(point,outward,transmission,reflection);
    vec3 pocket=vec3(.00026,.00029,.00028);
    gl_FragColor=vec4(fieldMode==2.?vec3(0.):encodeLight(reflection+transmission*pocket),1.);
  }`;
const recess=`
  varying vec2 tubeUV; varying vec3 point,outward;
  uniform vec3 lamp; uniform float power,fieldMode;
  void main(){
    vec3 l=normalize(vec3(-.275,1.242,-.446)-point);
    float facing=max(0.,dot(normalize(outward),l));
    float depth=smoothstep(.008,.028,-point.z-.518);
    float sheen=pow(max(0.,dot(normalize(outward),normalize(l+normalize(cameraPosition-point)))),30.);
    float occlusion=1.-.82*depth;
    vec3 c=vec3(.019,.022,.023)+occlusion*(vec3(.011)+power*lamp*(.027*facing+.15*sheen));
    gl_FragColor=vec4(fieldMode==2. ? vec3(0.) : c,1.);
  }`;
const shellVertex=vertex.replace('void main()', 'attribute vec2 bakedUV; varying vec2 bake; void main()')
  .replace('tubeUV=uv;', 'bake=bakedUV; tubeUV=uv;');
const shell=`
  varying vec2 bake,tubeUV; varying vec3 point,outward;
  uniform sampler2D finish,relief; uniform vec3 lamp; uniform float power,fieldMode;
  void main(){
    float key=texture2D(finish,bake).r;
    vec3 l=normalize(vec3(-.275,1.242,-.446)-point);

    vec3 n=normalize(outward),v=normalize(cameraPosition-point);
    vec3 tile=texture2D(relief,point.xy/.044).rgb;
    vec3 tx=normalize(vec3(1.,.001,.001)-n*(n.x+.001*n.y+.001*n.z));
    n=normalize(n+.22*((tile.r*2.-1.)*tx+(tile.g*2.-1.)*cross(n,tx)));
    float gloss=pow(max(0.,dot(n,normalize(l+v))),mix(35.,23.,tile.b));
    vec3 c=vec3(.047,.050,.052)+power*(vec3(.15,.15,.145)*key+.035*max(dot(n,l),0.))*mix(vec3(1.),lamp,.32);
    c+=power*.14*gloss*lamp;
    gl_FragColor=vec4(fieldMode==2. ? vec3(0.) : c,1.);
  }`;

export async function makeTube(canvas){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,stencil:true,premultipliedAlpha:false});
  try {
    const loader=new GLTFLoader();
    const [tube,front,finish,relief]=await Promise.all([loader.loadAsync('assets/room/crt-tube.glb'),
      loader.loadAsync('assets/room/os-front.glb'),new T.TextureLoader().loadAsync('assets/room/abs-diffuse-return.jpg'),
      new T.TextureLoader().loadAsync('assets/room/os-abs.png')]);
    finish.flipY=false;relief.wrapS=relief.wrapT=T.MirroredRepeatWrapping;
    const assembly=tube.scene;
    assembly.position.set(.02,1.06,-.518);
    const scene=new T.Scene();scene.add(front.scene,assembly);
    // Fit the whole 4:3 glass to the OS viewport. The raster still has its
    // native 1024:576 pixel aspect after this optical framing transform.
    const camera=new T.PerspectiveCamera(19.2,1.335,.02,3);
    const u={crossing:{value:-1},aperture:{value:0},damage:{value:0},apparition:{value:0},broken:{value:null},visitor:{value:null},pointerAtlas:{value:null},pointerType:{value:-1},diskFrame:{value:-1},pointerAt:{value:new T.Vector2()},hasSignal:{value:0},video:{value:null},fieldMode:{value:0},resolutionY:{value:576},timebase:{value:0},
      bend:{value:.75},grain:{value:1},signalStrength:{value:1},tier:{value:2},power:{value:1},lamp:{value:new T.Color('#ffdfa0')},finish:{value:finish},relief:{value:relief}};
    const lens={renderer,scene,camera,assembly,canvas,...u,
      pose(angle=1.4){
        const a=angle*Math.PI/180;
        camera.position.set(.02+.855*Math.sin(a),1.061,-.534+.855*Math.cos(a));
        camera.lookAt(.02,1.06,-.534);camera.updateMatrixWorld();
      },
      size(w,h){renderer.setSize(w,h,false);u.resolutionY.value=h;},
      draw(){u.hasSignal.value=u.video.value?1:0;renderer.render(scene,camera);},
      compile(){return renderer.compileAsync(scene,camera);},
      dispose(){u.visitor.value?.dispose();u.broken.value?.dispose();scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});finish.dispose();relief.dispose();renderer.dispose();}
    };
    function material(mesh,fragment,vert=vertex,options={}){
      mesh.material.dispose();
      mesh.material=new T.ShaderMaterial({vertexShader:vert,fragmentShader:fragment,uniforms:u,toneMapped:false,...options});
    }
    lens.phosphor=assembly.getObjectByName('Phosphor');
    lens.face=assembly.getObjectByName('Faceplate');
    lens.mask=assembly.getObjectByName('ShadowMask');
    lens.front=front.scene;
    lens.prepareFault=()=>{
      if(u.visitor.value)return;
      const loader=new T.TextureLoader();
      const faultMap=url=>{const tex=loader.load(url,()=>{if(u.hasSignal.value)lens.draw();});tex.flipY=false;return tex;};
      u.visitor.value=faultMap('assets/room/phenomenon.png');
      u.broken.value=faultMap('assets/room/laminate.png');
    };
    const back=lens.phosphor.geometry,frontGlass=lens.face.geometry;
    // The first vertex grid of Faceplate is its polished outside surface.
    for(const [name,source] of [['polishedPoint','position'],['polishedNormal','normal']]){
      const attr=frontGlass.getAttribute(source);
      back.setAttribute(name,new T.BufferAttribute(attr.array.slice(0,back.getAttribute('position').count*3),3));
    }
    lens.phosphor.renderOrder=1;lens.face.renderOrder=2;
    material(lens.phosphor,signal,phosphorVertex,{stencilWrite:true,stencilRef:1,stencilZPass:T.ReplaceStencilOp});
    material(lens.face,glass,vertex,{depthWrite:false,stencilWrite:true,stencilRef:1,stencilWriteMask:0,stencilFunc:T.NotEqualStencilFunc});
    material(lens.mask,recess);
    front.scene.traverse(mesh=>{
      if(!mesh.isMesh)return;
      mesh.geometry.setAttribute('bakedUV',mesh.geometry.getAttribute('uv1'));
      material(mesh,shell,shellVertex);
    });
    lens.pose();lens.size(1024,576);renderer.setClearColor(0x040605,1);return lens;
  }catch(e){renderer.dispose();throw e;}
}
