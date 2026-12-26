/** Local recordings include supplied effects and CC0 sources. See the credits in the site. */
import {music,effects,type Track} from './sounds.js';
type Voice = { source: AudioBufferSourceNode; gain: GainNode };

export class Soundscape {
  private ctx?: AudioContext;
  private master?: GainNode;
  private buffers = new Map<Track, AudioBuffer>();
  private loading=new Set<Track>();
  private loops = new Map<Track, Voice>();
  private shots = new Set<Voice>();
  private masterLevel = 0;
  private enabled = false;
  private paused = false;
  private blackout = false;
  private pressure = 0;
  private remaining = Infinity;
  private infallPlayed = false;
  private ended = false;
  private request = new AbortController();
  private clockVoice?:Voice;
  private clockEnd=0;
  private pendingButtonUntil=0;
  private lastButton?:Voice;
  private keyBuffer?:AudioBuffer;
  private lastKeyTime=-Infinity;
  private generation = 0;
  private mutedByChoice = false;
  private score=0;
  private effect=0;
  private pendingCue=false;
  private auditioning=false;
  private audition?: Voice;
  private volume=.8;
  private pianoStart?:number;
  private introFile?:Promise<ArrayBuffer|undefined>;
  private heldPiano?:number;
  private trackingIntro=false;

  /** Restart the score only for an intentional intro replay. Keep it playing into the writer. */
  startIntro(){
    if(this.mutedByChoice)return;
    const previous=this.loops.get('piano');
    if(previous&&this.ctx){
      this.change(previous.gain,0,.025);
      previous.source.stop(this.ctx.currentTime+.16);
      this.loops.delete('piano');
    }
    this.pianoStart=undefined;
    this.trackingIntro=true;
    this.start();
  }

  introTime(fallback:number){
    const ctx=this.ctx;
    if(!this.trackingIntro||!this.enabled||!ctx)return fallback;
    if(this.pianoStart===undefined||ctx.state!=='running'){
      if(fallback<.55)return 0;
      this.trackingIntro=false;
      return fallback;
    }
    return Math.max(0,ctx.currentTime-this.pianoStart-(ctx.outputLatency||0));
  }

  // Preserve the word-to-note timing without suspending the menu's button sounds.
  holdIntro(hold:boolean,elapsed=0){
    const ctx=this.ctx;
    if(!ctx||this.ended||hold===(this.heldPiano!==undefined))return;
    if(hold){
      if(!this.enabled||this.mutedByChoice)return;
      const voice=this.loops.get('piano');
      // A slow decode may have handed timing to the text's fallback clock.
      const played=this.pianoStart===undefined?0:Math.max(0,ctx.currentTime-this.pianoStart);
      this.heldPiano=this.trackingIntro?played:elapsed;
      if(voice){
        this.change(voice.gain,0,.02);
        voice.source.stop(ctx.currentTime+.12);
        this.loops.delete('piano');
      }
      this.pianoStart=undefined;
    }else{
      const offset=this.heldPiano!;
      this.heldPiano=undefined;
      const voice=this.makeVoice('piano',0,true,offset);
      if(voice){
        this.loops.set('piano',voice);
        this.pianoStart=ctx.currentTime-offset;
      }
      this.mix();
    }
  }

  setMix(score:number,effect:number,volume:number, audition=false) {
    if(this.effect!==effect || !audition){this.stopCue();this.generation++}
    this.score=score;
    this.effect=effect;
    this.volume=volume;
    this.auditioning=audition && (this.paused || this.blackout);
    if (audition) {
      this.mutedByChoice=false;
      this.start();
    }
    if(this.enabled)this.prepareMix();
    this.mix();
  }
  private stopCue(){
    this.pendingCue=false;
    if(this.audition){
      this.change(this.audition.gain,0,.03);
      this.audition=undefined;
    }
  }
  endAudition(){
    this.auditioning=false;
    this.stopCue();
    this.mix();
  }
  listen() {
    this.mutedByChoice=false;
    this.start();
    const cue=effects[this.effect];
    if(!cue.id||(!this.auditioning && (this.paused||this.blackout)))return;
    if(this.audition)this.change(this.audition.gain,0,.035);
    this.audition=this.makeVoice(cue.id,cue.gain,false,0,cue.rate)??undefined;
    this.pendingCue=!this.audition;
  }

