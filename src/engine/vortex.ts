import type {Release} from '../ui/word-release.js';
import {flightPoint,wordPoint} from '../core/flight.js';
import {makeLightSet,tintedLight} from './light.js';
import {arrivalPoint,SharedOrbits,sharedPhase,sharedRadius,toneOf,tones} from '../core/orbits.js';
import {binaryOrbit} from '../core/finale.js';
import {CanvasGalaxy} from './canvas-galaxy.js';
import {clamp,galaxyLook,orbitPoint,sink,smooth,travel,type Point} from '../core/galaxies.js';
import {createDeterministicRng} from '../core/motion.js';
type Galaxy=ReturnType<typeof import('./galaxy').createGalaxyScene>;
const tau=Math.PI*2;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const rand=createDeterministicRng(20261231);
type ScreenPoint={x:number;y:number;time:number};

function supportsGPU(){
  const canvas=document.createElement('canvas');
  try {
    const gl=canvas.getContext('webgl2');
    if(!gl)return {gpu:false,software:false};
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    const name=info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return {gpu:true,software:/swiftshader|llvmpipe|software|softpipe|basic render/i.test(name)};
  }catch{return {gpu:false,software:false}}
}

/** A quiet star stream and one continuously projected galaxy, sharing a camera. */
export class Vortex {
  private galaxy?:Galaxy;
  private fallback?:CanvasGalaxy;
  private canvas=document.createElement('canvas');
  private ctx=this.canvas.getContext('2d')!;
  private loading=false;
  private ready=false;
  private disposed=false;
  private frozen=false;
  private coveredAt:number|null=null;
  private needsSnapshot=false;
  private pendingResize=false;
  setCovered(covered:boolean,now:number){
    this.galaxy?.setCovered(covered);
    if(covered){
      this.coveredAt=now;
      this.needsSnapshot=!this.ready||!!this.companion&&now-this.pairedAt<2750;
    }else if(this.coveredAt!==null){
      if(this.flightStart)this.flightStart+=now-this.coveredAt;
      this.coveredAt=null;
      if(this.pendingResize)this.fit();
      this.last=0;
      this.history=[];
    }
  }
  private reduced=false;
  private zoom=1;
  private starScale=1;
  private speed=1;
  private view=0;
  private look=galaxyLook();
  private time=Infinity;
  private arrival=0;
  private atGalaxy=false;
  private hero=false;
  private flightStart=0;
  private phase=0;
  private worldTime=0;
  private breath=0;
  private last=0;
  private drift=0;
  private count=-1;
  private id=0;
  private companion=0;
  private pairedAt=0;
  private shared=new SharedOrbits();
  private incoming=-1;
  private glows=tones.map(tintedLight);
  private release?:Release;
  private travelStart=0;
  private path=0;
  private lights=makeLightSet(this.look);
  private lastAlpha=-1;
  private entryPct=-1;
  private sinkPct=-1;
  private interactive=false;
  private history:ScreenPoint[]=[];
  private primary={x:0,y:0};
  private secondary={x:0,y:0};
  get defaultGalaxy(){return this.look.seed===0&&this.look.index===0}
  captureFrame(draw:(disk:HTMLCanvasElement,sky:HTMLCanvasElement,stars:ReadonlyArray<{x:number;y:number}>)=>void){
    if(!this.ready||!this.atGalaxy||this.disposed)return false;
    if(this.pendingResize)this.fit();
    // A companion can join during a menu. Render just one settled portrait
    // on demand instead of playing the entire orbit behind the dialog.
    if(this.needsSnapshot&&this.coveredAt!==null){
      this.paint(Math.max(performance.now(),this.pairedAt+2750),this.reduced,this.worldTime,true);
      this.needsSnapshot=false;
    }
    const capture=(disk:HTMLCanvasElement)=>draw(disk,this.canvas,this.companion?[this.primary,this.secondary]:[this.primary]);
    if(this.fallback){capture(this.fallback.canvas);return true}
    return this.galaxy?.capture(capture)??false;
  }
  private stars=Array.from({length:210},()=>({x:rand(),y:rand(),z:rand(),a:rand()*tau,s:rand()}));
  private observer:ResizeObserver;
  private w=1;
  private h=1;
  private scale=1;
  constructor(private layer:HTMLElement,sky:HTMLElement){
    sky.replaceChildren(this.canvas);
    this.observer=new ResizeObserver(()=>{
      if(this.coveredAt!==null)this.pendingResize=true;
      else this.fit();
    });
    this.observer.observe(sky);
    this.fit();
  }
  private fit(){
    this.pendingResize=false;
    this.needsSnapshot=true;
    this.w=this.canvas.clientWidth||1;
    this.h=this.canvas.clientHeight||1;
    this.scale=Math.min(2,devicePixelRatio||1);
    this.canvas.width=Math.round(this.w*this.scale);
    this.canvas.height=Math.round(this.h*this.scale);
    this.history=[];
  }
  async prepareReturn(){
    void this.prepare();
    const start=performance.now();
    while(!this.ready&&!this.disposed){
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
      if(!this.ready&&performance.now()-start>4500)this.useCanvas();
    }
  }
  async prepare(){
    if(this.loading||this.disposed)return;
    this.loading=true;
    const support=supportsGPU();
    if(!support.gpu){this.useCanvas();return}
    try{
      const {createGalaxyScene}=await import('./galaxy.js');
      if(this.disposed)return;
      if(this.fallback)return;
      this.galaxy=createGalaxyScene(this.layer,support.software,()=>{
        this.ready=true;this.layer.dataset.ready='true';
      },()=>this.useCanvas());
      this.galaxy.setCovered(this.coveredAt!==null);
      this.galaxy.setLook(this.look);
      this.galaxy.setView(this.view);
    }catch{this.useCanvas()}
  }
  private useCanvas(){
    if(this.disposed||this.fallback)return;
    this.fallback=new CanvasGalaxy(this.layer);
    this.fallback.setLook(this.look);
    this.fallback.setView(this.view);
    this.ready=true;
    this.layer.dataset.ready='canvas';
  }
  setStyle(scale:number,speed:number,index:number,seed:number,view:number,starScale:number){
    this.starScale=starScale;
    this.zoom=scale;
    this.speed=speed;
    if(index!==this.look.index || seed!==this.look.seed){
      this.look=galaxyLook(index,seed);
      this.lights=makeLightSet(this.look);
      this.layer.dataset.profile=String(index);
      this.layer.dataset.variation=String(seed);
      this.galaxy?.setLook(this.look);
      this.fallback?.setLook(this.look);
      this.history=[];
    }
    if(this.view!==view){
      this.view=view;
      this.galaxy?.setView(view);
      this.fallback?.setView(view);
      this.history=[];
    }
  }
  setBreath(value:number){this.breath=value}
  setCount(n:number){
    if((n<0)!==(this.count<0))this.shared.reset();
    this.count=n;
  }
  identify(id:number,companion:number){
    if(this.id===id&&this.companion===companion)return;
    if(id!==this.id)this.history=[];
    this.id=id;
    this.companion=companion;
    this.pairedAt=performance.now();
    this.needsSnapshot=true;
  }
  launch(release:Release,path:number){
    void this.prepare();
    this.flightStart=performance.now();
    this.release=release;
    this.path=path;
    this.travelStart=release.gather;
    this.arrival=0;
    this.atGalaxy=false;
    this.history=[];
    this.hero=true;
    this.phase=0;
  }
  previewArrivals(){this.shared.preview()}
  settle(){
    this.arrival=1;
    this.atGalaxy=true;
    this.flightStart=0;
    this.release=undefined;
    this.hero=true;
    void this.prepare();
  }
  update(time:number,paused:boolean,reduced:boolean){
    this.time=time;
    this.reduced=reduced;
    this.frozen=paused;
    if(time>0 && time<=61&&!this.flightStart&&!this.atGalaxy)this.settle();
  }
  reset(){
    this.frozen=false;
    this.shared.reset();
    this.history=[];
    this.time=Infinity;
    this.atGalaxy=this.hero=false;
    this.flightStart=this.arrival=this.phase=0;
    this.history=[];
    this.release=undefined;
    this.galaxy?.update(false,false,false,1,1,0,0);
    this.galaxy?.reset();
    this.galaxy?.setView(this.view);
    this.fallback?.reset();
    this.fallback?.setView(this.view);
    this.entryPct=this.sinkPct=-1;
    this.lastAlpha=0;
    this.interactive=false;
    this.layer.style.opacity='0';
    this.layer.classList.remove('interactive');
    this.incoming=-1;
    delete this.layer.dataset.incoming;
    delete this.layer.dataset.entry;
    delete this.layer.dataset.absorbed;
    delete this.canvas.dataset.star;
  }
  private light(x:number,y:number,r:number,power:number,tone=0){
    if(power<.002||r<=0||x<-60||x>this.w+60||y<-60||y>this.h+60)return;
    const size=r*6;
    this.ctx.globalAlpha=clamp(power);
    this.ctx.drawImage(this.lights.lights[tone],x-size,y-size,size*2,size*2);
  }

