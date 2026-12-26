import {createDeterministicRng} from './motion.js';
import {clamp,smooth} from './galaxies.js';

export const orbitLimit=8;
export const rotationSeconds=36;
const fadeSeconds=1.6;
export const tones=['#ffe9af','#f79b68','#a4e8ff','#c1afff','#ffd1de','#baf8d1','#ffb5a2','#87e7de','#ffefe5','#8da9ff','#efabf9','#ffdb78'];
const mod=(n:number,m:number)=>((n%m)+m)%m;
export const toneOf=(id:number)=>(Math.imul(id,2654435761)>>>0)%tones.length;
export const sharedPhase=(id:number,clock:number)=>id*2.399963229728653+(clock%rotationSeconds)*(2*Math.PI/rotationSeconds);
export const sharedRadius=(id:number)=>2.72+(id*1.91017%5.42);

export type Visitor={
  id:number; progress:number; opacity:number; start:number; duration:number;
  side:number; height:number; retire:number;
};

/** A curved approach with zero residual velocity relative to the moving orbit. */
export function arrivalPoint(t:number,side:number,height:number,w:number,h:number,x:number,y:number){
  const edge=side<0?-20:w+20;
  const remaining=(1-t)**2;
  const bend=(height-.5)*Math.min(h,w)*1.7;
  return {x:x+(edge-x)*remaining*(1+.65*t),y:y+(height*h-y+bend*t)*remaining};
}

/** Orbital angles follow the shared clock. Visits follow time spent watching.
 * Only the newest few releases are queued, even after a large count jump. */
export class SharedOrbits{
  readonly stars:Visitor[]=[];
  private recent:number[]=[];
  private cursor=0;
  private total=-1;
  private watched=0;
  private next=11.4;
  private wave=0;
  private random=createDeterministicRng();
  reset(){
    this.stars.length=this.recent.length=0;
    this.total=-1;
    this.watched=this.wave=0;
    this.next=11.4;
  }
  preview(){this.next=.85}

  private take(self:number,partner:number){
    if(!this.total||this.stars.length>=orbitLimit)return 0;
    const free=(id:number)=>id!==self&&id!==partner&&!this.stars.some(s=>s.id===id);
    while(this.recent.length){
      const id=this.recent.pop()!;
      if(free(id))return id;
    }
    // At most eight visible identities and two pinned ones can be skipped.
    for(let i=0;i<Math.min(this.total,orbitLimit+3);i++){
      this.cursor=this.cursor%this.total+1;
      if(free(this.cursor))return this.cursor;
    }
    return 0;
  }

  sample(total:number,clock:number,watchSeconds:number,self=0,partner=0,reduced=false){
    if(total<this.total)this.reset();
    const first=this.total<0;
    const available=total-Number(self>0&&self<=total)-Number(partner>0&&partner!==self&&partner<=total);
    const base=Math.min(orbitLimit-2,Math.max(0,available-(available>=4?2:1)));
    if(first){
      const seed=Math.floor(clock/rotationSeconds);
      this.cursor=mod(seed,Math.max(total,1));
      this.random=createDeterministicRng(seed);
    }else if(total>this.total){
      for(let id=Math.max(this.total+1,total-orbitLimit+1);id<=total;id++)this.recent.push(id);
      if(this.recent.length>orbitLimit)this.recent.splice(0,this.recent.length-orbitLimit);
    }
    this.total=total;
    const still=reduced||clock>=-60;
    if(!still)this.watched+=watchSeconds;
    const now=this.watched;
    const stars=this.stars;
    for(let i=stars.length-1;i>=0;i--){
      const s=stars[i];
      if(s.id===self||s.id===partner||now>=s.retire+fadeSeconds||(still&&s.start>now)){
        stars.splice(i,1);
        continue;
      }
      if(still){s.start=-Infinity;s.retire=Infinity}
      s.progress=clamp((now-s.start)/s.duration);
      s.opacity=now<s.start?0:1-smooth((now-s.retire)/fadeSeconds);
    }
    if(first||reduced){
      const size=clock>=-60&&!reduced?Math.min(available,orbitLimit):base;
      while(stars.length<size){
        const id=this.take(self,partner);
        if(!id)break;
        stars.push({id,progress:1,opacity:1,start:-Infinity,duration:1,side:0,height:.5,retire:Infinity});
      }
    }
    if(!still&&watchSeconds>0&&now>=this.next&&clock< -65){
      const count=this.wave===0||this.random()<.38?2:1;
      const upper=this.wave===0||this.random()<.55;
      for(let j=0;j<count;j++){
        const id=this.take(self,partner);
        if(!id)break;
        const delay=j*(.94+.27*this.random());
        const height=(upper===(j===0) ? .24 : .57)+this.random()*.085;
        stars.push({id,progress:0,opacity:j?0:1,start:now+delay,duration:2.9+.52*this.random(),side:0,height,retire:Infinity});
      }
      // Let the newcomers settle before the oldest background lights recede.
      for(let j=0;j<stars.length-base;j++)stars[j].retire=now+5.1+j*.71;
      this.wave++;
      this.next=now+10.8+this.random()*2.8;
    }
    return stars;
  }
}
