import {setupDismiss} from './dialog-motion.js';
import {nightLabel} from '../core/clock.js';
import {numberOf} from '../core/sky.js';

/** Static markup only. Visitor input is never inserted as HTML. */
const link = (href: string, label: string) =>
  `<a href="${href}" rel="noopener noreferrer" target="_blank">${label}<span aria-hidden="true"> ↗</span></a>`;

const paper = (url: string, author: string, title: string, detail: string) =>
  `<article><h3>${title}</h3><p>${detail}</p>${link(url, author)}</article>`;

const sound = (author: string, id: number, title: string) =>
  `<li>${link(`https://freesound.org/people/${encodeURIComponent(author)}/sounds/${id}/`,title)}<span>${author}</span></li>`;

export const notes = `
  <dialog id="notes" aria-labelledby="notes-title">
    <header class="panel-head">
      <h2 id="notes-title">Behind the stars</h2>
      <div role="tablist" aria-label="Information">
        <button role="tab" id="info-tab" aria-selected="true" aria-controls="info">Info</button>
        <button role="tab" id="about-tab" aria-selected="false" tabindex="-1" aria-controls="about">About</button>
        <button role="tab" id="science-tab" aria-selected="false" tabindex="-1" aria-controls="science">Research</button>
        <button role="tab" id="privacy-tab" aria-selected="false" tabindex="-1" aria-controls="privacy">Privacy</button>
        <button role="tab" id="credit-tab" aria-selected="false" tabindex="-1" aria-controls="credit">Credits</button>
      </div>
      <button class="close" aria-label="Close information" data-close>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg>
      </button>
    </header>
    <div class="reading">
      <section role="tabpanel" id="info" aria-labelledby="info-tab" tabindex="0">
        <h3 id="info-label">Your star</h3>
        <p id="info-star"></p>
        <p id="info-partner" hidden></p>
        <h3>Watch the stars fall</h3>
        <p>December 31, 2026 · 11:59 PM IST</p>
        <p id="info-local" hidden></p>
      </section>
      <section role="tabpanel" id="about" aria-labelledby="about-tab" tabindex="0" hidden>
        <h3>One sky for the last night of 2026</h3>
        <p>Write one thing you would like to leave here. Press Enter, tap Let go or swipe it up. Your words dissolve into a star. Only you see what you wrote.</p>
        <p>This is a local preview of the 2026 sky. Choose <strong>Play all</strong> in the bottom bar to see the whole journey, including midnight. The preview stays available after 2026.</p>
        <h3>When is midnight?</h3>
        <p>1 January 2027, 00:00 IST (UTC+05:30).<br>In your time zone, <span id="local-time"></span>.</p>
        <h3>Leave together</h3>
        <p>Choose <strong>Leave together</strong> and open its link in a second tab of this browser. Release another star there to see them orbit together.</p>
        <h3>Find your way back</h3>
        <p>LS stands for Last Star. Return in the same browser and choose <strong>Find my star</strong>. If you’ve released more than one, choose its LS number.</p>
        <h3>Star card</h3>
        <p>Choose <strong>Star card</strong> after your star arrives to save a portrait of your galaxy. Paired stars appear on the same card. Download the image, or share it directly on supported devices.</p>
        <h3>Surprise</h3>
        <p>Once your star arrives, try <strong>Surprise</strong>. Each click reshapes the sky and saves your view on this device. Your number and shared orbit stay the same.</p>
      </section>
      <section role="tabpanel" id="science" aria-labelledby="science-tab" tabindex="0" hidden>
        <p class="lead">Research shaped the design. This experience has not been clinically tested and makes no promise of relief.</p>
        ${paper('https://doi.org/10.1177/0956797612449176','Briñol and colleagues · 2013','Why you release the words yourself',
          'In experiments, people relied less on written thoughts when making judgments after discarding them. The upward swipe gives you a similar physical choice. The experiments measured judgments, not lasting emotional change.')}
        ${paper('https://doi.org/10.1016/j.jesp.2017.03.009','Mogan, Fischer and Bulbulia · 2017','Why one midnight',
          'A review of 42 studies linked synchronized actions to a greater sense of connection. We use one server clock for everyone. Watching the same sky online is a creative interpretation of that research.')}
        ${paper('https://pubmed.ncbi.nlm.nih.gov/21217764/','Salimpoor and colleagues · 2011','Why the music builds',
          'Researchers observed different patterns of brain activity as listeners anticipated and reached an emotional peak in music. The slow rise in sound and three seconds of silence are our own choices.')}
        ${paper('https://science.nasa.gov/svs/black-hole-accretion-disk-visualization/','NASA · Accretion disk visualization','A sinkhole in space',
          'Strong gravity bends light from the far side of a disk. Material moving toward you can look brighter. The spirals and funnel you see here are an artistic interpretation. The animation does not simulate relativistic light paths.')}
        ${paper('https://developer.mozilla.org/en-US/blog/javascript-intl-segmenter-i18n/','MDN · Text segmentation','From words to light',
          'The browser finds whole words in your sentence, including contractions. A few points from the shape of each word become a small star. Their paths meet at the center of the screen.')}
        ${paper('https://web.dev/articles/rendering-performance/','web.dev · Rendering performance','Keeping motion smooth',
          'Each path follows elapsed time. The renderer reuses light textures and lowers detail when frames repeatedly take too long. The target is 60 frames per second on a 60 Hz display.')}
        ${paper('https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions','W3C · Animation from interactions','A quieter option',
          'If your device requests reduced motion, the words fade and the sky appears without a moving camera. You can switch the sound off separately.')}
      </section>
      <section role="tabpanel" id="privacy" aria-labelledby="privacy-tab" tabindex="0" hidden>
        <h3>Your words stay in this tab</h3>
        <p>This site keeps your draft in memory while you write. It clears the input on release and removes the animated words as they dissolve. The site never sends the words or your name to the server. There is no message history to recover.</p>
        <h3>Stored in this browser</h3>
        <p>Star numbers, invitation codes, pairings and your visual preferences stay in local browser storage. Clearing site data removes your stars. Preview scenes never add a star.</p>
        <h3>Cards and invitations</h3>
        <p>Cards show your galaxy and star numbers. Your words are never part of the image. Invitation links work between tabs on this device in the same browser profile.</p>
        <p>Music, fonts and visuals load from this site. Your browser may cache these files. External links open other sites with their own policies. Your keyboard, browser extensions and device features operate separately.</p>
      </section>
      <section role="tabpanel" id="credit" aria-labelledby="credit-tab" tabindex="0" hidden>
        <h3>Galaxy Scene</h3>
        <p>The eight galaxy shapes use ${link('https://riotters.dev/galaxy-scene','Galaxy Scene by Riotters R&amp;D')}. We adapted the exported Three.js scene for the camera paths, shared countdown and final collapse. The light around your star uses the same colors as the disk.</p>
        <h3>Music &amp; sound</h3>
        <p>Five recordings from Freesound, released by their creators under ${link('https://creativecommons.org/publicdomain/zero/1.0/','CC0 1.0')}. Edited, retuned and mixed for this sky. The ambient layer is drawn from the piano recording. The button and countdown sounds come from the project’s own audio files. Web Audio creates the keyboard clicks on your device.</p>
        <ul class="sources">
          ${sound('deadrobotmusic',668907,'Free Cinematic Emotional Piano')}
          ${sound('deadrobotmusic',654709,'Windchime Chord 4')}
          ${sound('doudar41',728523,'Soft Synth Whoosh and Impact Sci fi')}
          ${sound('qubodup',184936,'Cinematic Rumble')}
          ${sound('cookies+policy',555243,'Bright Cinematic Boom')}
        </ul>
        <h3>Visuals &amp; type</h3>
        <p>The galaxy and stars use ${link('/licenses/three.txt','Three.js')} and Canvas.</p>
        <p>${link('/licenses/dudu-calligraphy.txt','Dudu Calligraphy')} for the handwritten text, ${link('/licenses/karla.txt','Karla')} for controls, ${link('/licenses/lora.txt','Lora')} for headings and ${link('/licenses/cormorant-garamond.txt','Cormorant Garamond')} for star cards.</p>
      </section>
    </div>
    <button id="notes-scroll" hidden aria-label="Scroll down">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18m-7-7 7 7 7-7"/></svg>
    </button>
  </dialog>`;

