import {clamp,type GalaxyLook} from '../core/galaxies.js';

const white=[255,253,249];
const rgb=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
function paint(color:number[],opacity:number){
  return 'rgba('+color.map(Math.round).join(',')+','+clamp(opacity)+')';
}

/** Rasterize the disk shader's two Gaussian terms once per palette, in CSS sRGB. */
export function makeLightSet(look:GalaxyLook){
  const colors=[look.color,look.edgeColor,look.accent].map(rgb);
  const lights=colors.map((color,tone)=>makeLight(color,tone));
  const traces=colors.map(color=>{
    const image=document.createElement('canvas');
    image.width=96;image.height=2;
    const c=image.getContext('2d')!;
    const gradient=c.createLinearGradient(0,0,96,0);
    gradient.addColorStop(0,paint(color,1));
    gradient.addColorStop(.35,paint(color,.51));
    gradient.addColorStop(1,paint(color,0));
    c.fillStyle=gradient;c.fillRect(0,0,96,2);
    return image;
  });
  return {lights,traces};
}

export const tintedLight=(hex:string)=>makeLight(rgb(hex),1);
function makeLight(color:number[],tone:number){
    const image=document.createElement('canvas');
    image.width=image.height=96;
    const c=image.getContext('2d')!;
    const gradient=c.createRadialGradient(48,48,0,48,48,48);
    for(let i=0;i<=64;i++){
      const d=i/64;
      const d2=d*d*6.4;
      const field=Math.exp(-8*d2)+.4*Math.exp(-2.5*d2);
      const halo=.155*Math.exp(-5*d*d)*(1-d);
      const core=clamp(field*.73)*(tone===0?.91:.49);
      const tint=color.map((n,k)=>n+(white[k]-n)*core);
      gradient.addColorStop(d,paint(tint,field+halo));
    }
    c.fillStyle=gradient;
    c.fillRect(0,0,96,96);
    return image;
}
