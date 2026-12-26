import {galaxyLook,profiles,views} from '../core/galaxies.js';
import type {Vortex} from '../engine/vortex.js';

const key='the-last-star.demo.galaxy';
const random=()=>crypto.getRandomValues(new Uint32Array(1))[0]||1;
type Style={profile:number;seed:number;view:number};
const baseline:Style={profile:0,seed:0,view:0};
function read():Style{
  try{
    const {profile,seed,view}=JSON.parse(localStorage.getItem(key)||'{}');
    if([profile,seed,view].every(n=>Number.isInteger(n)&&n>=0)&&profile<profiles.length&&view<views.length&&seed<=0xffffffff)
      return {profile,seed,view};
  }catch{ /* Storage may be unavailable. */ }
  return baseline;
}

export class GalaxyControl {
  private choice=read();
  private fadingOut=false;
  private animations:Animation[]=[];
  constructor(private root:HTMLElement,private vortex:Vortex){this.apply()}
  private apply(){
    const {profile,seed,view}=this.choice;
    const zoom=seed ? .92+(seed%16)*.01 : 1;
    const speed=seed ? .88+((seed>>>6)%25)*.01 : 1;
    this.vortex.setStyle(zoom,speed,profile,seed,view,1);
    this.root.dataset.galaxy=profiles[profile];
  }
  change(reduced:boolean){
    const current=this.choice;
    const profile=(current.profile+1+random()%(profiles.length-1))%profiles.length;
    const previous=galaxyLook(current.profile,current.seed).color;
    let seed=random();
    while(galaxyLook(profile,seed).color===previous)seed=(seed+173)>>>0||1;
    this.choice={profile,seed,view:[0,0,0,1,2][random()%5]};
    try{localStorage.setItem(key,JSON.stringify(this.choice))}catch{ /* Keep it for this visit. */ }
    // A second click during a fade updates the destination, with no flash to full brightness.
    if(reduced){this.cancel();this.apply();return}
    if(this.fadingOut)return;
    const layers=Array.from(this.root.querySelectorAll<HTMLElement>('#vortex,#sky'));
    const opacity=layers.map(layer=>getComputedStyle(layer).opacity);
    this.cancel();
    this.animations=layers.map((layer,i)=>layer.animate([{opacity:opacity[i]},{opacity:0}],{duration:160,fill:'forwards',easing:'ease-in'}));
    // The scene can be held behind a dialog. Switch looks only once its
    // actual fade has finished, including when the user pauses it mid-fade.
    this.fadingOut=true;
    const fade=this.animations[0];
    void fade.finished.then(()=>{
      if(this.animations[0]!==fade)return;
      this.fadingOut=false;
      this.apply();
      this.animations.forEach(a=>a.cancel());
      this.animations=Array.from(layers,layer=>layer.animate([{opacity:0},{opacity:1}],{duration:650,easing:'ease-out'}));
    },()=>{});
  }
  private cancel(){
    this.fadingOut=false;
    this.animations.forEach(a=>a.cancel());
    this.animations=[];
  }
  finish(){
    const pending=this.fadingOut;
    this.cancel();
    if(pending)this.apply();
  }
}
