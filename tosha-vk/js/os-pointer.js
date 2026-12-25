/* A tiny atlas sampled in source-pixel coordinates. Optical effects therefore
   apply to pointer edges, without repainting the desktop for pointer motion. */
export function createPointerAtlas(){
  const canvas=document.createElement('canvas');canvas.width=96;canvas.height=40;
  const g=canvas.getContext('2d');g.lineJoin='round';g.lineCap='round';
  function icon(slot,path,fill){
    const p=new Path2D(path);g.save();g.translate(slot*24,0);
    g.strokeStyle='#141414';g.lineWidth=2;g.stroke(p);g.fillStyle=fill;g.fill(p);g.restore();
  }
  icon(0,'M2 2L2 19L6.6 14.8L10.3 22L13.5 20.4L10 13.4L16.8 13.4Z','#fff');
  icon(1,'M6 13L4 10Q2 8 1.5 10Q1 12 3.2 15L7 21L15 21Q19 17 19 13L19 10Q18 7 16 9Q14 5 12 8Q10 5 9 7L9 3Q9 0 7 1Q6 1 6 3Z','#fff');
  icon(2,'M7 3L11 5L15 3L15 5L12 6L12 18L15 19L15 21L11 19L7 21L7 19L10 18L10 6L7 5Z','#fff');
  g.translate(72,0);const cross=new Path2D('M11 3V9M11 13V19M3 11H9M13 11H19');
  g.strokeStyle='#181818';g.lineWidth=3;g.stroke(cross);g.strokeStyle='white';g.lineWidth=1;g.stroke(cross);
  // One row of six small ring frames beside the native pointer atlas.
  g.resetTransform();
  for(let i=0;i<6;i++){
    const arc=(from,to,width,color)=>{
      g.beginPath();g.arc(8+16*i,32,5.25,from,to);g.strokeStyle=color;g.lineWidth=width;g.stroke();
    };
    const a=i*Math.PI/3;
    arc(0,2*Math.PI,4,'#10203e');arc(0,2*Math.PI,2.4,'#b3edff');
    arc(a,a+3.45,2.4,'#1960c3');arc(a+3.45,a+4.4,2.4,'#fbffff');
  }
  return canvas;
}
