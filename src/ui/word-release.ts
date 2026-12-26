import {wordTiming,wordsOf} from '../core/flight.js';
import {createDeterministicRng} from '../core/motion.js';

type Grain={x:number;y:number;dx:number;dy:number;size:number;lag:number;tone:number};
export type WordStar={
  x:number;y:number;delay:number;order:number;grains:Grain[];
};
export type Release={stars:WordStar[];style:number;gather:number};

/**
 * The only retained description of a released word is its screen position and
 * a sparse set of light samples. The text stays inside the temporary overlay.
 */
export function captureWords(root:HTMLElement,container:HTMLElement,text:string,source?:HTMLTextAreaElement){
  const bounds=root.getBoundingClientRect();
  const from=source?.getBoundingClientRect();
  const mirror=document.createElement('div');
  mirror.dir='auto';
  mirror.className='letter-cloud';
  mirror.setAttribute('aria-hidden','true');
  if(source&&from){
    // Reproduce the textarea padding, actual line breaks, scroll and writing direction.
    const css=getComputedStyle(source);
    Object.assign(mirror.style,{
      left:(from.left-bounds.left+source.clientLeft)+'px',
      top:(from.top-bounds.top-source.scrollTop)+'px', width:source.clientWidth+'px',
      font:css.font,fontSize:css.fontSize,fontFamily:css.fontFamily,
      lineHeight:css.lineHeight,letterSpacing:css.letterSpacing,direction:css.direction,
    });
  } else mirror.classList.add('sample-words');

  const tokens=wordsOf(text);
  let index=0;
  const pieces=tokens.map(({start,end})=>{
    mirror.append(text.slice(index,start));
    const span=document.createElement('span');
    span.textContent=text.slice(start,end);
    mirror.append(span);
    index=end;
    return span;
  });
  mirror.append(text.slice(index));
  root.append(mirror);
  const scrollTop=from?.top??bounds.top;
  const scrollBottom=from?.bottom??bounds.bottom;
  const css=getComputedStyle(mirror);
  const size=parseFloat(css.fontSize);
  const family=css.fontFamily;
  const direction=css.direction==='rtl'?'rtl':'ltr';
  const tracking=parseFloat(css.letterSpacing)||0;
  // Complete every layout read before styling or animating any word.
  const visible=pieces.map(span=>{
    const boxes=Array.from(span.getClientRects()).filter(b=>b.width>0&&b.bottom>scrollTop&&b.top<scrollBottom);
    const first=boxes[0],last=boxes[boxes.length-1];
    return {span,boxes,first,last};
  }).filter(({first})=>first);
  const present=new Set(visible.map(v=>v.span));
  for(const el of pieces)if(!present.has(el))el.style.visibility='hidden';
  if(from&&source&&source.scrollHeight>source.clientHeight){
    mirror.style.clipPath='inset('+source.scrollTop+'px 0 max(0px, 100% - '+(source.scrollTop+from.height)+'px) 0)';
  }
  container.replaceChildren(mirror);

  // Scale down the glyph mask once. Only opaque glyph fragments become stardust.
  const mask=document.createElement('canvas');
  mask.width=512;
  mask.height=48;
  const c=mask.getContext('2d',{willReadFrequently:true});
  const random=createDeterministicRng(0x58a6);
  const budget=Math.max(4,Math.floor(1150/Math.max(1,visible.length)));
  const samples=visible.map(({span,boxes,first,last})=>{
    const x=boxes.length===1?first.left+first.width*.5-bounds.left:bounds.width*.5;
    const y=(first.top+last.bottom)*.5-bounds.top;
    const width=first.width;
    const grains:Grain[]=[];
    const n=Math.min(budget,160,Math.max(18,Math.ceil(width*1.42)));
    if(c&&boxes.length===1){
      const w=Math.min(512,Math.max(4,Math.ceil(width*28/size)));
      c.clearRect(0,0,w,48);
      c.font='400 28px '+family;
      c.textBaseline='middle';
      c.direction=direction;
      c.textAlign='center';
      if('letterSpacing' in c)c.letterSpacing=tracking*28/size+'px';
      c.fillText(span.textContent!,w*.5,24,w);
      const maskData=c.getImageData(0,0,w,48).data;
      const dots:number[]=[];
      for(let j=3;j<maskData.length;j+=4)if(maskData[j]>65)dots.push(j>>2);
      if(dots.length)for(let j=0;j<n;j++){
        const k=dots[Math.floor((j+random())*dots.length/n)];
        grains.push(grain(((k%w+.5)/w-.5)*width,(Math.floor(k/w)+.5-24)*size/28));
      }
    }
    if(!grains.length)for(let j=0;j<n;j++){
      const r=boxes[j%boxes.length];
      grains.push(grain(r.left+random()*r.width-bounds.left-x,(r.top+r.bottom)*.5-bounds.top-y+(random()-.5)*size*.64));
    }
    function grain(dx:number,dy:number){
      const angle=random()*Math.PI*2;
      const scatter=(.08+random()**2*.89)*Math.min(size,48);
      return {x:dx,y:dy,dx:Math.cos(angle)*scatter,dy:Math.sin(angle)*scatter,
        size:.38+random()*.81,lag:random()*.19,tone:random()<.7?0:random()<.75?1:2};
    }
    return {x,y,grains};
  });
  mask.width=mask.height=1;
  return (style:number,reduced:boolean):Release=>{
    const count=samples.length;
    const gather=wordTiming(style,0,count).gather;
    const stars=samples.map(({x,y,grains},i)=>{
      const {delay,order}=wordTiming(style,i,count);
      const {span,boxes}=visible[i];
      const end=[
        'scale(.42) translateY(-.16em)',
        'scale(.045)',
        'translateY(-.88em) scale(.63)',
        'translateY('+(-.53*Math.cos((order-.5)*8))+'em) scale(.5)',
      ][style];
      if(boxes.length===1)span.style.display='inline-block';
      span.animate(reduced?[{opacity:1},{opacity:0}]:[
        {opacity:1,transform:'none'},
        {opacity:.95,transform:'none',offset:.16},
        {opacity:0,transform:end},
      ],{duration:reduced?180:style===1?670:555,delay:reduced?0:delay*1000,
        easing:'cubic-bezier(.32,0,.48,1)',fill:'forwards'});
      return {x,y,grains,delay,order};
    });
    return {stars,style,gather};
  };
}
