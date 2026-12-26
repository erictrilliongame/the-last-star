import {isInviteHash,numberOf} from '../core/sky.js';
import {finaleStep,finalLine} from '../core/finale.js';
import {StarCard} from './star-card.js';
import { Together } from './together.js';
import {fonts,defaultFace} from '../core/fonts.js';
import {Introduction} from './intro.js';
import {GalaxyControl} from './galaxy-control.js';
import { Vortex } from '../engine/vortex.js';
import { Soundscape } from '../core/audio.js';
import { demoTime, DEADLINE_MS, formatCountdownParts } from '../core/clock.js';
import { PreviewPlayer } from '../core/playback.js';
import {captureWords} from './word-release.js';
import { setupNotes, updateStarInfo } from './notes.js';
import { type Mode, previews, previewTime, scene } from './scene.js';

type Screen = 'cover' | 'guide' | 'write' | 'embers' | 'after' | 'final' | 'farewell';
const sheets: Screen[] = ['cover','guide','write','embers','after','final','farewell'];
const sample = 'The things I never said';
const singlePreview={id:6,partner:0};
const pairedPreview={id:1,partner:2};
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => .5 - Math.cos(Math.PI * clamp(v))*.5;

export class LastStarApp {
  private introduction:Introduction;
  private design:GalaxyControl;
  private transition=0;
  private wordStyle=0;
  private path=0;
  private vortex!: Vortex;
  private player = new PreviewPlayer();
  private sound: Soundscape;
  private mode: Mode = 'live';
  private view: Screen = 'cover';
  private introStart = 0;
  private step = '';
  private lastSec = -1;
  private lastNumeral = 0;
  private timers:{at:number;run:()=>void}[]=[];
  private coveredAt:number|null=null;
  private heldAnimations:Animation[]=[];
  private resumePreview=false;
  private together:Together;
  private card:StarCard;
  private frame = 0;
  private draft = '';
  private released = false;
  private inFinal = false;

  private playerPaused = false;
  private lastPreviewRead = 0;
  private sceneLoaded = false;
  private disposed = false;
  private signal = new AbortController();
  private drag: {id:number; y:number; dx:number} | null = null;
  private invalidDrag = false;
  private motion = reduce.matches;
  private control: HTMLTextAreaElement;
  private seek: HTMLInputElement;
  private timer: HTMLElement;
  private notes: HTMLDialogElement;
  private receiptKey='';
  private receiptUntil=0;