  constructor(private reflect: (on: boolean, error?: boolean) => void) {}

  // Keep the recording off the critical rendering path. Reuse this request
  // if Begin is pressed while the opening screen is still loading.
  warmIntro(){
    if(this.ended||this.introFile||this.loading.has('piano')||this.buffers.has('piano'))return;
    this.introFile=fetch('/audio/piano.mp3',{signal:this.request.signal,priority:'low'})
      .then(response=>response.ok?response.arrayBuffer():undefined).catch(()=>undefined);
  }

  /** Initialize a silent context before typing. Only a gesture can start playback. */
  prime() {
    if(this.ended||this.mutedByChoice||this.ctx)return;
    try{
      const ctx=new AudioContext({sampleRate:44100,latencyHint:'interactive'});
      const limiter=ctx.createDynamicsCompressor();
      limiter.threshold.value=-10;
      limiter.ratio.value=5;
      limiter.knee.value=5;
      this.master=ctx.createGain();
      this.master.gain.value=0;
      this.master.connect(limiter);
      limiter.connect(ctx.destination);
      this.ctx=ctx;
      if(ctx.state==='running')void ctx.suspend().catch(()=>{});
    }catch{ /* A browser may require a gesture to construct its first context. */ }
  }

  start() {
    if(this.ended||this.mutedByChoice)return;
    this.prime();
    if(!this.ctx){this.fail();return}
    if(!this.enabled||this.ctx.state!=='running')void this.ctx.resume().catch(()=>this.fail());
    this.enabled=true;
    this.reflect(true);
    this.prepareMix();
    this.mix();
  }

  private prepareMix(){
    const ctx=this.ctx;
    if(!ctx||this.ended)return;
    const score=music[this.score].id;
    const cue=effects[this.effect].id;
    // Load only what this mix can play. The long recordings stay on disk until selected.
    const required:(Track|null)[]=[score,'buttonsound','countdown',cue,'gravity','infall','passage'];
    if(this.score===0||this.score===2)required.push('drift');
    for(const id of required)if(id&&!this.buffers.has(id)&&!this.loading.has(id))void this.load(id,ctx);
  }

  private fail() {
    if (this.ended) return;
    this.enabled = false;
    this.reflect(false, true);
    this.mix();
  }

  muteInitially() {
    this.mutedByChoice = true;
    this.reflect(false);
  }

  toggle() {
    this.trackingIntro=false;
    this.mutedByChoice = this.enabled;
    if (!this.enabled) { this.start(); return; }
    this.enabled = false;
    this.reflect(false);
    this.mix();
  }

  private async load(id: Track, ctx: AudioContext) {
    this.loading.add(id);
    try {
      let data: ArrayBuffer|undefined;
      if(id==='piano'){
        data=await this.introFile;
        this.introFile=undefined;
      }
      if(!data){
        const response = await fetch('/audio/' + id + '.mp3', { signal: this.request.signal });
        if (!response.ok) throw new Error('Audio unavailable');
        data=await response.arrayBuffer();
      }
      const buffer = await ctx.decodeAudioData(data);
      if (this.ended) return;
      const selected=music[this.score].id;
      // A choice can change while a large buffer is decoding.
      if(music.some(m=>m.id===id)&&id!==selected&&!(id==='drift'&&(this.score===0||this.score===2)))return;
      this.buffers.set(id,buffer);
      if(id==='buttonsound'&&performance.now()<this.pendingButtonUntil)this.button();
      if(this.pendingCue&&this.enabled&&effects[this.effect].id===id)this.listen();
      this.mix();
    } catch {
      if(!this.ended&&id===music[this.score].id)this.fail();
    } finally {this.loading.delete(id)}
  }

