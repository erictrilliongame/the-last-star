import {clamp, smooth} from './galaxies.js';

export const wordStyles=['Stardust','Recede','Float','Ripple'] as const;
export const paths=['Glide','Swoop','Spiral','Slingshot'] as const;
const segmenter=typeof Intl.Segmenter==='function'
  ?new Intl.Segmenter('en',{granularity:'word'}):null;

/** UTF-16 offsets match DOM ranges. Preserve all original spacing and punctuation. */
export function wordsOf(text:string) {
  const words:{start:number;end:number}[]=[];
  for(const block of text.matchAll(/\S+/gu)){
    const start=block.index!;
    if(!segmenter){words.push({start,end:start+block[0].length});continue}
    let left=start,found=false;
    for(const token of segmenter.segment(block[0])){
      if(!token.isWordLike&&!/\p{Extended_Pictographic}/u.test(token.segment))continue;
      if(found){
        words.push({start:left,end:start+token.index});
        left=start+token.index;
      }
      found=true;
    }
    words.push({start:left,end:start+block[0].length});
  }
  return words;
}

/** Absolute timing in seconds. A long paragraph still resolves in under three seconds. */
export function wordTiming(style:number,i:number,count:number) {
  const spread=Math.min(1.22,Math.max(0,count-1)*.175);
  const order=count<2?0:i/(count-1);
  const delay=count<2?0:spread*(style===1 ? 1-order :
    style===3 ? Math.abs(2*i-count+1)/(count-1) : order);
  const gather=spread+1.52;
  return {delay,gather,order};
}

export type FlightPoint={x:number;y:number};
export function wordPoint(style:number,t:number,order:number,x:number,y:number,unit:number){
  const move=smooth(t),wave=Math.sin(move*Math.PI),side=(order-.5)*2;
  const turn=style===0?move*1.28:style===3?-move*1.65:0;
  const coast=style===1?1-move**.72:1-move;
  const dx=style===2?Math.sin(order*5+move*2)*.04:style===1?.08:0;
  const dy=style===2?-.16:style===3?-.105*Math.cos(side*4.2):style===1?-.047:side*.038-.045;
  return {
    x:coast*(x*Math.cos(turn)-y*Math.sin(turn))+dx*unit*wave,
    y:coast*(y*Math.cos(turn)+x*Math.sin(turn))+dy*unit*wave,
  };
}

/** Flight is screen-relative until the star joins the projected 3D orbit. */
export function flightPoint(path:number,seconds:number,arrival:number){
  const launch=smooth(seconds/2.42);
  const u=smooth(seconds/5.45);
  const arch=Math.sin(u*Math.PI);
  const turn=u*Math.PI*3.2;
  let x=.5+.228*launch-.08*arrival;
  let y=.5-.041*Math.sin(launch*Math.PI)+.02*launch;
  if(path===1){
    x+=.046*arch;
    y+=.167*Math.sin(u*Math.PI*1.82)*Math.sqrt(Math.max(0,arch));
  }else if(path===2){
    x+=arch*.091*Math.cos(turn);
    y-=arch*.137*Math.sin(turn);
  }else if(path===3){
    x+=.081*arch*Math.cos(u*Math.PI*2);
    y-=.196*arch*Math.sin(u*Math.PI*1.33);
  }
  return {x,y,launch,join:smooth((arrival-.43)/.57)};
}

/** Both renderers use the same camera, easing down to the user's exact view. */
export function approachCamera(path:number,arrival:number){
  const t=clamp(arrival),far=1-t;
  if(!far)return {turn:0,lift:0,distance:1};
  const arc=Math.sin(t*Math.PI);
  const orbit=path===1?-.43*arc:path===2?arc*.81:path===3?-.95*arc:0;
  const lift=path===1?.23*arc:path===2?.17*arc*Math.cos(t*Math.PI*2):path===3?-.124*arc:0;
  const zoom=path===1?.26*arc:path===2?-.32*arc:path===3?-.67*arc:0;
  return {turn:-.67*far+orbit, lift:.31*far+lift, distance:1+2.42*far+zoom};
}
