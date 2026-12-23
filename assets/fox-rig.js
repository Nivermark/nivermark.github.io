/* Tosha's ink drawing. Coordinates are registration marks in a 256-unit square.
   The production board is four times this size. Each closed shape is a pen path. */
'use strict';
const ToshaRig = (() => {
  const ink={base:'#A36346',light:'#DBBA9C',shadow:'#784A38',line:'#362724',eye:'#211A19',depth:'#181515',deepEye:'#141316',weakLight:'#A59789',lastLight:'#605D5D',glint:'#E5D4BB',collar:'#526E69',tag:'#C19B6F',paw:'#513931',copper:'#B77A55',under:'#B58D72',inside:'#855A4C',edge:'#384B49'};
  const p=(name,d,fill,stroke=null,width=0)=>({name,d,fill,stroke,width});
  const rim=(name,d,fill,w=1.65)=>p(name,d,fill,'line',w);
  const pen=(name,d,color='line',w=1)=>p(name,d,null,color,w);
  const group=(name,pivot,children)=>({name,pivot,children});
  const parts={};
  function part(name,pivot,...children){return parts[name]=group(name,pivot,children);}
  // Pen coordinates on the supplied front elevation. Register once to the
  // 256-unit rig so all poses share identical outlines and joint overlaps.
  const anchor=(x,y)=>[49.5+x*.395,10.15+y*.39];
  function canon(d){
    let x=true;
    return d.replace(/[MCQLZ]|-?(?:\d*\.\d+|\d+)/g,t=>{
      if(/^[MCQLZ]$/.test(t)){x=true;return t;}
      const v=x?49.5+Number(t)*.395:10.15+Number(t)*.39;x=!x;
      return String(Math.round(v*1000)/1000);
    });
  }
  const fill=(name,d,tone)=>p(name,canon(d),tone);
  const edge=(name,d,tone,w=1.28)=>rim(name,canon(d),tone,w);
  const mark=(name,d,tone,w=.84)=>pen(name,canon(d),tone,w);
  const tail=part('Tail',anchor(237,478),
    edge('Tail_Base','M222 464 C248 452 276 436 290 412 Q304 387 302 369 Q315 380 318 397 C329 378 330 346 327 321 C362 346 380 399 377 441 C376 493 352 527 313 543 Q275 558 233 543 C219 529 214 494 222 464 Z','base',1.72),
    fill('Tail_Underside','M227 502 Q260 550 318 525 C348 513 367 487 376 451 Q374 500 342 529 C314 554 272 556 234 542 Z','shadow'),
    fill('Tail_Cream','M270 438 Q301 411 302 373 Q312 385 317 401 Q334 373 328 324 C348 344 367 372 373 405 Q368 431 349 450 L354 433 Q339 451 327 458 L332 439 Q311 455 290 456 L298 446 Q282 451 265 450 Z','light'),
    fill('Tail_Cream_Fold','M332 440 Q347 432 358 411 Q355 432 349 445 L355 436 Q346 451 328 457Z','under'),
    mark('Tail_Grain','M285 474 Q295 473 305 468 M309 465 Q317 461 322 457','shadow',.65));
  const far=part('Hind_Leg_R',anchor(228,440),
    edge('Right_Haunch','M211 426 C230 408 258 414 278 438 C299 461 303 494 293 519 Q287 535 276 548 L235 558 L214 548 C207 511 205 463 211 426 Z','base',1.56),
    fill('Right_Haunch_Turn','M221 448 C249 430 279 449 289 471 Q281 433 253 423 Q225 413 214 433Z','copper'),
    edge('Right_Hind_Sock','M239 536 Q250 529 263 530 C281 530 289 543 286 555 Q283 567 260 568 L230 567 Q225 548 239 536Z','paw'),
    mark('Hind_Right_Toes','M262 564 Q267 551 263 543 M277 560 Q279 551 275 545','line',1));
  const near=part('Hind_Leg_L',anchor(111,441),
    edge('Left_Haunch','M132 430 C109 415 85 426 68 448 C50 469 45 499 55 525 Q61 542 77 553 L120 558 Q135 546 138 517Z','base',1.5),
    fill('Left_Haunch_Turn','M59 481 C64 452 88 432 115 432 Q96 442 84 459 L89 455 Q69 472 63 491Z','copper'),
    fill('Left_Haunch_Shade','M55 507 Q66 528 90 533 L80 551 Q62 541 55 522Z','shadow'),
    edge('Left_Hind_Sock','M69 547 C76 529 95 525 112 530 Q132 534 132 553 L124 565 Q107 573 80 567 Q65 563 69 547Z','paw'),
    mark('Hind_Left_Toes','M84 565 Q78 555 86 546 M104 568 Q98 553 105 544','line',1));
  const body=part('Body',anchor(177,456),
    edge('Body_Base','M133 332 Q178 318 224 335 C247 365 258 400 258 442 Q262 486 244 523 C233 546 207 557 181 557 C147 558 123 543 112 522 C92 482 95 429 101 400 Q108 359 133 332Z','base',1.63),
    fill('Body_Shadow','M224 345 Q256 376 256 425 C250 467 224 487 219 519 Q215 540 192 551 L179 553 Q210 560 233 536 C260 506 268 429 250 379Z','shadow'),
    fill('Chest_Fur','M125 351 C144 365 202 373 231 345 L237 373 L231 370 L235 394 L224 383 Q223 402 213 415 L212 400 Q204 427 191 435 L193 421 L179 455 Q167 442 161 427 L160 435 Q147 419 142 395 L139 408 Q128 397 126 379 L120 388 L121 370 L115 375Z','light'),
    fill('Chest_Undercoat','M160 421 L180 446 L193 422 L188 440 L180 458 Q166 445 160 427Z','under'));
  const legR=part('Front_Leg_R',anchor(216,396),
    fill('Right_Forearm','M212 384 Q232 374 244 398 C251 425 245 457 239 485 L236 526 Q224 540 197 532 L192 511 C191 482 192 452 188 435 L194 426 Q205 411 212 384Z','base'),
    mark('Right_Arm_Outer_Ink','M244 411 Q249 446 239 485 L237 513 M191 452 Q194 477 194 498','line',1.12),
    fill('Right_Arm_Shade','M242 420 Q247 459 235 482 L235 514 L224 520 Q232 498 231 485 C233 458 242 439 242 420Z','shadow'),
    part('Paw_R',anchor(214,520),
      edge('Right_Front_Sock','M191 505 L198 508 L204 500 L211 505 L221 498 L228 505 L238 498 Q235 519 240 535 C249 548 248 563 238 571 Q219 580 197 572 Q186 565 189 548Z','paw',1.3),
      mark('Right_Toes','M204 572 Q197 560 203 548 M225 573 Q223 559 228 550','line',1.1)));
  const legL=part('Front_Leg_L',anchor(143,389),
    fill('Left_Forearm','M117 379 Q131 386 140 407 L148 422 L148 414 Q159 433 174 447 C171 470 171 500 174 529 Q163 543 138 538 L128 518 L125 489 Q111 454 110 426 Q108 401 117 379Z','base'),
    fill('Left_Sleeve_Light','M114 398 L119 383 Q127 395 131 408 L126 404 Q116 424 119 451 Q111 426 114 398Z','copper'),
    mark('Left_Arm_Outer_Ink','M111 407 C107 436 118 474 125 492 L127 510 M172 454 Q169 475 172 497','line',1.12),
    part('Paw_L',anchor(150,520),
      edge('Left_Front_Sock','M126 498 L133 503 L142 497 L152 503 L160 499 L170 504 L174 498 Q171 524 179 540 C186 553 180 567 170 573 Q149 580 131 572 Q121 564 124 548 L129 534Z','paw',1.3),
      mark('Left_Toes','M140 572 Q134 559 140 550 M161 574 Q156 562 161 550','line',1.08)));
  const collar=part('Collar',anchor(181,354),
    edge('Collar_Base','M121 333 Q173 360 236 331 L236 354 Q181 383 121 353Z','collar',1.5),
    fill('Collar_Shadow','M122 346 Q177 371 235 346 L236 354 Q178 382 121 353Z','edge'),
    mark('Collar_Stitch','M133 348 Q150 354 160 355 M217 350 L228 345','under',.62),
    part('Tag',anchor(181,357),
      edge('Tag_Loop','M176 350 L185 350 L186 365 L177 368Z','tag',1.05),
      edge('Tag_Brass','M181 363 L203 386 L202 396 L184 415 L180 418 L161 398 L160 388Z','tag',1.35),
      fill('Tag_Bevel','M164 389 L182 369 L197 385 L180 377Z','light'),
      fill('Tag_Patina','M200 387 L202 395 L183 415 L162 396 L163 391 L183 408Z','under')));
  const earL=part('Ear_L',anchor(97,151),
    edge('Ear_Left_Base','M43 198 C30 162 25 85 46 21 C66 33 115 84 134 132 Q115 160 91 183Z','base',1.55),
    fill('Left_Ear_Tip','M36 58 Q40 34 47 23 Q64 35 81 57 L69 51 L72 66 L56 55 L52 79 L47 63 L39 83Z','shadow'),
    fill('Left_Ear_Well','M61 65 Q90 88 113 133 L83 160 L77 148 L75 155 C64 136 59 99 61 65Z','inside'),
    fill('Left_Ear_Fold','M62 65 Q87 83 105 121 Q89 109 79 96 L83 110 L73 101Z','shadow'),
    mark('Left_Ear_Edge','M39 89 Q36 112 38 132','copper',.75));
  const earR=part('Ear_R',anchor(253,149),
    edge('Ear_Right_Base','M213 140 C237 94 280 41 318 17 C326 64 321 141 300 193 Q260 173 229 166Z','base',1.6),
    fill('Right_Ear_Tip','M273 61 Q298 32 317 19 L320 59 L314 52 L309 68 L306 52 L296 63 L299 49Z','shadow'),
    fill('Right_Ear_Well','M246 135 Q268 91 305 58 Q306 106 284 157 L284 144 L274 155 Q261 143 246 145Z','inside'),
    fill('Right_Ear_Fold','M251 132 Q274 90 302 61 Q294 91 276 112 L281 98Z','shadow'),
    mark('Right_Ear_Edge','M316 78 Q317 103 310 131','copper',.72));
  const skull=part('Head_Base',anchor(182,334),
    edge('Crown','M37 231 C46 185 70 144 123 129 Q142 122 163 123 L150 111 Q170 111 195 121 L200 119 C249 117 290 151 310 195 L316 207 L334 213 Q331 224 319 236 L338 235 Q331 249 312 264 L331 261 Q313 286 288 298 L302 297 C265 328 221 348 177 349 C121 349 75 330 40 304 L54 303 Q28 290 17 270 L40 270 Q22 256 15 240Z','base',1.7),
    fill('Temple_Plane','M278 150 Q298 165 311 197 L317 209 L332 215 Q328 226 316 237 L335 237 L315 257 L286 263 Q308 232 297 201Z','shadow'),
    fill('Forehead_Turn','M73 174 Q101 139 138 134 Q122 140 117 146 L125 145 Q100 152 85 166Z','copper'),
    fill('Crown_Grain','M143 147 Q153 141 164 141 L159 144 L148 147Z M169 155 Q181 150 194 152 Q182 157 169 157Z M205 143 Q217 140 225 144 L213 145Z','shadow'),
    mark('Guard_Hairs','M120 159 L129 155 M148 151 L155 149 M173 163 L183 161','shadow',.61));
  const cheeks=part('Cheek_Fur',anchor(181,292),
    fill('Cheek_Light','M17 269 L44 268 L36 261 Q64 265 93 258 L98 261 Q120 256 143 263 L147 260 Q163 269 179 267 Q206 268 223 258 L224 262 Q241 248 261 247 L257 251 Q281 240 304 240 L322 227 L311 241 L335 236 Q326 251 307 265 L330 262 Q310 284 288 296 L301 296 C266 328 218 346 177 346 Q105 345 45 305 L61 304 Q32 290 17 269Z','light'),
    fill('Chin_Turn','M54 306 Q117 344 179 341 Q245 340 297 300 Q252 344 180 347 Q113 347 55 309Z','under'),
    fill('Right_Whisker_Plane','M287 245 L321 228 L308 243 L333 237 Q322 249 301 256 L308 249 L280 256Z','under'),
    fill('Left_Whisker_Plane','M22 273 L53 275 L47 280 L62 288 Q40 283 22 273Z','under'));
  const muzzle=part('Muzzle',anchor(182,280),
    fill('Muzzle_Underfur','M145 274 Q151 260 173 268 L183 272 Q197 263 212 262 Q225 267 218 283 Q200 304 179 304 Q158 304 145 287Z','light'),
    fill('Freckles_Left','M66 286 Q72 281 78 285 Q74 288 66 288Z M84 296 Q88 290 97 290 Q94 295 84 297Z M94 285 Q99 281 106 283 Q103 287 94 286Z','under'),
    fill('Freckles_Right','M255 274 Q263 269 269 272 Q265 275 255 275Z M266 282 Q272 279 280 281 L276 285Z M277 266 Q283 262 288 264 L283 267Z','under'));
  const nose=part('Nose',anchor(181,280),
    edge('Nose_Leather','M163 269 Q172 261 193 263 Q205 264 201 276 Q196 286 183 291 C171 289 161 280 161 274Z','line',.88),
    fill('Nose_Plane','M166 269 Q178 263 193 266 Q182 266 172 270Z','inside'));
  function eye(side,cx,cy,large){
    const rx=large?14.0:12.9, ry=large?16.1:15.0;
    const contour=(w,h)=>`M${cx-w} ${cy+1} C${cx-w-1} ${cy-h*.68} ${cx-w*.52} ${cy-h} ${cx+.4} ${cy-h} C${cx+w*.66} ${cy-h-.6} ${cx+w+.8} ${cy-h*.53} ${cx+w} ${cy+.1} C${cx+w*.94} ${cy+h*.75} ${cx+w*.4} ${cy+h} ${cx-.6} ${cy+h} C${cx-w*.7} ${cy+h} ${cx-w} ${cy+h*.6} ${cx-w} ${cy+1}Z`;
    const gx=cx+(large?-4.1:3.1),gy=cy-5.8;
    const highlight=part('Highlight_'+side,[gx,gy],p('Catchlight_'+side,`M${gx-1.9} ${gy+.3} C${gx-2.2} ${gy-1.7} ${gx-.3} ${gy-2.7} ${gx+1.2} ${gy-2.2} Q${gx+3.1} ${gy-.7} ${gx+1.6} ${gy+1.0} Q${gx-.8} ${gy+2.6} ${gx-1.9} ${gy+.3}Z`,'glint'));
    highlight.clip=contour(rx,ry);
    return part('Eye_'+side,[cx,cy],
      p('Eye_Seat_'+side,contour(rx+.95,ry+1.4),'shadow'),
      p('Eye_Dark_'+side,contour(rx,ry),'eye'),
      p('Upper_Depth_'+side,`M${cx-rx+.7} ${cy} Q${cx-rx+.1} ${cy-ry+1} ${cx+.1} ${cy-ry+.3} Q${cx+rx-1} ${cy-ry} ${cx+rx-.3} ${cy-2} Q${cx+rx*.5} ${cy-ry*.68} ${cx-.5} ${cy-ry*.75} Q${cx-rx*.7} ${cy-ry*.79} ${cx-rx+.7} ${cy}Z`,'depth'),
      highlight,
      part('Eyelid_'+side,[cx,cy]));
  }
  const eyes=[eye('L',91.6,103,false),eye('R',146.1,95.3,true)];
  const brows=part('Brows',anchor(177,185),
    fill('Brow_L','M79 202 C87 188 104 178 122 181 L129 185 Q101 185 79 204Z','shadow'),
    fill('Brow_R','M212 179 Q214 171 224 170 Q249 171 264 186 Q241 177 222 178 L215 181Z','shadow'));
  const mpath=d=>canon(d);
  const mouths={
    Neutral:mpath('M182 287 Q184 296 179 300 Q161 317 146 302 M182 298 Q204 315 222 295'),
    Friendly:mpath('M182 287 Q183 296 178 301 Q156 319 140 301 M182 298 Q204 321 227 291'),
    Curious:mpath('M182 287 Q184 296 180 300 Q164 315 150 303 M183 298 Q203 312 220 296'),
    Surprise:mpath('M182 287 Q183 293 183 296 M173 305 Q183 300 192 304 Q197 316 187 324 Q174 325 172 312Z'),
    Concern:mpath('M182 287 Q182 294 182 298 M160 306 Q168 297 182 298 Q199 296 211 302'),
    Doubt:mpath('M182 287 Q183 294 182 298 M159 302 Q172 306 182 298 Q197 301 211 298'),
    Serious:mpath('M182 287 Q182 293 182 296 M160 299 Q172 301 182 297 Q198 300 211 295'),
    Uncanny:mpath('M182 287 L182 295 M166 298 Q176 298 182 296 Q193 298 204 294')
  };
  const mouth=part('Mouth',anchor(182,296),pen('Lip','','line',1.22));
  const head=part('Head',anchor(180,340),earL,earR,skull,cheeks,muzzle,...eyes,brows,nose,mouth);
  const root=part('Tosha_Root',anchor(180,558),tail,far,near,body,legR,legL,collar,head);
  const expressions=Object.keys(mouths);
  const faces={
    Neutral:[0,0,0,0,1,0],Friendly:[-1.6,3,-2,0,1,1],Curious:[-6,-5,7,1.8,1.01,0],
    Surprise:[1,-8,6,0,1.06,0],Concern:[2,-12,9,1,.97,.09],Doubt:[-3,-4,11,-1,.98,.14],
    Serious:[0,-3,3,0,.99,.12],Uncanny:[0,0,0,0,1,0]
  };
  const stages=[
    {id:'ordinary',label:'Обычное',blink:[3.1,5.2],glint:1,head:0,still:false},
    {id:'slip',label:'Сбой',blink:[7.2,10.4],glint:.67,head:2.4,still:false},
    {id:'unstable',label:'Нестабильное',blink:null,glint:.32,head:-1.6,still:true},
    {id:'critical',label:'Критическое',blink:null,glint:0,head:-13.5,still:true}
  ];
  const quietMouth=[
    mouths.Neutral,
    mpath('M182 287 Q183 295 180 298 Q166 307 153 300 M182 297 Q198 306 214 295'),
    mpath('M182 287 L182 295 M165 302 Q175 296 182 296 Q193 295 204 298'),
    mpath('M182 287 L182 294 M169 299 Q177 296 183 296 Q194 298 203 295')
  ];
  const animations={
    Idle:[4000,[0,.25,.6,1]],Blink:[150,[0,.32,.56,1]],LookLeft:[620,[0,.35,.72,1]],LookRight:[620,[0,.35,.72,1]],
    HeadTilt:[1300,[0,.33,.68,1]],Greeting:[1150,[0,.17,.42,.66,1]],TailMotion:[1800,[0,.31,.67,1]],
    Concern:[1050,[0,.34,.72,1]],Freeze:[1600,[0,.18,.65,1]],Hold:[2300,[0,.13,.28,.46,.56,.78,1]],
    Confession:[2400,[0,.26,.7,1]],LookAtManifestation:[1700,[0,.27,.68,1]],FinalObservation:[2300,[0,.32,.74,1]]
  };
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  const maxTravel={x:4.7,y:4.8};
  function gazeTarget(dx,dy,reach){
    const distance=Math.max(reach,Math.hypot(dx,dy),1);
    return {x:maxTravel.x*dx/distance,y:maxTravel.y*dy/distance};
  }
  function gazeMemory(){return {x:0,y:0,targetX:0,targetY:0,remaining:0};}
  function trackGaze(memory,input,level,dt){
    if(level>=2){memory.x=0;memory.y=0;return memory;}
    memory.remaining-=dt;
    if(!level || memory.remaining<=0){
      const gain=level===1?.55:1;
      memory.targetX=input.x*gain;memory.targetY=input.y*gain;
      memory.remaining=level?2.15:0;
    }
    const mix=1-Math.exp(-dt*(level===1?4.8:10));
    memory.x+=(memory.targetX-memory.x)*mix;memory.y+=(memory.targetY-memory.y)*mix;
    return memory;
  }
  function ramp(t,a,b){return smooth((t-a)/(b-a));}
  function pose(expression='Neutral',motion='Idle',u=0,level=expression==='Uncanny'?2:0){
    const f=faces[expression]||faces.Neutral,quiet=['Uncanny','Serious'].includes(expression);
    const phase=u*Math.PI*2,out={expression,head:f[0],left:f[1],right:f[2],gaze:f[3],gazeY:0,aperture:f[4],lid:f[5],spark:expression==='Uncanny'?0:1,arm:0,wrist:0,balance:0,tag:0,tail:0,tip:0,breath:0};
    if(motion==='Idle'&&!quiet){
      out.breath=.55*Math.sin(phase);out.tail=1.4*Math.sin(phase);out.tip=1.3*Math.sin(phase-.65);
      out.right+=1.3*Math.max(0,Math.sin(phase*2)-.5);
      out.arm=.68*Math.sin(phase);out.wrist=-.83*Math.sin(phase);out.balance=-.44*Math.sin(phase);
    }
    const arc=ramp(u,0,.35)*(1-ramp(u,.72,1));
    if(motion==='Blink')out.lid=u<.55?ramp(u,.04,.5):1-ramp(u,.56,1);
    if(motion==='LookLeft'||motion==='LookRight'){const d=motion==='LookLeft'?-1:1;out.gaze+=d*2.7*arc;out.head+=d*2.4*arc;}
    if(motion==='HeadTilt')out.head+=8*arc;
    if(motion==='Greeting'){const lift=ramp(u,.12,.43)*(1-ramp(u,.7,1));out.head-=3*lift;out.arm=-5*ramp(u,0,.12)+122*lift+5*ramp(u,.15,.4);out.wrist=14*lift+8*lift*Math.sin(u*19);out.tag=4*lift;}
    if(motion==='TailMotion'){out.tail=4*Math.sin(phase);out.tip=6*Math.sin(phase-.45);}
    if(motion==='Concern'){const k=ramp(u,.1,.76);out.left=-14*k;out.right=12*k;out.head=3*k;out.gaze=2*k;out.lid=.12*k;out.mouthBlend=k;}
    if(motion==='Hold'){const k=ramp(u,.16,.54)*(1-ramp(u,.80,1));out.head-=7*ramp(u,0,.18)*(1-ramp(u,.84,1));out.gaze=-2.4;out.arm=92*k;out.wrist=-23*k;out.tag=-5*k;}
    if(motion==='Freeze'){out.breath=.32;out.tail=2.3;out.tip=-.8;out.gaze=-1;out.head-=2;}
    if(motion==='Confession'){out.expression='Serious';out.head=1.8*(1-ramp(u,.04,.32));out.gaze=0;out.lid=.035;out.spark=.72;}
    if(motion==='LookAtManifestation'){const k=ramp(u,.05,.4);out.head-=9*k;out.left-=8*k;out.right+=8*k;out.gaze=-2.5*k;out.expression='Concern';}
    if(motion==='FinalObservation'){out.head-=4*ramp(u,.04,.36);out.gaze=2.1*ramp(u,0,.22);out.expression='Serious';out.spark=.6;}
    return settle(out,level,motion);
  }
  function settle(out,level,motion){
    const n=stages[level]?Number(level):0,stage=stages[n];
    out.level=n;out.posture=[0,.18,.65,1][n];
    if(!n)return out;
    out.spark=stage.glint;
    if(n===1){
      out.head=stage.head+out.head*.34;out.gaze=.72+out.gaze*.18;
      out.left=out.left*.4-1.6;out.right=out.right*.36+3;
      out.tail=out.tail*.26-1;out.tip*=.2;out.breath*=.43;
      if(motion==='Idle'){out.arm*=.24;out.wrist*=.24;out.balance*=.24;}
      if(motion!=='Blink')out.lid=Math.min(.06,out.lid);
    }else{
      out.head=stage.head;
      out.left=n===3?-11:-3;out.right=n===3?3:4;
      out.gaze=n===3?-1.35:.2;out.aperture=n===3?1.025:1;out.lid=0;
      out.tail=n===3?-3.2:-1.8;out.tip=0;out.breath=0;out.balance=0;
      if(motion!=='Hold'){out.arm=0;out.wrist=0;out.tag=0;}
    }
    return out;
  }
  const identity=[1,0,0,1,0,0];
  function matrix(cx,cy,angle=0,sx=1,sy=1,dx=0,dy=0){
    const rad=angle*Math.PI/180,a=Math.cos(rad)*sx,b=Math.sin(rad)*sx,c=-Math.sin(rad)*sy,d=Math.cos(rad)*sy;
    return [a,b,c,d,cx+dx-a*cx-c*cy,cy+dy-b*cx-d*cy];
  }
  // The tail's tip bends with a continuous warp, including its shared outline.
  // The root stays pinned; the outer third receives most of the displacement.
  function tailPath(d,bend){
    if(!bend)return d;
    let axis=0,x=0;
    return d.replace(/[A-Za-z]|-?(?:\d*\.\d+|\d+)/g,(token)=>{
      if(/^[A-Za-z]$/.test(token)){axis=0;return token;}
      const v=Number(token);
      if(axis++%2===0){x=v;return token;}
      return (v+bend*Math.pow(Math.max(0,(x-145)/53),2)).toFixed(2);
    });
  }
  function transform(n,s){
    const [x,y]=n.pivot;
    switch(n.name){
      case 'Head':return matrix(x,y,s.head,1-.024*s.posture-.07*(s.tear||0),1+.067*(s.tear||0),0,-s.breath*.34-3*s.posture);
      case 'Muzzle':return matrix(x,y,0,1,1+.25*(s.tear||0),0,4*(s.tear||0));
      case 'Nose':case 'Mouth':return matrix(x,y,0,1,1,0,6*(s.tear||0));
      case 'Ear_L':return matrix(x,y,s.left);case 'Ear_R':return matrix(x,y,s.right);
      case 'Front_Leg_L':return matrix(x,y,s.arm-2.4*s.posture,1,1+.018*s.posture,0,-s.posture);
      case 'Front_Leg_R':return matrix(x,y,s.balance+1.65*s.posture,1,1+.018*s.posture,0,-s.posture);
      case 'Paw_L':return matrix(x,y,s.wrist+1.4*s.posture);
      case 'Paw_R':return s.farWrist?matrix(x,y,s.farWrist):identity;
      case 'Tag':return matrix(x,y,s.tag);
      case 'Tail':return matrix(x,y,s.tail);
      case 'Body':return matrix(x,226,0,1-.035*s.posture,1+s.breath*.006+.037*s.posture);
      case 'Eye_L':return matrix(x,y,-6,1,s.aperture*(1-.84*s.lid));
      case 'Eye_R':return matrix(x,y,4,1,s.aperture*(1-.84*(s.oldLid??s.lid)),s.lagX||0,s.lagY||0);
      case 'Highlight_L':case 'Highlight_R':{
        const k=s.lid>=.99?0:s.spark;
        if(s.level>=2)return matrix(x,y,0,k,k);
        const gx=n.name==='Highlight_R'?s.oldGaze??s.gaze:s.gaze;
        const scale=Math.max(1,Math.hypot(gx/maxTravel.x,s.gazeY/maxTravel.y));
        return matrix(x,y,0,k,k,gx/scale,s.gazeY/scale);
      }
      default:return identity;
    }
  }
  function shapes(n,s){
    if(n.name==='Mouth'){
      const k=s.mouthBlend;
      if(s.level===1 && s.slipSmile!==undefined && s.slipSmile<1){
        const q=s.slipSmile;
        const lip=mpath(`M182 287 Q${184-q} ${296-q} ${179+q} ${300-2*q} Q${161+5*q} ${317-10*q} ${146+7*q} ${302-2*q} M182 ${298-q} Q${204-6*q} ${315-9*q} ${222-8*q} 295`);
        return [pen('Lip',lip,'line',1.23)];
      }
      const d=s.level?quietMouth[s.level]:k===undefined?mouths[s.expression]:mpath(`M182 287 Q183 294 181 298 M151 302 Q163 ${317-19*k} 182 298 Q200 ${315-20*k} 219 ${296+7*k}`);
      return [p('Lip',d||mouths.Neutral,!s.level&&s.expression==='Surprise'?'line':null,'line',1.23)];
    }
    if(n.name.startsWith('Highlight_') && s.level){return n.children.map(ch=>({...ch,fill:s.level===1?'weakLight':'lastLight'}));}
    if(n.name==='Eye_L'||n.name==='Eye_R'){
      if(s.lid>=.99)return n.children.map(ch=>ch.children?ch:{...ch,fill:null,stroke:null});
      if(s.level>=2)return n.children.map(ch=>ch.name.startsWith('Eye_Dark_')?{...ch,fill:s.level===3?'deepEye':'depth'}:ch);
    }
    if(n.name.startsWith('Eyelid_')){
      const k=s.lid;if(k<=.001)return [];
      const [x,y]=n.pivot,rx=n.name==='Eyelid_R'?14.8:13.8,ry=n.name==='Eyelid_R'?17.4:16.5;
      if(k>=.99)return [pen('Lid_Ink',`M${x-rx+1} ${y+12} Q${x-1} ${y-37} ${x+rx-1} ${y+8}`,'line',7.9)];
      const end=y-ry+2*ry*k,half=rx*Math.sqrt(1-(2*k-1)**2),mid=end+2-8*k;
      return [p('Lid_Cover',`M${x-half-.4} ${end} A${rx} ${ry} 0 ${k>.5?1:0} 1 ${x+half+.4} ${end} Q${x} ${mid} ${x-half-.4} ${end}Z`,'base'),
        pen('Lid_Ink',`M${x-half} ${end} Q${x} ${mid} ${x+half} ${end-.3}`,'line',1.18/(1-.84*k))];
    }
    return n.children;
  }
  return {ink,root,parts,mouths,faces,expressions,animations,stages,pose,settle,gazeMemory,gazeTarget,trackGaze,transform,shapes,tailPath,matrix};
})();
if(typeof module!=='undefined' && module.exports)module.exports=ToshaRig;