  // A felted key impact, a short case resonance and a quieter spring return.
  // Cache one mono sample. Small rate variations keep repeated keys distinct.
  private keySample(ctx:AudioContext) {
    const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.072),ctx.sampleRate);
    const samples=buffer.getChannelData(0);
    let noise=0;
    for(let i=0;i<samples.length;i++){
      const t=i/ctx.sampleRate;
      noise+=.36*(Math.random()*2-1-noise);
      const body=.44*Math.sin(2*Math.PI*318*t)*Math.exp(-165*t)
        +.25*Math.sin(2*Math.PI*1073*t)*Math.exp(-295*t);
      const click=1.3*noise*Math.exp(-330*t);
      const release=Math.max(0,t-.032);
      const spring=(.36*noise+.1*Math.sin(2*Math.PI*1570*release))
        *Math.min(1,release*2500)*Math.exp(-300*release);
      samples[i]=Math.min(1,t*3000)*(body+click)+spring;
    }
    return buffer;
  }

  typeKey(inputType:string) {
    const ctx=this.ctx;
    if(!this.enabled||this.paused||this.blackout||this.ended||!ctx||ctx.state!=='running')return;
    const erase=inputType==='deleteContentBackward'||inputType==='deleteContentForward';
    if(!erase&&inputType!=='insertText'&&inputType!=='insertCompositionText'&&inputType!=='insertLineBreak')return;
    // Mobile keyboards can send several edits for one physical tap.
    if(ctx.currentTime-this.lastKeyTime<.032)return;
    this.lastKeyTime=ctx.currentTime;
    const rate=(erase?.82:1)*(.95+Math.random()*.1);
    this.keyBuffer??=this.keySample(ctx);
    this.makeVoice(this.keyBuffer,.085+Math.random()*.016,false,0,rate);
  }

  private makeVoice(id: Track | AudioBuffer, volume: number, loop = false, offset = 0, rate = 1, when = 0): Voice | null {
    const ctx = this.ctx;
    const buffer = typeof id==='string'?this.buffers.get(id):id;
    if (!buffer || !ctx || !this.master || offset >= buffer.duration) return null;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(this.master);
    const voice = { source, gain };
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      this.shots.delete(voice);
    };
    source.start(when, offset);
    if (!loop) this.shots.add(voice);
    return voice;
  }

  private change(node: GainNode | undefined, level: number, seconds: number) {
    if (!node || !this.ctx) return;
    const now = this.ctx.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setTargetAtTime(level, now, seconds);
  }

  private mix() {
    if (!this.ctx || this.ended) return;
    const level = this.enabled && (this.auditioning || (!this.paused && !this.blackout)) ? this.volume : 0;
    if (this.masterLevel !== level) {
      this.masterLevel = level;
      this.change(this.master, level, level ? 0.22 : this.blackout ? 0.008 : 0.035);
    }
    const p = this.auditioning ? 0 : this.pressure;
    const swell = this.auditioning ? 0 : Math.min(1,Math.max(0,(20-this.remaining)/10));
    const selected=music[this.score];
    const wanted=new Map<Track,number>();
    if(selected.id)wanted.set(selected.id,selected.gain*(1+.28*swell)*(selected.id==='drift'?1+p*.34:1-p*p*.7));
    if(this.score===0||this.score===2)wanted.set('drift',(this.score===0?.21:.08)*(1+p*.34));
    wanted.set('gravity',p*p*(.22+.16*swell));
    // Keep the previous recording playing while the next is still decoding.
    const ready=!selected.id||this.buffers.has(selected.id);
    for(const [id,gain] of wanted){
      if(id==='piano'&&this.heldPiano!==undefined)continue;
      if(!this.loops.has(id)&&this.buffers.has(id)){
        const voice=this.makeVoice(id,0,true);
        if(voice){
          this.loops.set(id,voice);
          if(id==='piano')this.pianoStart=this.ctx.currentTime;
        }
      }
      this.change(this.loops.get(id)?.gain,gain,id==='gravity'?.12:.18);
    }
    if(ready)for(const [id,voice] of this.loops){
      if(wanted.has(id))continue;
      this.change(voice.gain,0,.14);
      voice.source.stop(this.ctx.currentTime+1.05);
      this.loops.delete(id);
      this.buffers.delete(id);
    }
    if (level && !this.auditioning && this.remaining <= 9.6 && this.remaining > 0 && !this.infallPlayed) {
      this.infallPlayed = !!this.makeVoice('infall', 0.37, false, 9.6 - this.remaining);
    }
  }

  release(reduced:boolean,gather:number) {
    const cue=effects[this.effect];
    if(!this.enabled||this.paused||!cue.id)return;
    const token=this.generation;
    const audible=()=>token===this.generation&&this.enabled&&!this.blackout&&!this.ended&&!this.paused;
    if(!reduced&&cue.id!=='passage'){
      window.setTimeout(()=>{
        if(audible())this.makeVoice('passage',.11);
      },Math.max(0,(gather-.79)*1000));
    }
    // Align the attack with the moment the separate beads gather into one.
    const offset=0.34;
    window.setTimeout(()=>{
      if(audible()&&cue.id)this.makeVoice(cue.id,cue.gain*(reduced?.52:.83),false,0,cue.rate);
    },reduced?0:Math.max(0,(gather-offset)*1000));
  }

  landed() {
    const cue=effects[this.effect];
    if(this.enabled&&!this.blackout&&!this.paused&&cue.id) {
      this.makeVoice(cue.id,cue.gain*.64,false,0,cue.rate*.87);
    }
  }

  button(){
    if(!this.enabled||this.paused||this.blackout||this.ended)return;
    if(!this.buffers.has('buttonsound')){
      this.pendingButtonUntil=performance.now()+140;
      return;
    }
    this.pendingButtonUntil=0;
    if(this.lastButton&&this.shots.has(this.lastButton))this.change(this.lastButton.gain,0,.012);
    this.lastButton=this.makeVoice('buttonsound',.105,false,.048)??undefined;
  }

  // The ten identical ticks are spaced by exactly 44,100 samples. Schedule
  // the track against audio time so dropped render frames cannot delay a beat.
  private syncClock(seconds:number){
    const ctx=this.ctx;
    if(!ctx||this.paused||this.ended)return;
    const end=ctx.currentTime+seconds;
    if(this.clockVoice){
      if(seconds>0&&Math.abs(this.clockEnd-end)<.12)return;
      this.clockVoice.source.stop();
      this.clockVoice=undefined;
    }
    if(!this.enabled||ctx.state!=='running'||seconds<=0||seconds>10.5)return;
    this.clockEnd=end;
    this.clockVoice=this.makeVoice('countdown',.34,false,Math.max(0,10-seconds),1,Math.max(ctx.currentTime,end-10))??undefined;
  }

  update(seconds: number) {
    this.remaining = seconds;
    this.syncClock(seconds);
    const pressure = Math.max(0, Math.min(1, (60 - seconds) / 60));
    if (Math.abs(pressure - this.pressure) > 0.002 || !this.infallPlayed && seconds <= 9.6 || seconds <= 0 && !this.blackout) {
      this.pressure = pressure;
      this.blackout = seconds <= 0;
      if(this.blackout && !this.paused)this.auditioning=false;
      this.mix();
    }
  }

  private fadeShots() {
    this.pendingButtonUntil=0;
    if(this.clockVoice){
      this.clockVoice.source.stop();
      this.shots.delete(this.clockVoice);
      this.clockVoice=undefined;
    }
    this.generation++;
    this.auditioning=false;
    this.audition=undefined;
    this.pendingCue=false;
    this.shots.forEach(v => {
      this.change(v.gain, 0, .012);
      v.source.stop((this.ctx?.currentTime ?? 0) + .08);
    });
    this.infallPlayed = false;
  }

  pause(on: boolean) {
    this.paused = on;
    this.auditioning=false;
    if (on) this.fadeShots();
    this.mix();
  }

  reset(seconds = Infinity) {
    this.fadeShots();

    this.pressure = Math.max(0, Math.min(1, (60 - seconds) / 60));
    this.remaining = seconds;
    this.paused = false;
    this.blackout = seconds <= 0;
    this.mix();
  }

  dispose() {
    this.ended = true;
    this.request.abort();
    void this.ctx?.close().catch(() => {});
    this.keyBuffer=undefined;
    this.buffers.clear();
    this.loops.clear();
    this.shots.clear();
  }
}
