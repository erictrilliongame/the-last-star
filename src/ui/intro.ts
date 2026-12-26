import {phraseAt,phrases} from '../core/intro.js';
import {smooth} from '../core/galaxies.js';

/** Only the current line exists. Layout changes on phrase boundaries, never per frame. */
export class Introduction {
  private index=-1;
  private words:HTMLElement[]=[];
  constructor(private el:HTMLElement){}
  reset(){
    this.index=-1;
    this.words=[];
    this.el.replaceChildren();
  }
  show(t:number,reduced:boolean){
    const index=phraseAt(t);
    if(index<0)return false;
    const phrase=phrases[index];
    if(this.index!==index){
      this.reset();
      this.index=index;
      this.el.setAttribute('aria-label',phrase.lines.join(' '));
      for(const [i,line] of phrase.lines.entries()){
        const row=document.createElement('span');
        row.className='intro-line';
        row.setAttribute('aria-hidden','true');
        for(const [j,word] of line.split(' ').entries()){
          const span=document.createElement('span');
          span.textContent=word;
          span.style.setProperty('--dust-x',(10+(7*j+i*19)%22)+'px');
          span.style.setProperty('--dust-y',(-7-(j*13+i*5)%16)+'px');
          if(j)row.append(' ');
          row.append(span);
          this.words.push(span);
        }
        if(i)this.el.append(' ');
        this.el.append(row);
      }
    }
    const out=smooth((t-phrase.end+.62)/.60);
    this.el.style.opacity=String(reduced?1:1-out);
    for(let i=0;i<this.words.length;i++){
      const el=this.words[i];
      const value=reduced?1:smooth((t-phrase.cue[i])/.62);
      el.style.opacity=String(value);
      el.style.transform=reduced?'none':'translate3d('+(out*(3+(i%4)*1.7))+'px,'+((1-value)*9-out*(4+i%3*3))+'px,0)';
      el.style.setProperty('--spark',String(reduced?0:Math.sin(Math.PI*value)*.54+out*.7));
    }
    return true;
  }
}