  constructor(private root: HTMLElement) {
    const params=new URLSearchParams(location.search);
    const lab=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&!params.has('clean');
    root.classList.toggle('lab',lab);
    root.innerHTML = scene;
    this.control = this.get('thought');
    this.seek = this.get('seek');
    this.timer = this.get('time');
    this.notes = this.get('notes');
    this.sound = new Soundscape((on,error) => {
      this.get('sound').setAttribute('aria-pressed',String(on));
      this.get('sound-state').textContent = error ? 'No audio' : on ? 'Sound on' : 'Sound off';
      this.root.classList.toggle('playing', on);
    });
    this.vortex=new Vortex(this.get('vortex'),this.get('sky'));
    this.card=new StarCard(root,this.vortex);
    this.introduction=new Introduction(this.get('phrase'));
    root.style.setProperty('--display','"Face'+defaultFace+'", Face0, Georgia, serif');
    root.style.setProperty('--fit',String(fonts[defaultFace].fit));
    this.design=new GalaxyControl(root,this.vortex);
    this.sound.setMix(0,0,.8);
    this.get('testbar').hidden=!lab;
    if(lab)root.querySelectorAll<HTMLButtonElement>('[data-demo]').forEach(button=>{
      button.onclick=()=>{
        if(this.together.busy)return;
        this.goto(button.dataset.demo as Mode);
      };
    });
    else this.get('testbar').remove();
    this.together=new Together(root,this.signal.signal,()=>this.refreshSky(),()=>{
      this.playSound();
      this.root.classList.add('space');
      this.vortex.reset();
      this.refreshSky();
      this.arrive();
      if(!this.motion){
        for(const id of ['vortex','sky','after','social']){
          this.get(id).animate([{opacity:0},{opacity:1}],{duration:850,easing:'ease-out'});
        }
      }
    },()=>this.vortex.prepareReturn());
    if(lab){
      const toggle=this.get('bar-toggle');
      const strip=this.get('test-scroll');
      const edges=()=>{
        strip.classList.toggle('more-left',strip.scrollLeft>2);
        strip.classList.toggle('more-right',strip.scrollWidth-strip.clientWidth-strip.scrollLeft>2);
      };
      strip.onscroll=edges;
      strip.onwheel=e=>{
        if(e.ctrlKey||e.metaKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY)||strip.scrollWidth<=strip.clientWidth)return;
        e.preventDefault();
        strip.scrollLeft+=e.deltaY*(e.deltaMode===1?18:1);
      };
      window.addEventListener('resize',edges,{signal:this.signal.signal});
      void document.fonts.ready.then(edges);
      edges();
      toggle.onclick=()=>{
        const hidden=root.classList.toggle('bar-hidden');
        toggle.textContent=hidden?'Show':'Hide';
        toggle.title=hidden?'Show preview controls':'Hide preview controls';
        toggle.setAttribute('aria-expanded',String(!hidden));
        if(!hidden)edges();
      };
      root.querySelectorAll<HTMLButtonElement>('[data-live-action]').forEach(b=>{
        b.onclick=()=>{
          if(this.together.busy)return;
          if(this.mode!=='live')this.goto('live');
          this.control.blur();
          this.together.previewAction(b.dataset.liveAction==='invite');
        };
      });
    }
    this.attach();
    // Observe the whole stack, not individual close events. Closing a child
    // dialog must not resume the sky while the parent menu is still open.
    const dialogs=new MutationObserver(()=>this.syncCover());
    for(const dialog of root.querySelectorAll('dialog')){
      dialogs.observe(dialog,{attributes:true,attributeFilter:['open']});
    }
    this.signal.signal.addEventListener('abort',()=>dialogs.disconnect(),{once:true});
    const id = new URLSearchParams(location.search).get('preview');
    const mode = lab && previews.some(key=>key===id) ? id as Mode : 'live';
    this.goto(mode, false);
    if(mode==='live'&&this.view==='cover')this.sound.warmIntro();
    if(lab&&mode!=='live')root.querySelector<HTMLElement>('[data-demo="'+mode+'"]')?.scrollIntoView({block:'nearest',inline:'center'});
    this.loop();
  }

  private get<T extends HTMLElement = HTMLElement>(id:string) {
    return this.root.querySelector<T>('#' + id)!;
  }

  private attach() {
    const options = {signal:this.signal.signal};
    const button = (id:string, handler:()=>void) => this.get(id).onclick = handler;
    button('help',setupNotes(this.notes, DEADLINE_MS));
    button('randomise',()=>this.design.change(this.motion));
    button('back',()=>this.goto('live'));
    button('restart',()=>this.goto('final60'));
    button('pause',()=>{
      if(this.player.read(performance.now())<=-8) { this.goto('final60'); return; }
      this.player.toggle(performance.now());
      this.reflectPlayback();
    });
    this.seek.oninput = () => {
      const t = 60 - this.seek.valueAsNumber;
      this.player.seek(t,performance.now());
      this.sound.reset(t);
      this.reflectPlayback();
      this.paintFinal(t);
    };
    button('sound',()=>{
      if (!this.sceneLoaded) {
        this.sceneLoaded = true;
        this.sound.muteInitially();
      } else this.sound.toggle();
    });
    button('enter',()=>this.intro());
    button('skip',()=>this.write(true));
    button('again',()=>{
      if(this.together.busy)return;
      this.together.sky.clearSelection();
      this.vortex.reset();
      this.root.classList.remove('space','eclipse');
      this.get('again').hidden=true;
      this.write(true);
    });
    button('release',()=>{
      if (!this.invalidDrag) this.release();
      this.invalidDrag = false;
    });
    const send = this.get('release');
    const resetGesture = () => {
      this.drag = null;
      send.style.removeProperty('transform');
      this.control.style.removeProperty('transform');
      send.classList.remove('dragging');
    };
    send.onpointerdown = e=>{
      if (!e.isPrimary || e.button!==0) return;
      this.invalidDrag = false;
      e.preventDefault();
      this.drag={id:e.pointerId,y:e.clientY,dx:e.clientX};
      send.setPointerCapture(e.pointerId);
      send.classList.add('dragging');
    };
    send.onpointermove = e=>{
      if (this.drag?.id !== e.pointerId) return;
      const dy = this.drag.y-e.clientY;
      const lift = Math.min(70,Math.max(0,dy));
      if (Math.abs(e.clientX-this.drag.dx)>12 || Math.abs(dy)>10) this.invalidDrag=true;
      if(!this.motion) {
        send.style.transform='translateY(-'+lift+'px)';
        this.control.style.transform='translateY(-'+lift*.28+'px)';
      }
    };
    send.onpointerup = e=>{
      if (this.drag?.id!==e.pointerId) return;
      const swipe = this.drag.y - e.clientY > 36;
      resetGesture();
      if(swipe) this.release();
    };
    send.onpointercancel = resetGesture;
    const refreshEdges=()=>this.updateWritingEdges();
    this.control.addEventListener('scroll',refreshEdges,{...options,passive:true});
    const fieldObserver=new ResizeObserver(refreshEdges);
    fieldObserver.observe(this.control);
    options.signal.addEventListener('abort',()=>fieldObserver.disconnect(),{once:true});
    this.control.addEventListener('input',e=>{
      this.layoutInput();
      if(this.view==='write'&&!this.control.readOnly&&e instanceof InputEvent){
        this.sound.typeKey(e.inputType);
      }
    },options);
    this.control.onkeydown = e=>{
      if(e.key==='Enter' && !e.shiftKey && !e.isComposing && e.keyCode!==229) {
        e.preventDefault();
        this.release();
      }
    };
    this.control.onfocus=()=>this.root.classList.add('editing');
    this.control.onblur = ()=> this.root.classList.remove('editing');
    window.addEventListener('keydown',e=>{
      if (this.root.querySelector('dialog[open]') || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return;
      if (e.key==='Enter'||e.key===' ') {
        e.preventDefault();
        if(this.view==='cover') this.intro();
        else if(this.view==='guide') this.write(true);
        else if(this.view==='write') this.control.focus();
        else if (this.player.active) this.get('pause').click();
      }
    },options);
    this.root.addEventListener('click', e=>{
      const el = e.target as HTMLElement;
      if(el.closest('button:not(:disabled),a[download]'))this.sound.button();
      if(el.closest('button,input,textarea,dialog,label,a,aside,nav')) return;
      if(this.view==='cover') this.intro();
      else if(this.view==='write') this.control.focus({preventScroll:true});
    },options);
    const resize = () => {
      const vp=window.visualViewport;
      const keyboard = !!vp && vp.height<window.innerHeight*.86 && document.activeElement===this.control;
      this.root.style.height=keyboard ? vp.height+'px' : '';
      this.root.style.top=keyboard ? vp.offsetTop+'px' : '';
      this.root.classList.toggle('keyboard',keyboard);
      if(this.view==='write') this.layoutInput();
    };
    // Pasting a fragment link into an existing tab does not reload the page.
    // Keep an unfinished draft, but show the invitation before the next release.
    window.addEventListener('hashchange',()=>{
      if(this.mode!=='live'||this.inFinal||this.together.busy||this.view==='embers')return;
      if(isInviteHash(location.hash)||this.view==='cover')this.goto('live',false);
    },options);
    window.addEventListener('resize',resize,options);
    window.visualViewport?.addEventListener('resize',resize,options);
    reduce.addEventListener('change',()=>{
      this.motion=reduce.matches;
      if(this.motion&&this.view==='embers')this.arrive();
    },options);
  }

  private playSound() {
    this.sceneLoaded=true;
    this.sound.start();
  }

  private later(run:()=>void,delay:number) {
    this.timers.push({at:(this.coveredAt??performance.now())+delay,run});
    this.timers.sort((a,b)=>a.at-b.at);
  }

  private resetTimers() {
    this.timers.length=0;
  }

  private syncCover(){
    const covered=!!this.root.querySelector('dialog[open]');
    if(covered===(this.coveredAt!==null)||this.disposed)return;
    const now=performance.now();
    this.root.toggleAttribute('data-covered',covered);
    this.vortex.setCovered(covered,now);
    if(covered){
      this.coveredAt=now;
      cancelAnimationFrame(this.frame);
      if(this.view==='guide')this.sound.holdIntro(true,(now-this.introStart)/1000);
      this.resumePreview=this.player.active&&!this.playerPaused;
      if(this.resumePreview){
        this.player.toggle(now);
        this.reflectPlayback();
      }
      this.heldAnimations=this.root.getAnimations({subtree:true}).filter(a=>{
        const target=(a.effect as KeyframeEffect|null)?.target;
        return a.playState==='running'&&target instanceof Element&&!target.closest('dialog');
      });
      for(const a of this.heldAnimations)a.pause();
    }else{
      const delay=now-this.coveredAt!;
      this.coveredAt=null;
      for(const timer of this.timers)timer.at+=delay;
      if(this.view==='guide')this.introStart+=delay;
      this.sound.holdIntro(false);
      if(this.receiptUntil>now-delay)this.receiptUntil+=delay;
      for(const a of this.heldAnimations)if(a.playState==='paused')a.play();
      this.heldAnimations=[];
      if(this.resumePreview&&this.player.active&&this.player.paused){
        this.player.toggle(now);
        this.reflectPlayback();
      }
      this.frame=requestAnimationFrame(this.loop);
    }
  }

  private show(id:Screen) {
    this.view=id;
    this.root.dataset.scene=id;
    this.renderActions();
    if(id==='write'||id==='guide')void this.vortex.prepare();
    sheets.forEach(name=>this.get(name).hidden=id!==name);
    if(id!=='guide') this.vortex.setBreath(0);
    if(id!=='embers') this.get('embers').replaceChildren();
  }

  private goto(mode:Mode, byGesture = true) {
    const carry=(mode==='hole'||mode==='galaxy'||mode==='final60') && (this.view==='after'||this.mode==='galaxy') && this.root.classList.contains('space');
    if(this.mode==='live')this.draft=this.control.value;
    this.mode=mode;
    this.root.dataset.mode=mode;
    this.root.classList.remove('black','show-2027','eclipse','space');
    this.get('again').hidden=true;
    this.root.querySelectorAll<HTMLButtonElement>('[data-demo]').forEach(b=>{
      b.setAttribute('aria-pressed',String(b.dataset.demo===mode));
      if(b.dataset.demo===mode&&byGesture)b.scrollIntoView({block:'nearest',inline:'center',behavior:this.motion?'instant':'smooth'});
    });
    this.design.finish();
    this.control.value=mode==='live' ? this.draft : '';
    this.control.blur();
    this.step='';
    delete this.root.dataset.phase;
    this.inFinal=false;
    this.resetTimers();
    this.released=false;
    this.lastSec=-1;
    this.lastNumeral=0;
    this.player.stop();
    if(!carry)this.vortex.reset();
    this.together.setLive(mode==='live');
    if(mode==='live'){this.vortex.setCount(this.together.sky.stats.stars)}
    if(mode!=='live'){
      this.vortex.setCount(-1);
      if(!carry)this.vortex.identify(mode==='pair'?1:0,mode==='pair'?2:0);
    }
    this.sound.reset(previewTime[mode]);
    if(byGesture) {
      this.playSound();
      const url=new URL(location.href);
      if(mode==='live') url.searchParams.delete('preview');
      else url.searchParams.set('preview',mode);
      history.replaceState(null,'',url);
    } else if(mode!=='live') {
      this.get('sound-state').textContent='Play sound';
      this.get('sound').setAttribute('aria-pressed','false');
      this.sceneLoaded=true;
    }
    this.reflectPlayback();
    if(mode==='live') {
      if(this.draft&&!isInviteHash(location.hash)) this.write(false);
      else {this.show('cover');this.animateText(this.root.querySelector<HTMLElement>('.title')!);}
    } else if(mode==='title') {
      this.show('cover');
      this.animateText(this.root.querySelector<HTMLElement>('.title')!);
    } else if(mode==='all'||mode==='intro') this.intro(byGesture);
    else if(mode==='write') this.write(true);
    else if(mode==='flight'||mode==='pair') this.launch(sample,true);
    else if(mode==='galaxy'||mode==='arrivals') {
      this.inFinal=true;
      this.root.classList.add('eclipse','space');
      this.show('final');
      this.get('numeral').hidden=true;
      this.get('eclipse-message').textContent='';
      this.get('time').hidden=true;
      this.sound.update(25);
      this.vortex.update(61,false,this.motion);
      if(mode==='arrivals')this.vortex.previewArrivals();
    } else this.beginFinal(previewTime[mode]!);
  }

  private intro(byGesture=true) {
    if(!this.together.ready||this.together.busy)return;
    this.resetTimers();
    if(this.mode==='live'){
      try{
        if(localStorage.getItem('the-last-star.demo.seen')==='1'){
          if(byGesture)this.playSound();
          this.write(true);
          return;
        }
      }catch{ /* Always show the intro without storage. */ }
    }
    this.introduction.reset();
    if(byGesture){this.sceneLoaded=true;this.sound.startIntro()}
    this.show('guide');
    this.introStart=performance.now();
    this.step='';
    this.updateGuide(this.introStart);
  }

  private line(id:string,text:string,italic='') {
    const el=this.get(id);
    el.replaceChildren(document.createTextNode(text));
    if(italic) {
      const em=document.createElement('em');
      em.textContent=italic;
      el.append(document.createElement('br'),em);
    }
    this.animateText(el);
  }

  private animateText(el: HTMLElement) {
    el.getAnimations().forEach(a=>a.cancel());
    if(this.motion||this.transition===3)return;
    const entry=[
      {opacity:0,filter:'blur(5px)',transform:'translateY(6px)'},
      {opacity:0,transform:'translateY(28px)'},
      {opacity:0,filter:'blur(15px)',transform:'scale(.79)'},
    ][this.transition];
    el.animate([entry,{opacity:1,filter:'blur(0)',transform:'none'}],
      {duration:920,easing:'cubic-bezier(.3,.1,.25,1)'});
  }

  private updateGuide(now:number) {
    const t=this.sound.introTime((now-this.introStart)/1000);
    if(!this.introduction.show(t,this.motion)){this.write(false);return}
    this.vortex.setBreath(this.motion?0:.55*Math.sin(Math.PI*(t%2.94)/2.94)**2);
  }

  private write(focus:boolean) {
    if(this.mode==='live'&&this.view==='guide'){
      try{localStorage.setItem('the-last-star.demo.seen','1')}catch{ /* optional */ }
    }
    this.resetTimers();
    this.released=false;
    this.show('write');
    this.sound.prime();
    this.animateText(this.root.querySelector<HTMLElement>('.question')!);
    this.layoutInput();
    if(this.mode==='all') {
      const fill = (i:number)=>{
        this.control.value=sample.slice(0,i);
        this.layoutInput();
        if(i<sample.length) this.later(()=>fill(i+1),75);
        else this.later(()=>this.launch(sample,true),1000);
      };
      this.control.readOnly=true;
      this.later(()=>fill(0),1200);
    } else {
      this.control.readOnly=false;
      if (focus || matchMedia('(pointer:fine)').matches) this.control.focus({preventScroll:true});
    }
  }

  private updateWritingEdges() {
    const field=this.control;
    const overflow=field.scrollHeight-field.clientHeight;
    field.classList.toggle('fade-top',overflow>1&&field.scrollTop>1);
    field.classList.toggle('fade-bottom',overflow>1&&overflow-field.scrollTop>1);
  }

  private layoutInput() {
    const length=this.control.value.length;
    const present=!!this.control.value.trim();
    this.control.style.height='1px';
    this.control.style.height=(this.control.scrollHeight+1)+'px';
    this.updateWritingEdges();
    this.get<HTMLButtonElement>('release').disabled=!present;
    this.get('write').classList.toggle('ready',present);
    this.get('hint').textContent = length>399 ? length+' / 500' : '';
  }

  private release() {
    const text=this.control.value.trim();
    if (this.view!=='write'||!text||this.released||this.control.readOnly||this.inFinal) return;
    this.playSound();
    this.launch(this.control.value,false);
  }

  private launch(text:string, demo:boolean) {
    this.resetTimers();
    this.released=true;
    const wrap=this.get('embers');
    const typing=this.view==='write';
    const capture=typing?captureWords(this.root,wrap,text,this.control):null;
    if(!typing){
      const sample=document.createElement('div');
      sample.className='letter-cloud sample-words';
      sample.textContent=text;
      wrap.replaceChildren(sample);
    }
    this.control.value='';
    this.control.blur();
    if(this.mode==='live'&&!demo){
      this.draft='';
      void this.together.commit();
    }
    this.show('embers');
    this.root.classList.add('space');
    if(typing){
      const previous=this.get('write');
      previous.hidden=false;
      previous.animate([{opacity:1},{opacity:0}],{duration:310,easing:'ease-out'});
      this.later(()=>previous.hidden=true,300);
    }
    void this.vortex.prepare();
    const start=typing?60:860;
    this.later(()=>{
      const render=capture??captureWords(this.root,wrap,text);
      const release=render(this.wordStyle,this.motion);
      this.sound.release(this.motion,release.gather);
      this.vortex.launch(release,this.path);
      this.later(()=>wrap.replaceChildren(),this.motion?185:(release.gather-.73)*1000);
      this.later(()=>{if(this.view==='embers')this.arrive()},this.motion?1000:(release.gather+5.79)*1000);
    },start);
  }

  private arrive() {
    if(this.mode==='live'&&isInviteHash(location.hash)&&!this.together.busy){
      this.goto('live',false);
      return;
    }
    this.vortex.settle();
    this.sound.landed();
    this.resetTimers();
    this.receiptKey='';
    this.receiptUntil=0;
    this.get('after').classList.remove('quiet');
    this.show('after');
    if(this.mode==='live'){
      this.refreshSky();
      this.animateText(this.get('receipt'));
    }else{
      this.line('receipt',this.mode==='pair'?'Two stars, one orbit.':'You are '+numberOf(singlePreview.id)+'.');
    }
    this.get('again').hidden=this.mode==='all'||this.mode==='pair';
    if(this.mode==='all')this.later(()=>this.beginFinal(60),this.motion?5600:18200);
  }

  private refreshSky(){
    if(this.mode!=='live'||this.disposed)return;
    const sky=this.together.sky;
    const star=sky.mine;
    this.vortex.setCount(sky.stats.stars);
    this.vortex.identify(star?.id??0,star?.partner??0);
    this.renderActions();
  }

  private renderActions(){
    const after=this.view==='after'&&!this.inFinal;
    const live=after&&this.mode==='live';
    const preview=after&&this.mode!=='live';
    const sample=preview&&this.mode!=='all';
    const sky=this.together.sky;
    const star=preview?(this.mode==='pair'?pairedPreview:singlePreview):sky.mine;
    const id=star?.id??0;
    const partner=star?.partner??0;
    this.together.render(live,sample);
    this.card.update(live||sample?id:0,live||sample?partner:0,sample);
    const saved=this.mode==='live'&&!after?sky.saved[0]?.id:0;
    updateStarInfo(this.notes,id||saved||0,partner,preview);

    // Only a confirmed arrival or a newly joined companion restarts the reveal.
    // Count refreshes must leave the countdown running.
    const key=after&&id?id+'-'+partner:'';
    if(key!==this.receiptKey){
      this.receiptKey=key;
      this.receiptUntil=key?(this.coveredAt??performance.now())+4000:0;
      this.get('after').classList.remove('quiet');
    }
  }

  private reflectPlayback() {
    const preview=this.player.active;
    const ended=preview&&this.player.read(performance.now())<=-8;
    this.playerPaused=preview&&(this.player.paused||ended);
    this.get('transport').hidden=!preview;
    this.get('transport').classList.toggle('paused',this.playerPaused);
    this.get('pause').setAttribute('aria-label',ended?'Replay final minute':this.playerPaused?'Play preview':'Pause preview');
    this.get('pause').textContent=ended?'Replay':this.playerPaused?'Play':'Pause';
    if(preview)this.vortex.update(this.player.read(performance.now()),this.playerPaused,this.motion);
    this.sound.pause(this.playerPaused);
  }

  private beginFinal(seconds:number) {
    this.resetTimers();
    this.design.finish();
    this.vortex.settle();
    this.vortex.setBreath(0);
    this.get('again').hidden=true;
    this.control.blur();
    this.control.value='';
    this.lastNumeral=0;
    this.inFinal=true;
    this.step='';
    this.root.classList.add('eclipse','space');
    this.player.start(seconds,performance.now());
    this.sound.reset(seconds);
    this.reflectPlayback();
    this.show('final');
    this.paintFinal(seconds);
  }

  private paintFinal(seconds:number) {
    // One deterministic mapping for live, seek, jump and replay. No accumulated frame drift.
    const t=seconds;
    const step=finaleStep(t);
    if (step!==this.step) {
      this.step=step;
      this.root.dataset.phase=step;
      const end=t<=-3;
      this.show(end?'farewell':'final');
      this.get('back').hidden=step!=='welcome'||!this.player.active;
      this.root.classList.toggle('show-2027',step==='welcome');
      this.root.classList.toggle('black',t<=0);
      this.root.classList.toggle('space',t>0);
      if (step==='release') this.line('end-title','You can let go now.');
      if (step==='welcome') this.line('end-title','Welcome to','2027');
      this.get('numeral').hidden=step!=='countdown';
      this.lastNumeral=0;
    }
    if(t>0&&t<=10) {
      const n=Math.ceil(t);
      if(this.lastNumeral!==n) {
        this.lastNumeral=n;
        this.get('numeral').textContent=String(n);
      }
      const tick=n-t;
      const num=this.get('numeral');
      num.style.opacity=String(this.motion?1:.64+.36*ease((1-tick)*4));
      num.style.transform=this.motion?'none':'scale('+(1-.075*ease(tick))+')';
    }
    const phrase=this.get('eclipse-message');
    const {message,opacity}=finalLine(t);
    if(phrase.textContent!==message){
      phrase.textContent=message;
      if(message && !this.playerPaused && this.transition!==0)this.animateText(phrase);
    }
    phrase.style.opacity=String(!message?0:this.motion||this.transition===3?1:opacity);
    const hideTime=this.player.active||t<=10;
    if(this.timer.hidden!==hideTime)this.timer.hidden=hideTime;
    if (this.player.active) {
      this.seek.value=String(Math.min(68,60-t));
      this.seek.style.setProperty('--progress',((60-t)/68*100)+'%');
      const time=t>0?(t>59?'01:00':'00:'+String(Math.ceil(t)).padStart(2,'0')):'2027';
      const elapsed=this.get('elapsed');
      if(elapsed.textContent!==time){
        elapsed.textContent=time;
        this.seek.setAttribute('aria-valuetext',t>0?time+' remaining':'After midnight');
      }
      if(t<=-8&&!this.playerPaused) this.reflectPlayback();
    }
    this.vortex.update(t,this.playerPaused,this.motion);
    this.sound.update(t);
  }

  private displayTime(ms:number) {
    const sec=Math.ceil(ms/1000);
    if(this.lastSec===sec) return;
    this.lastSec=sec;
    const {days,hours,minutes,seconds}=formatCountdownParts(ms);
    const el=this.get('remaining');
    el.innerHTML=sec>=60 ? [days,hours,minutes,seconds].map((v,i)=>'<b>'+v+'</b><i>'+'dhms'[i]+'</i>').join('') : '00 : '+seconds;
    this.get('time').setAttribute('aria-label',Number(days)+' days, '+hours+' hours, '+minutes+' minutes, '+seconds+' seconds until midnight in India');
  }

  private loop=()=>{
    if(this.disposed||this.coveredAt!==null)return;
    const now=performance.now();
    while(this.timers.length&&this.timers[0].at<=now)this.timers.shift()!.run();
    const remainingMs=demoTime(Date.now());
    if(this.mode==='galaxy'||this.mode==='arrivals') {
      this.vortex.update(61,false,this.motion);
    } else if(this.inFinal) {
      if(!this.playerPaused && now-this.lastPreviewRead>13) {
        this.lastPreviewRead=now;
        this.paintFinal(this.player.read(now));
      }
    } else {
      if(this.view==='guide') this.updateGuide(now);
      const countdown=this.view==='after'&&this.receiptUntil>0&&now>=this.receiptUntil;
      const hideTime=this.view!=='write'&&!countdown;
      if(countdown&&this.timer.hidden)this.get('after').classList.add('quiet');
      if(this.timer.hidden!==hideTime)this.timer.hidden=hideTime;
    }
    if(!this.player.active&&!this.timer.hidden)this.displayTime(remainingMs);
    this.vortex.paint(now,this.motion,-remainingMs/1000);
    this.frame=requestAnimationFrame(this.loop);
  };

  dispose() {
    this.disposed=true;
    this.resetTimers();
    this.design.finish();
    this.signal.abort();
    this.card.close();
    this.vortex.dispose();
    this.sound.dispose();
    cancelAnimationFrame(this.frame);
    this.control.value='';
    this.draft='';
    this.root.replaceChildren();
  }
}
