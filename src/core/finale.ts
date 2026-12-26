import {smooth} from './galaxies.js';
import {sharedPhase} from './orbits.js';

export const finaleStep=(seconds:number)=>seconds>10?'hole':seconds>0?'countdown':
  seconds>-3?'dark':seconds>-6?'release':'welcome';

export function finalLine(t:number){
  const lines:[number,string][]=[
    [60,'This is our last minute together.'],
    [45,'The sky is drawing us in.'],
    [30,'All the things we never said.'],
    [20,'We let them go together.'],
  ];
  for(const [start,message] of lines){
    const q=start-t;
    if(q>=0&&q<6.5)return {message,opacity:smooth(q/1.3)*smooth((6.5-q)/1.4)};
  }
  return {message:'',opacity:0};
}

/** One continuous orbit for both participants. The earlier star anchors the
 * pair. The signed seconds are relative to a single worldwide instant. */
export function binaryOrbit(id:number,partner:number,seconds:number){
  const first=partner?Math.min(id,partner):id;
  const seed=first*2.399963229728653;
  const phase=sharedPhase(first,seconds);
  const wobble=seed+seconds*1.14;
  return {phase,radius:.86+.135*(first%11)/10,wobble};
}
