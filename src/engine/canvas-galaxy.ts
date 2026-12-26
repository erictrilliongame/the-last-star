// CPU projection of Riotters' five arms for browsers without WebGL 2.
// The same source radii, exponential winding and sinkhole height field are
// sampled into a small additive light buffer. No video or static screenshot.
import {approachCamera} from '../core/flight.js';
import {dragAzimuth, dragElevation, elevation, limitElevation, galaxyLook, screenOffset, surface, type GalaxyLook, type Point} from '../core/galaxies.js';
import { createDeterministicRng } from '../core/motion.js';
import {GalaxyQuality, galaxyPixelRatio} from '../core/galaxy-quality.js';

const tau=2*Math.PI;
const clamp=(value:number)=>Math.max(0,Math.min(1,value));
const randomCloud=()=>{
  const rand=createDeterministicRng(733);
  return Array.from({length:21500},(_,i)=>{
    const offset=tau*rand(),radius=2.5*rand();
    const color=rand();
    return {
      start:rand(), i,color, jitter:(rand()-.5)*tau/5,
      dx:Math.cos(offset)*radius,dz:Math.sin(offset)*radius, lift:(rand()-rand())*.115,
      g:color<.16?.36:color<.36?.52:.9,b:color<.16?.98:color<.36?.32:.66,
      brightness:.3+rand()*.7,tail:i%3===0?.029*(.3+1.3*rand()):0
    };
  });
};

export class CanvasGalaxy {
  readonly canvas=document.createElement('canvas');
  private view=this.canvas.getContext('2d',{alpha:false})!;
  private glow=document.createElement('canvas');
  private blur=this.glow.getContext('2d')!;
  private pixels?:ImageData;
  private field=randomCloud();
  private quality=new GalaxyQuality();
  private last=0;
  private progress=0;
  private azimuth=0;
  private altitude=elevation(0);
  private look=galaxyLook();
  private entry=1;
  private orbit=0;
  private cos=1;
  private sin=0;
  private lens=1;
  private distance=12.58;
  private shift=.5;
  private swatches:number[][]=[];
  setLook(look:GalaxyLook){
    this.look=look;
    this.swatches=[look.color,look.edgeColor,look.accent].map(v=>[1,3,5].map(i=>parseInt(v.slice(i,i+2),16)/255));
    this.dirty=true;
  }
  setView(i:number){this.azimuth=0;this.altitude=elevation(i);this.dirty=true;}
  project({x,y,z}:Point){
    const depth=z*Math.cos(this.orbit)+x*Math.sin(this.orbit);
    const d=this.distance-depth*this.cos-(y+.757)*this.sin;
    return {x:this.shift+(x*Math.cos(this.orbit)-z*Math.sin(this.orbit))*this.lens/d/this.canvas.width,
       y:.5+(depth*this.sin-(y+.757)*this.cos)*this.lens/d/this.canvas.height,z:d>0?.998:2};
  }
  private dirty=true;
  private previousEnd=-1;
  private previousZoom=0;
  private previousClock=NaN;
  private previousRate=0;
  private drag?:{id:number;x:number;y:number};
  private handle=new AbortController();