  /** Little stars linger just long enough to read the word-by-word rhythm. */
  private dissolve(age:number){
    const release=this.release;
    if(!release)return;
    const {style,stars,gather}=release;
    if(age>gather+.05){this.release=undefined;return}
    const w=this.w,h=this.h;
    const scale=Math.min(1,Math.sqrt(15/Math.max(1,stars.length)));
    for(const star of stars){
      const local=age-star.delay;
      if(local<0)continue;
      const finish=gather-(gather-1.52-star.delay)*.27;
      const converge=clamp((local-.52)/(finish-star.delay-.52));
      const bend=wordPoint(style,converge,star.order,star.x-w*.5,star.y-h*.5,Math.min(w,h));
      const x=bend.x+w*.5,y=bend.y+h*.5;
      if(local<1.09){
        for(const g of star.grains){
          const t=clamp((local-g.lag)/.86);
          if(t<=0||t>=1)continue;
          const air=Math.sin(t*Math.PI);
          const wind=style===1?.24:style===2?.81:style===3?1.32:.69;
          const q=1-smooth(t);
          const dx=g.x*q+air*(g.dx*wind+(style===3?g.y*.9:0));
          const dy=g.y*q+air*(g.dy*wind-(style===2?26:style===3?Math.sin(star.order*11)*17:4));
          this.light(x+dx,y+dy,g.size*(1-.43*t),air*.78,g.tone);
        }
      }
      const bead=smooth((local-.16)/.54)*(1-smooth((converge-.86)/.14));
      if(bead>0){
        const radius=(1.19+1.16*scale+Math.sin(converge*Math.PI)*.47)*this.starScale;
        this.light(x,y,radius*2.6,bead*.24,1);
        this.light(x,y,radius,bead);
        this.light(x,y,radius*.58,bead);
      }
    }
  }
  private point(a:number,r:number,end:number){
    const p=orbitPoint(this.look,a,r,end,this.worldTime);
    const graphics=this.fallback||this.galaxy;
    const q:Point=graphics&&this.ready?graphics.project(p):{x:.5+.26*Math.cos(a),y:.5+.1*Math.sin(a),z:0};
    return {x:q.x*this.w,y:q.y*this.h};
  }
  paint(now:number,reduced:boolean,epoch:number,covered=false){
    if(this.disposed||document.hidden)return;
    const dt=this.last?Math.min(.115,(now-this.last)/1000):0;
    this.last=now;
    this.reduced=reduced;
    const age=this.flightStart?(now-this.flightStart)/1000:0;
    const elapsed=age-this.travelStart;
    if(this.flightStart)this.arrival=reduced?smooth(age/.86):travel(elapsed+.95);
    const entry=reduced&&this.flightStart?1:this.arrival;
    const end=reduced?0:sink(this.time);
    const active=(this.atGalaxy||!!this.flightStart)&&this.time>0;
    const seconds=this.time<=60?-this.time:epoch;
    const clock=reduced?0:seconds;
    const fade=smooth(this.time/(reduced?1.3:.52));
    const alpha=active&&this.ready?(reduced?this.arrival:smooth(entry/.53))*fade:0;
    if(this.atGalaxy||this.flightStart){
      const e=Math.round(entry*100),s=Math.round(end*100);
      if(this.entryPct!==e){this.entryPct=e;this.layer.dataset.entry=String(e)}
      if(this.sinkPct!==s){this.sinkPct=s;this.layer.dataset.absorbed=String(s)}
    }
    const visible=active&&entry>0;
    if(this.galaxy&&!this.fallback)this.galaxy.update(visible,this.frozen,reduced,this.zoom,this.speed,end,entry,this.path,clock);
    if(this.fallback&&visible)this.fallback.draw(end,this.frozen||reduced,this.zoom,this.speed,entry,this.path,clock);
    if(this.lastAlpha!==alpha){
      this.layer.style.opacity=String(alpha);
      this.lastAlpha=alpha;
    }
    const interactive=alpha>.7&&entry>.9;
    if(this.interactive!==interactive){
      this.interactive=interactive;
      this.layer.classList.toggle('interactive',interactive);
    }
    const ctx=this.ctx,w=this.w,h=this.h;
    ctx.setTransform(this.scale,0,0,this.scale,0,0);
    ctx.clearRect(0,0,w,h);
    if(!fade)return;
    this.worldTime=clock;
    if(!covered&&!this.frozen&&!reduced){
      this.drift+=dt*this.speed*(15+this.breath*5);
      if(active)this.phase+=dt*.38*this.speed*smooth((entry-.51)/.42);
    }
    const transit=Math.sin(Math.PI*entry);
    const rush=reduced?0:smooth((10-this.time)/9);
    const open=1-end;
    const count=Math.round(Math.min(176,Math.max(52,(w*h)/7700)));
    ctx.globalCompositeOperation='lighter';
    for(let i=0;i<count;i++){
      const s=this.stars[i],depth=.23+s.z**2*1.28;
      const width=w+130;
      const x=((s.x*width+this.drift*depth-(reduced?0:width*entry*depth*1.6))%width+width)%width-65;
      const y=s.y*h+Math.sin(this.drift*.007+s.a)*6+(s.y-.5)*h*transit*.22;
      const twinkle=.74+.26*Math.sin(this.drift*(.047+s.s*.067)+s.a);
      const space=clamp(Math.hypot((x/w-.5)*2,(y/h-.5)*3));
      const power=(.22+.64*s.z)*twinkle*(.32+.68*space)*(1-.57*entry)*fade;
      const tone=s.s<.15?2:s.s<.42?1:0;
      if(transit>.04&&s.z>.48){
        const len=transit*depth*Math.min(70,w*.068);
        ctx.globalAlpha=power*.66;
        ctx.drawImage(this.lights.traces[tone],x,y-.55,len,.6+s.z*.59);
      }
      const dx=x-w*.5,dy=y-h*.5;
      const twist=end*2.46*(.88+s.z*.24);
      const sx=end?w*.5+open*(dx*Math.cos(twist)-dy*Math.sin(twist)):x;
      const sy=end?h*.5+open*(dx*Math.sin(twist)+dy*Math.cos(twist)):y;
      if(rush>0&&s.z>.45){
        const tail=rush*(.035+s.z*.058)*open;
        ctx.beginPath();ctx.moveTo(sx,sy);
        ctx.lineTo(sx+tail*(sx-w*.5+(sy-h*.5)*1.75),sy+tail*(sy-h*.5-(sx-w*.5)*1.75));
        ctx.strokeStyle=tone===2?this.look.accent:this.look.color;
        ctx.lineWidth=.35+s.z*.52;ctx.globalAlpha=power*.67;ctx.stroke();
      }
      this.light(sx,sy,.39+1.27*s.z**3,1.09*power*open,tone);
    }
    if(this.flightStart&&!reduced)this.dissolve(age);
    if(active&&alpha>.05){
      // A negative total belongs only to the explicitly local rehearsal scenes.
      const total=this.count<0?4096:this.count;
      const watching=this.atGalaxy&&!this.frozen&&!covered;
      const shared=this.shared.sample(total,clock,watching?dt:0,this.id,this.companion,reduced);
      const span=clamp((6.6*w/h/this.zoom-2.72)/5.42);
      let incoming=0;
      for(const star of shared){
        const id=star.id;
        const strength=star.opacity*alpha*open;
        if(strength<.003)continue;
        const radius=2.72+(sharedRadius(id)-2.72)*span;
        const p=this.point(sharedPhase(id,clock),radius,end);
        const tint=toneOf(id);
        let boost=0;
        if(star.progress<1){
          incoming++;
          // Pick the edge once, then follow the projected orbit even through camera drags.
          if(!star.side){
            const landing=this.point(sharedPhase(id,clock+star.duration),radius,end);
            star.side=landing.x>w*.5?-1:1;
          }
          const t=star.progress;
          boost=1-smooth((t-.58)/.42);
          const targetX=p.x,targetY=p.y;
          const head=arrivalPoint(t,star.side,star.height,w,h,targetX,targetY);
          let prev=head;
          ctx.lineCap='round';
          ctx.strokeStyle=tones[tint];
          for(let i=1;i<=12&&boost>.01;i++){
            const past=t-i*.022/star.duration;
            if(past<0)break;
            const tail=arrivalPoint(past,star.side,star.height,w,h,targetX,targetY);
            const q=1-i/13;
            ctx.globalAlpha=strength*boost*q*q*.64;
            ctx.lineWidth=.35+q*1.1;
            ctx.beginPath();ctx.moveTo(prev.x,prev.y);ctx.lineTo(tail.x,tail.y);ctx.stroke();
            if(i%3===0)this.light(tail.x,tail.y,1.4*q,strength*boost*.33*q,1);
            prev=tail;
          }
          p.x=head.x;p.y=head.y;
        }
        if(p.x< -24||p.y< -24||p.x>w+24||p.y>h+24)continue;
        const size=(10+(id%5)*1.1+boost*9)*this.starScale*open;
        ctx.globalAlpha=clamp(strength*.86);
        ctx.drawImage(this.glows[tint],p.x-size,p.y-size,size*2,size*2);
        this.light(p.x,p.y,size*.094,strength*.9);
        if(boost)this.light(p.x,p.y,size*.24,strength*.28*boost,1);
      }
      if(this.incoming!==incoming){
        this.incoming=incoming;
        this.layer.dataset.incoming=String(incoming);
      }
    }
    if(!this.hero||!active)return;
    const pair=binaryOrbit(this.id,this.companion,clock);
    const orbitRadius=Math.min(4.42,Math.max(2.24,6.9*(w/h)/this.zoom))*(this.id?pair.radius:1);
    const angle=(this.id?pair.phase:2.76+this.phase)-(1-entry)*.92;
    const orbit=this.point(angle,orbitRadius,end);
    const path=flightPoint(this.path,elapsed,entry);
    const join=this.atGalaxy?1:reduced?entry:path.join;
    let x=mix(w*path.x,orbit.x,join);
    let y=mix(h*path.y,orbit.y,join);
    // The same member keeps the same halo in both browsers. Only the viewer’s star trails dust.
    const guest=this.companion>0&&this.id>this.companion;
    if(this.companion&&join>0){
      const meet=reduced||Number.isFinite(this.time)?1:smooth((now-this.pairedAt)/2750)*smooth((entry-.7)/.30);
      const unit=Math.min(w,h);
      const r=Math.min(33,Math.max(17,.04*unit))*this.starScale*open;
      const dx=Math.cos(pair.wobble)*r,dy=Math.sin(pair.wobble)*r*.63-dx*.22;
      const approach=(1-meet)*unit;
      const secondX=orbit.x+dx+approach*.38;
      const secondY=orbit.y+dy-approach*(.15+.16*Math.sin(meet*Math.PI));
      const firstX=orbit.x-dx*meet,firstY=orbit.y-dy*meet;
      x=mix(w*path.x,guest?secondX:firstX,join);
      y=mix(h*path.y,guest?secondY:firstY,join);
      const bx=guest?firstX:secondX,by=guest?firstY:secondY;
      this.secondary.x=bx;this.secondary.y=by;
      const power=fade*open*(guest?join:reduced||Number.isFinite(this.time)?1:smooth((now-this.pairedAt)/650));
      if(!reduced&&meet>.52){
        ctx.beginPath();ctx.moveTo(bx,by);
        ctx.quadraticCurveTo(orbit.x-dy*.5,orbit.y+dx*.5,x,y);
        ctx.strokeStyle=this.look.color;ctx.lineWidth=.63;
        ctx.globalAlpha=power*.29*smooth((meet-.52)/.48);ctx.stroke();
      }
      this.light(bx,by,9*this.starScale,power*.36,guest?1:2);
      this.light(bx,by,4*this.starScale,power*.86,guest?0:1);
      this.light(bx,by,2.63*this.starScale,power);
      this.light(bx,by,1.73*this.starScale,power);
    }
    this.primary.x=x;this.primary.y=y;
    const appear=this.atGalaxy?1:reduced?this.arrival:smooth((elapsed+.51)/.52);
    const energy=appear*fade*(1-smooth((end-.63)/.35));
    const flash=this.atGalaxy?0:2.24*Math.exp(-((elapsed-.04)**2)/.086);
    const size=this.starScale*(reduced?3:3.15+1.11*transit+Math.sin(this.worldTime*2.4)*.28+flash)*(1-.69*end);
    if(!covered&&!reduced&&!this.frozen&&energy>.01){
      const latest=this.history[0];
      if(latest&&(now-latest.time>96||Math.hypot(x-latest.x,y-latest.y)>w*.17))this.history=[];
      this.history.unshift({x,y,time:now});
      const life=340+transit*155+rush*470;
      while(this.history.length>1&&now-this.history[this.history.length-1].time>life)this.history.pop();
      ctx.lineCap='round';
      for(let i=this.history.length-1;i>0;i--){
        const a=this.history[i-1],b=this.history[i],q=1-(now-b.time)/life;
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
        ctx.globalAlpha=energy*q*q*.61;
        ctx.lineWidth=q*size*.72;ctx.strokeStyle=i<this.history.length*.45?this.look.color:this.look.edgeColor;
        ctx.stroke();
        if(i%3===0)this.light(b.x,b.y,size*q,energy*.19*q,1);
      }
    }
    // Same tint and light falloff as the disk, with a brighter core and its own fine dust.
    this.light(x,y,size*3.3,energy*(guest?.38:.28),guest?2:1);
    this.light(x,y,size*1.58,energy*(guest?.82:.49),guest?1:0);
    this.light(x,y,size,energy);
    this.light(x,y,size*.67,energy);
    for(let i=0;i<11&&!reduced;i++){
      const a=i*2.4+this.worldTime*(1+.19*(i%3)),r=(2.3+i*.34)*size;
      this.light(x+r*Math.cos(a),y+r*Math.sin(a)*.62,size*(.12+(i%4)*.034),energy*(.37+transit*.27),i%4===0?2:0);
    }
    const state=join>.995?'orbit':path.launch>.02?'travelling':'forming';
    if(this.canvas.dataset.star!==state)this.canvas.dataset.star=state;
    ctx.globalAlpha=1;
  }
  dispose(){
    this.disposed=true;
    this.galaxy?.destroy();this.fallback?.dispose();
    this.observer.disconnect();this.canvas.remove();
  }
}