export function updateStarInfo(d:HTMLDialogElement,id:number,partner:number,preview:boolean) {
  d.querySelector('#info-label')!.textContent=preview?'Preview star':'Your star';
  const star=d.querySelector<HTMLElement>('#info-star')!;
  star.textContent=id?numberOf(id):'Your star number will appear here once you release a thought.';
  star.classList.toggle('assigned',!!id);
  const other=d.querySelector<HTMLElement>('#info-partner')!;
  other.hidden=!partner;
  other.textContent=partner?'Sharing an orbit with '+numberOf(partner):'';
}

export function setupNotes(d: HTMLDialogElement, deadline: number) {
  d.querySelector('#local-time')!.textContent = new Intl.DateTimeFormat('en-US', {
    dateStyle:'long',timeStyle:'long',
  }).format(deadline);
  const local=d.querySelector<HTMLElement>('#info-local')!;
  const when=nightLabel();
  if(when){
    local.textContent='Your time · '+when;
    local.hidden=false;
  }
  const tabs = Array.from(d.querySelectorAll<HTMLButtonElement>('[role=tab]'));
  const reading = d.querySelector<HTMLElement>('.reading')!;
  const arrow=d.querySelector<HTMLButtonElement>('#notes-scroll')!;
  function updateArrow(){
    // Ignore the panel's temporary slide-in transform when measuring overflow.
    const panel=reading.querySelector<HTMLElement>('[role=tabpanel]:not([hidden])');
    const end=(panel?.offsetHeight??0)-reading.clientHeight;
    arrow.hidden=end<=2;
    const up=reading.scrollTop>=end-2;
    if(arrow.classList.contains('up')!==up){
      arrow.classList.toggle('up',up);
      arrow.setAttribute('aria-label',up?'Back to top':'Scroll down');
    }
  }
  arrow.onclick=()=>reading.scrollTo({
    top:arrow.classList.contains('up')?0:reading.scrollTop+reading.clientHeight*.78,
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'
  });
  reading.addEventListener('scroll',updateArrow,{passive:true});
  const resize=new ResizeObserver(updateArrow);
  d.addEventListener('close',()=>resize.disconnect());
  setupDismiss(d,d.querySelector<HTMLElement>('[data-close]')!,reading);
  function select(i: number) {
    tabs.forEach((tab,n) => {
      tab.tabIndex = n === i ? 0 : -1;
      tab.setAttribute('aria-selected', String(n === i));
      d.querySelector<HTMLElement>('#'+tab.getAttribute('aria-controls'))!.hidden = n !== i;
    });
    reading.scrollTop = 0;
    resize.disconnect();
    resize.observe(reading);
    resize.observe(reading.querySelector('[role=tabpanel]:not([hidden])')!);
    updateArrow();
    tabs[i]!.focus({ preventScroll:true });
  }
  tabs.forEach((tab,i) => {
    tab.onclick = () => select(i);
    tab.onkeydown = e => {
      const target:Record<string,number> = {
        ArrowRight:(i+1)%tabs.length, ArrowLeft:(i+tabs.length-1)%tabs.length,
        Home:0, End:tabs.length-1,
      };
      if (e.key in target) { e.preventDefault(); select(target[e.key]!); }
    };
  });
  return () => {
    d.showModal();
    select(0);
  };
}
