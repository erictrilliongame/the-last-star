import {setupDismiss} from './dialog-motion.js';
import {isInviteHash} from '../core/sky.js';
import {LocalSky} from '../core/local-sky.js';
import {invitationURL,numberOf,readInvite,type SavedStar} from '../core/sky.js';

export const togetherHTML=`
  <div id="social" hidden>
    <p id="star-state" role="status"></p>
    <button id="try-star" aria-haspopup="dialog" hidden><span>Try me</span></button>
  </div>
  <dialog id="star-menu" aria-label="Star options">
    <button id="close-menu" aria-label="Close star options">Close</button>
    <div id="star-actions">
      <button id="make-card" hidden aria-haspopup="dialog">Star card</button>
      <button id="together" aria-haspopup="dialog">Leave together</button>
      <button id="collection" aria-haspopup="dialog">My stars</button>
    </div>
  </dialog>
  <dialog id="companion" aria-labelledby="companion-title">
    <button class="close" id="dismiss" aria-label="Close">Close</button>
    <div class="companion-content">
    <h2 id="companion-title"></h2>
    <p id="companion-message"></p>
    <div id="invitation" hidden>
      <input id="invite-link" aria-label="One-use invitation link" readonly />
      <div class="pair-actions">
        <button id="copy-link" aria-live="polite"><span>Copy link</span><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m4 12 5 5L20 6"/></svg></button><button id="send-link">Share link</button>
      </div>
      <p id="device-note"></p>
    </div>
    <div id="saved-list" hidden></div>
    <p id="companion-result" role="status"></p>
    </div>
  </dialog>`;

