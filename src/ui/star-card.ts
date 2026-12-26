import {setupDismiss} from './dialog-motion.js';
import {defaultFace,fonts} from '../core/fonts.js';
import {numberOf} from '../core/sky.js';
import type {Vortex} from '../engine/vortex.js';

export const cardHTML=`
  <dialog id="star-card" aria-label="Your star card">
    <button id="close-card" class="close" aria-label="Close star card">Close</button>
    <div class="card-frame"><img id="card-image" alt="" hidden /></div>
    <div class="card-menu">
      <p id="card-status" role="status"></p>
      <div class="card-actions">
        <a id="download-card" hidden>Download PNG</a>
        <button id="share-card" hidden>Share</button>
        <button id="retry-card" hidden>Try again</button>
      </div>
    </div>
  </dialog>`;

const width=1080,height=1920;
const hand='86px Face'+defaultFace;
const book='Face'+fonts.findIndex(f=>f.file==='cormorant-garamond');
const tag='26px Karla';
const ink='#fffbf6';
type Context=CanvasRenderingContext2D;
type Point={x:number;y:number};

// Fit both stars into a portrait crop, including when the source is landscape.
// Only the two sky layers are sampled. The form, links and all other DOM stay out.
function galaxy(ctx:Context,disk:HTMLCanvasElement,sky:HTMLCanvasElement,stars:readonly Point[],defaultGalaxy:boolean){
  const w=sky.clientWidth,h=sky.clientHeight;
  const dx=Math.max(1,...stars.map(p=>Math.abs(p.x-w/2)));
  const dy=Math.max(1,...stars.map(p=>Math.abs(p.y-h/2)));
  const scale=Math.max(width/w,Math.min(1590/h,462/dx,394/dy));
  const x=(width-w*scale)/2,y=(height-h*scale)/2;
  ctx.fillStyle='#050409';
  ctx.fillRect(0,0,width,height);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(disk,x,y,w*scale,h*scale);
  // The default Together portrait has a lilac disk. Preserve any chosen palette,
  // and add the actual lights afterwards so the two stars keep their own colors.
  if(defaultGalaxy&&stars.length===2){
    ctx.save();
    ctx.globalCompositeOperation='color';
    ctx.globalAlpha=.8;
    ctx.fillStyle='#b8a5cf';
    ctx.fillRect(x,y,w*scale,h*scale);
    ctx.restore();
  }
  ctx.drawImage(sky,x,y,w*scale,h*scale);
  // Blend the shorter edge of a landscape capture into the paper.
  const top=Math.max(0,y);
  const wash=ctx.createLinearGradient(0,top,0,height-top);
  wash.addColorStop(0,'#050409');
  wash.addColorStop(.18,'#05040988');
  wash.addColorStop(.36,'#05040900');
  wash.addColorStop(.61,'#05040900');
  wash.addColorStop(.86,'#050409c9');
  wash.addColorStop(1,'#050409');
  ctx.fillStyle=wash;
  ctx.fillRect(0,0,width,height);
}

function lettering(ctx:Context,labels:string[],mark:HTMLImageElement){
  const pair=labels.length===2;
  const center=width/2;
  ctx.textAlign='center';
  ctx.fillStyle=ink;
  ctx.font=hand;
  const lines=pair?['Two stars,','one orbit.']:['I left a little piece','of 2026 here.'];
  for(const [i,line] of lines.entries())ctx.fillText(line,center,332+i*108,950);

  // Keep both catalogue numbers the same size, even across a digit boundary.
  ctx.font='88px '+book;
  const gutter=pair?94:0;
  const natural=labels.reduce((sum,t)=>sum+ctx.measureText(t).width,0);
  ctx.font=Math.min(88,88*(960-gutter)/natural)+'px '+book;
  if(pair){
    const left=ctx.measureText(labels[0]).width,right=ctx.measureText(labels[1]).width;
    const split=center+(left-right)/2;
    ctx.fillText(labels[0],split-(left+gutter)/2,1492);
    ctx.fillText(labels[1],split+(right+gutter)/2,1492);
    ctx.fillStyle='#c69be3';
    ctx.save();
    ctx.translate(split,1465);
    ctx.beginPath();
    ctx.moveTo(0,-19);
    for(let i=0;i<4;i++){
      ctx.quadraticCurveTo(2,-2,19,0);
      ctx.rotate(Math.PI/2);
    }
    ctx.fill();
    ctx.restore();
  }else ctx.fillText(labels[0],center,1492);

  const caption=pair?'LEFT TOGETHER · 2026':'MY LAST STAR';
  ctx.fillStyle=pair?'#e6cefe':'#f3d5a1';
  ctx.font=tag;
  const advances=Array.from(caption,t=>ctx.measureText(t).width+7);
  let pen=center-advances.reduce((a,b)=>a+b)/2;
  for(const [i,size] of advances.entries()){
    ctx.fillText(caption[i],pen+size/2,1556);
    pen+=size;
  }

  ctx.fillStyle=ink;
  ctx.font='46px '+book;
  const brand='The Last Star';
  const start=center-(ctx.measureText(brand).width+80)/2;
  ctx.drawImage(mark,start,1678,64,64);
  ctx.textAlign='left';
  ctx.fillText(brand,start+80,1724);
}