  constructor(layer:HTMLElement){
    const el=this.canvas;
    layer.replaceChildren(el);
    el.style.cssText='cursor:grab;touch-action:none';
    const options={signal:this.handle.signal};
    el.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      el.setPointerCapture(e.pointerId);
      el.style.cursor='grabbing';
      this.drag={id:e.pointerId,x:e.clientX,y:e.clientY};
    },options);
    el.addEventListener('pointermove',e=>{
      if(e.pointerId!==this.drag?.id)return;
      const height=el.clientHeight;
      this.azimuth=dragAzimuth(this.azimuth,e.clientX-this.drag.x,height);
      this.altitude=dragElevation(this.altitude,e.clientY-this.drag.y,height);
      this.drag.x=e.clientX;
      this.drag.y=e.clientY;
      this.dirty=true;
    },options);
    el.addEventListener('lostpointercapture',e=>{
      if(e.pointerId!==this.drag?.id)return;
      el.style.cursor='grab';
      this.drag=undefined;
    },options);
  }

  reset(){
    this.progress=this.last=0;

    this.dirty=true;
  }
  dispose(){
    this.handle.abort();
    this.canvas.remove();
  }

  draw(end:number,freeze:boolean,zoom:number,rate:number,entry:number,path=0,clock=0){
    if(entry!==this.entry)this.dirty=true;
    this.entry=entry;
    const look=this.look;
    if(document.hidden)return;
    const canvas=this.canvas,ctx=this.view;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    const ratio=galaxyPixelRatio(width,height,window.devicePixelRatio,true);
    const w=Math.round(width*ratio),h=Math.round(height*ratio);
    if(canvas.width!==w || canvas.height!==h || !this.pixels){
      canvas.width=w;
      canvas.height=h;
      this.glow.width=Math.max(1,w>>2);
      this.glow.height=Math.max(1,h>>2);
      this.pixels=ctx.createImageData(w,h);
      this.dirty=true;
    }
    const now=performance.now();
    if(!this.dirty && end===this.previousEnd && zoom===this.previousZoom &&
       clock===this.previousClock && rate===this.previousRate && freeze)return;
    this.previousClock=clock;
    this.previousRate=rate;
    const density=freeze||!this.last?this.quality.density:this.quality.sample(now-this.last);
    const turns=clock*.02*rate;
    this.progress=turns-Math.floor(turns);
    this.last=now;
    this.dirty=false;
    this.previousZoom=zoom;
    this.previousEnd=end;
    const data=this.pixels.data;
    new Uint32Array(data.buffer).fill(0xff000000);
    const focal=this.lens=h*.849*zoom*Math.min(1,.39+.68*w/h);
    const route=approachCamera(path,entry);
    const altitude=limitElevation(this.altitude+route.lift+end*.22);
    const sin=this.sin=Math.sin(altitude),cos=this.cos=Math.cos(altitude);
    this.orbit=this.azimuth+route.turn;
    this.distance=12.58*(route.distance+.48*end);
    this.shift=.5+screenOffset(entry);
    const ax=Math.cos(this.orbit),az=Math.sin(this.orbit);
    const brightness=Math.max(.4,Math.min(1.8,focal/485))/density**.77;
    const curve=look.turns*tau/Math.expm1(look.swirlCurve);
    const count=Math.round(this.field.length*density);
    const trail=(1+1.32*end*end)*look.streak/.029;
    const spread=look.spread/2.5, holeSquared=look.hole**2;
    for(let i=0;i<count;i++){
      const star=this.field[i];
      const t=(star.start+this.progress)%1;
      const head=t+(1-t)*end;
      const steps=star.tail?5:1;
      const rgb=this.swatches[star.color<.12?2:star.color<.39?1:0];
      const arm=(star.i%look.arms)*tau/look.arms;
      let prevX=-1,prevY=0;
      for(let k=0;k<steps;k++){
        const p=head-star.tail*trail*(k/steps);
        if(p<.018 || p>.94)continue;
        const q=1-p;
        const a=arm+curve*Math.expm1(look.swirlCurve*p)+star.jitter*clamp((p-.5)/.42);
        const x=q*(look.outer*Math.cos(a)+star.dx*spread),z=q*(look.outer*Math.sin(a)+star.dz*spread);
        const well=1/(1+Math.pow((x*x+z*z)/holeSquared,look.steepness*.5));
        const spot=look.index===0?null:surface(look,x,z,clock);
        const spotZ=spot?.z??z;
        const y=.757+(spot?.y??-look.depth*well)+star.lift*(1-well);
        const depth=spotZ*ax+x*az;
        const d=this.distance-depth*cos-y*sin;
        if(d<.7){prevX=-1;continue;}
        const fx=w*this.shift+(x*ax-spotZ*az)*focal/d,fy=h*.5+(depth*sin-y*cos)*focal/d;
        const fromX=k>0?prevX:fx,fromY=k>0?prevY:fy;
        prevX=fx;prevY=fy;
        if(fx<0||fx>=w-1||fy<0||fy>=h-1||fromX<0||fromX>=w-1||fromY<0||fromY>=h-1)continue;
        const fade=clamp((.135+.36*sin-well)/.12);
        if(!fade)continue;
        const glow=star.brightness*brightness*(1-.86*end)*clamp(p/.68)**1.55*fade;
        const power=glow*(star.tail?100*(1-k/steps):183);
        const samples=star.tail?Math.min(48,Math.ceil(Math.max(Math.abs(fx-fromX),Math.abs(fy-fromY)))):1;
        for(let i=0;i<samples;i++){
          const px=fromX+(fx-fromX)*i/samples,py=fromY+(fy-fromY)*i/samples;
          const ix=px|0,iy=py|0,dx=px-ix,dy=py-iy;
          const base=(iy*w+ix)*4;
          for(let j=0;j<4;j++){
            const n=base+((j&1)+(j>1?w:0))*4;
            const v=power*((j&1)?dx:1-dx)*(j>1?dy:1-dy);
            data[n]+=v*rgb[0];
            data[n+1]+=v*rgb[1];
            data[n+2]+=v*rgb[2];
          }
        }
      }
    }
    ctx.putImageData(this.pixels,0,0);
    this.blur.clearRect(0,0,this.glow.width,this.glow.height);
    this.blur.drawImage(canvas,0,0,this.glow.width,this.glow.height);
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    const sky=ctx.createRadialGradient(w*this.shift,h*.49,0,w*this.shift,h*.49,h*.7);
    const tint=(level:number)=>'rgb('+this.swatches[1].map(c=>Math.round(c*level)).join(',')+')';
    sky.addColorStop(0,tint(44));sky.addColorStop(.51,tint(12));sky.addColorStop(1,look.background);
    ctx.fillStyle=sky;
    ctx.fillRect(0,0,w,h);
    ctx.globalAlpha=.44;
    ctx.filter='blur(7px)';
    ctx.drawImage(this.glow,0,0,w,h);
    ctx.restore();
  }
}
