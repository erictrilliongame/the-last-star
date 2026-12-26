// Order follows the eight surface functions in the supplied Riotters export.
export const profiles = ['Sinkhole','Gravity well','Whirlpool','Bowl','Saddle','Ripples','Wave','Flat disk'] as const;
export const views = ['Original','Low','Above'] as const;
const colors = [
  ['#ffe9b0','#ff8a5c','#c64bff','#05020a'],
  ['#cfe0ff','#3a5bd9','#ff6a13','#000208'],
  ['#c8fff7','#3595bf','#c6a1ff','#010812'],
  ['#fff2db','#f188af','#ffab66','#09030b'],
  ['#dad2ff','#8e5cff','#86e9ff','#050318'],
  ['#f2ffe1','#66baa1','#fff9b6','#030a0a'],
  ['#ffe1ad','#f5f5f5','#827bbc','#030307'],
  ['#fff4e7','#ee5924','#ffdb84','#080506'],
  ['#fff2c8','#e1a343','#ff763c','#080403'],
  ['#e3fbff','#038cc0','#fa94bd','#000710'],
  ['#ffe1f7','#b45f92','#7b89ff','#07030c'],
  ['#f4e0cc','#ce765c','#ffe59a','#080605'],
  ['#f6faff','#9cb4e2','#fff1cf','#020510'],
  ['#fdffd8','#68b597','#8fe8ff','#010705'],
  ['#efe6ff','#816abe','#ffa75f','#050511'],
  ['#fff7d7','#bd8853','#de9dce','#080606'],
];
const looks = [
  [5,1.3,2.75,2.5,14.3,1.4,5.7,2.55,.029,.46],
  [6,2.15,4.55,1.55,12.8,1.38,7.1,3.6,.037,.46],
  [3,1.72,2.8,1.8,14.3,1.1,3.2,2.25,.042,.37],
  [7,1.22,3.4,2.1,12,1.3,2.9,3.5,.02,.48],
  [4,1.65,2.4,1.7,13.5,1.45,5,3.3,.023,.44],
  [6,1.4,2.1,2.3,12,1.35,3.9,3.4,.018,.55],
  [4,1.6,3.4,2.6,12,1.15,5.5,3.6,.027,.44],
  [3,1.9,3.65,1.35,15,1.6,3,2.7,.035,.42],
];
export function galaxyLook(index=0,seed=0){
  const row = looks[index]||looks[0];
  let state=seed;
  const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296};
  const [color,edgeColor,accent,background]=colors[seed?Math.floor(random()*colors.length):index]||colors[0];
  const tune=(i:number,variation:number)=>row[i]*(seed?1+variation*(random()*2-1):1);
  return {
    index, seed, color,edgeColor,accent,background,arms:seed?3+Math.floor(random()*6):row[0],
    turns:tune(1,.39),swirlCurve:tune(2,.24),spread:tune(3,.28),
    outer:tune(4,.1),hole:tune(5,.16),depth:tune(6,.11),steepness:tune(7,.16),
    streak:tune(8,.36),brightness:tune(9,.085),
  };
}
export type GalaxyLook=ReturnType<typeof galaxyLook>;
export const clamp=(t:number)=>Math.max(0,Math.min(1,t));
export const smooth=(t:number)=>.5-.5*Math.cos(clamp(t)*Math.PI);
export const sink=(seconds:number)=>seconds<=0?1:
  .12*smooth((45-seconds)/39)+.18*smooth((21-seconds)/20)+
  .24*smooth((10-seconds)/9.8)+.46*smooth((3-seconds)/3);
export const travel=(ageSeconds:number)=>smooth((ageSeconds-1.36)/5.36);
export const screenOffset=(approach:number)=>(1-approach)*.98;
// Keep the camera above the disk even after the flight and finale offsets.
export const minElevation=Math.PI/15; // 12 degrees
export const limitElevation=(angle:number)=>Math.max(minElevation,Math.min(Math.PI/2-.001,angle));
export const elevation=(view:number)=>[.417,minElevation,1.477][view]??.417;
// Keep the horizontal target continuous so smoothing never reverses at a full turn.
export const dragAzimuth=(angle:number,dx:number,height:number)=>
  angle-2*Math.PI*dx/Math.max(1,height);
export const dragElevation=(angle:number,dy:number,height:number)=>
  limitElevation(angle+2*Math.PI*dy/Math.max(1,height));
export function surface(p:GalaxyLook,x:number,z:number,time:number){
  const r=Math.max(.0001,Math.hypot(x,z));
  const well=1/(1+(r/p.hole)**p.steepness);
  const rim=Math.min(1,r/p.outer);
  const h=(()=>{
    switch(p.index){
      case 1:return -((p.hole/(r+p.hole))**(p.steepness/3));
      case 2:return -(Math.max(.00001,1-rim)**(p.steepness/3.6));
      case 3:return -(Math.max(.00001,1-rim*rim)**(p.steepness/2.4));
      case 4:return -well+.35*(x*x-z*z)/(r*r)*rim*rim;
      case 5:return -well+.07*Math.sin(r*2.4-time*1.2)*(1-rim)*(1-well);
      case 7:return 0;
      default:return -well;
    }
  })()*p.depth;
  if(p.index!==6)return {x,y:h,z};
  const bend=p.hole*2.2, radius=p.hole*2,past=Math.max(bend-z,0);
  const phi=Math.min(past/radius,1.25),rise=Math.max(past-radius*1.25,0);
  const weight=Math.exp(-((x/(p.outer*.55))**2));
  return {x,y:h+weight*((radius-h)*(1-Math.cos(phi))+rise*Math.sin(1.25)),
    z:z+weight*(Math.max(z,bend)-z-(radius-h)*Math.sin(phi)-rise*Math.cos(1.25))};
}
export type Point={x:number;y:number;z:number};
export function orbitPoint(look:GalaxyLook,phase:number,radius:number,fall:number,clock:number):Point{
  const a=phase+fall*5.1;
  const r=radius*(1-Math.min(.997,fall*1.08));
  const pos=surface(look,r*Math.cos(a),r*Math.sin(a),clock);
  pos.y+=.18-.45*fall;
  return pos;
}