let assets:Promise<HTMLImageElement>|undefined;
function cardAssets(){
  if(!assets){
    const mark=new Image(64,64);
    mark.src='/new.png';
    assets=Promise.all([mark.decode(),document.fonts.load(hand),document.fonts.load('88px '+book),document.fonts.load(tag)])
      .then(()=>mark).catch(error=>{assets=undefined;throw error});
  }
  return assets;
}

async function artwork(vortex:Vortex,labels:string[],current:()=>boolean){
  const mark=await cardAssets();
  if(!current())return;
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  try{
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw new Error('Canvas unavailable');
    // Find my star can open directly on a cold GPU. A companion may also be
    // flying in. Wait for both to be in frame before taking the single snapshot.
    let ready=false;
    for(let attempt=0;!ready&&attempt<45;attempt++){
      if(!current())return;
      vortex.captureFrame((disk,sky,stars)=>{
        if(stars.length!==labels.length||stars.some(p=>p.x<=0||p.y<=0||p.x>=sky.clientWidth||p.y>=sky.clientHeight))return;
        galaxy(ctx,disk,sky,stars,vortex.defaultGalaxy);
        ready=true;
      });
      if(!ready)await new Promise(resolve=>setTimeout(resolve,110));
    }
    if(!ready)throw new Error('Sky unavailable');
    lettering(ctx,labels,mark);
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw new Error('PNG unavailable');
    return new File([blob],'The-Last-Star-'+labels.join('-')+'.png',{type:blob.type});
  }finally{canvas.width=canvas.height=1}
}

export class StarCard {
  private labels:string[]=[];
  private sample=false;
  private request=0;
  private url='';
  private dialog:HTMLDialogElement;
  private image:HTMLImageElement;
  private status:HTMLElement;
  private button:HTMLButtonElement;
  private download:HTMLAnchorElement;
  private share:HTMLButtonElement;
  private retry:HTMLButtonElement;

  constructor(root:HTMLElement,private vortex:Vortex){
    this.dialog=root.querySelector<HTMLDialogElement>('#star-card')!;
    this.image=root.querySelector<HTMLImageElement>('#card-image')!;
    this.status=root.querySelector<HTMLElement>('#card-status')!;
    this.button=root.querySelector<HTMLButtonElement>('#make-card')!;
    this.download=root.querySelector<HTMLAnchorElement>('#download-card')!;
    this.share=root.querySelector<HTMLButtonElement>('#share-card')!;
    this.retry=root.querySelector<HTMLButtonElement>('#retry-card')!;
    root.querySelector('#try-star')!.addEventListener('click',()=>{
      if(matchMedia('(min-width:781px) and (pointer:fine)').matches)void cardAssets().catch(()=>{});
    });
    this.button.onclick=this.retry.onclick=()=>void this.prepare();
    setupDismiss(this.dialog,root.querySelector<HTMLElement>('#close-card')!);
    this.dialog.onclose=()=>{if(!this.open)this.clear()};
  }
  get open(){return this.dialog.open}
  update(id:number,partner:number,sample:boolean){
    this.sample=sample;
    this.button.hidden=!id;
    const labels=id?(partner?[id,partner].sort((a,b)=>a-b):[id]).map(numberOf):[];
    if(labels.join()===this.labels.join())return;
    this.labels=labels;
    if(!id)this.close();
    else if(this.open)void this.prepare();
  }
  private clear(){
    this.request++;
    this.image.hidden=this.download.hidden=this.share.hidden=this.retry.hidden=true;
    this.dialog.classList.remove('card-ready');
    this.image.removeAttribute('src');
    this.download.removeAttribute('href');
    this.share.onclick=null;
    if(this.url)URL.revokeObjectURL(this.url);
    this.url='';
  }
  close(){
    this.dialog.close();
    this.clear();
  }
  private async prepare(){
    this.clear();
    const request=this.request;
    const current=()=>request===this.request&&this.open;
    this.status.textContent='Preparing your card…';
    if(!this.open)this.dialog.showModal();
    try{
      // Let the loading state paint before the synchronous GPU snapshot.
      if(matchMedia('(min-width:781px) and (pointer:fine)').matches){
        await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
        if(!current())return;
      }
      const file=await artwork(this.vortex,this.labels,current);
      if(!file||!current())return;
      this.url=URL.createObjectURL(file);
      this.image.src=this.url;
      this.image.alt='The Last Star · '+this.labels.join(' and ');
      await this.image.decode();
      if(!current())return;
      this.image.hidden=false;
      this.dialog.classList.add('card-ready');
      this.download.href=this.url;
      this.download.download=file.name;
      this.download.hidden=false;
      this.status.textContent=this.sample?'Sample card · No star saved':'Your words stay private.';
      const payload={files:[file],title:'The Last Star'};
      if(typeof navigator.share==='function'&&navigator.canShare?.(payload)){
        this.share.hidden=false;
        this.share.onclick=async()=>{
          try{await navigator.share(payload)}
          catch(error){
            if(current()&&!(error instanceof DOMException&&error.name==='AbortError'))
              this.status.textContent='Sharing unavailable. Download the PNG instead.';
          }
        };
      }
    }catch{
      if(!current())return;
      this.status.textContent='Couldn’t capture the sky. Try again in a moment.';
      this.retry.hidden=false;
    }
  }
}