export class Together {
  readonly sky:LocalSky;
  private token:string|null=null;
  private checking=0;
  private inviteStatus='';
  private saving=false;
  private dialog:HTMLDialogElement;
  private menu:HTMLDialogElement;
  private initialTitle:string;
  private active=true;
  private get<T extends HTMLElement=HTMLElement>(id:string){return this.root.querySelector<T>('#'+id)!}
  private text(id:string,value:string){
    const el=this.get(id);
    if(el.textContent!==value)el.textContent=value;
  }
  constructor(private root:HTMLElement,signal:AbortSignal,private redraw:()=>void,private returnToOrbit:()=>void,private prepareReturn:()=>Promise<void>){
    this.sky=new LocalSky(()=>this.redraw(),signal);
    this.initialTitle=this.get('opening').innerHTML;
    this.dialog=this.get('companion');
    this.menu=this.get('star-menu');
    const trigger=this.get<HTMLButtonElement>('try-star');
    trigger.onclick=()=>this.menu.showModal();
    // Keep the neon renderer out of the opening and writing scenes.
    const watcher=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting))return;
      watcher.disconnect();
      void import('./neon.js').then(({mountNeon})=>{
        if(signal.aborted)return;
        const dispose=mountNeon(trigger);
        signal.addEventListener('abort',dispose,{once:true});
      }).catch(()=>{ /* The glowing text remains usable without WebGL. */ });
    });
    watcher.observe(trigger);
    signal.addEventListener('abort',()=>watcher.disconnect(),{once:true});
    // Keep the menu in the native dialog stack so Escape and Close restore focus.
    setupDismiss(this.menu,this.get('close-menu'));
    setupDismiss(this.dialog,this.get('dismiss'));
    this.dialog.onclose=()=>{
      this.resetCopy();
      this.get<HTMLInputElement>('invite-link').value='';
      this.get('saved-list').replaceChildren();
    };
    this.get('copy-link').onclick=()=>void this.copy();
    this.get('send-link').onclick=()=>void this.share();
    this.get('together').onclick=()=>{
      if(!this.active)this.open('Leave together','Release a star in Live to invite someone.',false);
      else if(this.sky.mine?.partner)this.open('Leave together','Your star already shares an orbit with '+numberOf(this.sky.mine.partner)+'.',false);
      else this.invite();
    };
    this.get('find-star').onclick=()=>this.find();
    this.get('collection').onclick=()=>{
      if(!this.active)this.open('My stars','Sample stars are only previews. Your saved stars are available in Live.',false);
      else this.find(false,true);
    };
    this.get('skip-invite').onclick=()=>{this.dropInvite();this.redraw()};
  }
  private dropInvite(removeLink=true){
    this.checking++;
    this.token=null;this.inviteStatus='';
    if(removeLink&&isInviteHash(location.hash)){
      const url=new URL(location.href);
      url.hash='';
      history.replaceState(null,'',url);
    }
    this.get('opening').innerHTML=this.initialTitle;
    this.get('open-hint').textContent=matchMedia('(pointer:coarse)').matches?'Tap anywhere to begin':'Click anywhere to begin';
    this.get('skip-invite').hidden=true;
    this.get<HTMLButtonElement>('enter').disabled=false;
  }
  private async checkInvitation(){
    if(!isInviteHash(location.hash)){this.dropInvite();return}
    const token=readInvite(location.hash);
    const check=++this.checking;
    this.token=null;
    this.get('opening').innerHTML=this.initialTitle;
    this.get<HTMLButtonElement>('enter').disabled=true;
    this.text('open-hint','Checking your invitation…');
    try{
      const id=token?await this.sky.invitation(token):null;
      if(check!==this.checking)return;
      if(id){
        this.token=token;
        this.text('opening','Someone saved you a place among the stars.');
        this.text('open-hint','Join '+numberOf(id)+' · Only you can read your words');
        this.get('skip-invite').hidden=false;
        return;
      }else this.inviteStatus='This seat is already taken or the link has expired.';
    }catch{
      if(check!==this.checking)return;
      this.inviteStatus='Couldn’t check the link. Reload to try again.';
    }finally{
      if(check===this.checking){
        this.get<HTMLButtonElement>('enter').disabled=false;
        if(!this.token){
          this.text('opening',this.inviteStatus);
          this.text('open-hint','Continue on your own');
        }
        this.redraw();
      }
    }
  }
  setLive(active:boolean){
    this.active=active;
    this.checking++;
    this.dialog.close();
    this.sky.setActive(active);
    this.sky.clearSelection();
    if(active)void this.checkInvitation();
    else this.dropInvite(false);
    this.redraw();
  }
  get ready(){return !this.get<HTMLButtonElement>('enter').disabled}
  get dialogOpen(){return this.dialog.open||this.menu.open}
  get busy(){return this.saving}
  async commit(){
    if(this.saving)return;
    const token=this.token;
    this.dropInvite();
    this.saving=true;
    try {await this.sky.release(token)}
    finally {this.saving=false;this.redraw()}
  }
  render(after:boolean,sample=false){
    const star=this.sky.mine;
    this.get('skip-invite').hidden=!this.token||this.root.dataset.scene!=='cover';
    this.get('find-star').hidden=!this.active||this.root.dataset.scene!=='cover'||!this.sky.saved.length||!!this.token||!this.ready;
    this.get('social').hidden=!after&&!sample;
    this.get('social').classList.toggle('sample',sample);
    this.get('try-star').hidden=!sample&&!(after&&star);
    if(!sample&&!(after&&star))this.menu.close();
    if(!after)return;
    const stats=this.sky.stats;
    const count=stats.stars.toLocaleString('en');
    const together=star?.partner;
    this.text('receipt',star?together?'Two stars, one orbit.':'You are '+numberOf(star.id)+'.':
      this.saving?'Finding your place…':'Your star is here.');
    this.text('joined',together&&star?
      [star.id,together].sort((a,b)=>a-b).map(numberOf).join('  ·  '):
      star||this.saving?'':'This star is unavailable.');
    const status=[];
    if(star&&this.sky.lostSeat)status.push('Someone joined first. Your star has its own orbit.');
    if(star&&!this.sky.persistent)status.push('This browser can only keep your star in this tab.');
    if(star){
      status.push(count+(stats.stars===1?' star':' stars')+' in the same sky.');
    }
    const label=this.get('star-state'), next=status.join('\n');
    if(label.textContent!==next&&label.textContent&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      label.animate([{opacity:.35},{opacity:1}],{duration:750,easing:'ease-out'});
    }
    this.text('star-state',next);
    if(together&&this.dialog.open&&!this.get('invitation').hidden)this.dialog.close();
  }
  private open(title:string,body:string,invite:boolean){
    this.text('companion-title',title);
    this.text('companion-message',body);
    this.text('companion-result','');
    this.get('invitation').hidden=!invite;
    this.get('saved-list').hidden=invite;
    if(!this.dialog.open)this.dialog.showModal();
    this.dialog.scrollTop=0;
  }
  private invite(){
    const star=this.sky.mine;
    if(!star?.invite)return;
    this.get<HTMLInputElement>('invite-link').value=invitationURL(location.origin,star.invite,star.id);
    this.get('send-link').hidden=typeof navigator.share!=='function';
    this.text('device-note','Local demo · Open this link in another tab of this browser.');
    this.open('Save a place beside '+numberOf(star.id)+'.',
      'Release a second star in that tab to see the two stars orbit together.',true);
  }
  private copyTimer=0;
  private resetCopy(){
    clearTimeout(this.copyTimer);
    this.get('copy-link').removeAttribute('aria-label');
  }
  private async copy(){
    const input=this.get<HTMLInputElement>('invite-link');
    const link=input.value;
    this.text('companion-result','');
    try{
      await navigator.clipboard.writeText(link);
      if(!this.dialog.open||input.value!==link)return;
      clearTimeout(this.copyTimer);
      this.get('copy-link').setAttribute('aria-label','Copied');
      this.copyTimer=window.setTimeout(()=>this.resetCopy(),1600);
    }catch{
      if(!this.dialog.open||input.value!==link)return;
      this.resetCopy();
      input.focus();input.select();
      this.text('companion-result','Copy the selected link to send your invitation.');
    }
  }
  private async share(){
    const star=this.sky.mine;
    if(!star?.invite)return;
    try{
      await navigator.share({title:'Leave together',text:'I saved you a place beside '+numberOf(star.id)+'.',url:this.get<HTMLInputElement>('invite-link').value});
    }catch(error){
      if(!(error instanceof DOMException&&error.name==='AbortError'))this.text('companion-result','Use Copy link to send it instead.');
    }
  }
  previewAction(invite:boolean){
    if(this.saving||!this.active)return;
    if(invite&&this.sky.mine?.invite){this.invite();return}
    if(this.sky.saved.length){this.find(invite);return}
    this.open(invite?'Leave together':'Find my star',
      'First release a star in Live. You can then return here to find your star or invite someone into its orbit. Sample scenes leave no record.',false);
  }
  private find(invite=false,showList=false){
    if(!showList&&!invite&&this.sky.saved.length===1){
      void this.restore(this.sky.saved[0],false,true);
      return;
    }
    const list=this.get('saved-list');
    this.open(showList?'My stars':'Your stars',invite?'Choose a star to share its orbit.':'Saved in this browser.',false);
    list.replaceChildren();
    for(const item of this.sky.saved){
      const b=document.createElement('button');
      b.textContent=numberOf(item.id);
      b.onclick=()=>void this.restore(item,invite);
      list.append(b);
    }
    if(!showList&&this.sky.saved.length===1)void this.restore(this.sky.saved[0],invite);
  }
  private async restore(item:SavedStar,invite=false,direct=false){
    if(this.saving)return;
    this.saving=true;
    const current=()=>this.active&&(direct?this.root.dataset.scene==='cover':this.dialog.open);
    const target=direct?'find-star':'companion-result';
    this.text(target,'Finding your star…');
    try{
      const [found]=await Promise.all([this.sky.restore(item),this.prepareReturn()]);
      if(!current())return;
      if(!found)throw new Error('Star unavailable');
      this.dropInvite();
      this.returnToOrbit();
      if(!invite){this.dialog.close();this.menu.close()}
      else if(this.sky.mine?.invite)this.invite();
      else this.open('Two stars, one orbit.','This star already has a companion. Release another live star to share a new invitation.',false);
    }catch{
      if(!current())return;
      const message='This local star is no longer available.';
      if(direct)this.open('Find my star',message,false);
      else this.text('companion-result',message);
    }finally{
      if(direct)this.text('find-star','Find my star');
      this.saving=false;
      this.redraw();
    }
  }
}
