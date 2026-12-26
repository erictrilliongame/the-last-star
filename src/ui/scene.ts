import {togetherHTML} from './together.js';
import {cardHTML} from './star-card.js';
import {notes} from './notes.js';

export const previews=['title','intro','write','flight','pair','galaxy','arrivals','final60','hole','final10','midnight','closed','all'] as const;
export type Mode='live'|typeof previews[number];
export const previewTime:Partial<Record<Mode,number>>={final60:60,hole:18,final10:10,midnight:2,closed:-6};

const labels:Record<Mode,string>={live:'Live',title:'Opening',intro:'Intro',write:'Write',flight:'Star flight',galaxy:'Galaxy',arrivals:'Arrivals',pair:'Paired stars',final60:'Last minute',hole:'Black hole',final10:'10 seconds',midnight:'Midnight',closed:'Ending',all:'Play all'};
export const scene=`
  <div id="vortex" aria-hidden="true"></div>
  <div id="sky" aria-hidden="true"></div>
  <main>
    <div id="cover" class="center">
      <button id="enter" aria-label="Begin">
        <span id="opening" class="title">Before 2026 <em>slips away…</em></span>
        <span id="open-hint" class="hint"><span class="mouse-word">Click</span><span class="touch-word">Tap</span> anywhere to begin</span>
      </button>
    </div>
    <section id="guide" class="center" aria-live="polite" hidden>
      <h1 id="phrase"></h1>
      <button id="skip">Skip intro</button>
    </section>
    <section id="write" class="center" hidden>
      <label for="thought" class="question">What would you like to <em>leave in 2026?</em></label>
      <textarea rows="1" id="thought" lang="en" maxlength="500" autocomplete="off" spellcheck="false"
        placeholder="Write what you couldn’t say out loud." autocapitalize="sentences" autocorrect="off" dir="auto" aria-describedby="hint"></textarea>
      <div class="send"><button id="release" aria-label="Release your thought" disabled>Let go</button><span id="hint"></span></div>
    </section>
    <div id="embers" aria-hidden="true" class="center" hidden></div>
    <section id="after" class="center" hidden>
      <h1 id="receipt">Your star is here.</h1><p id="joined"></p>
    </section>
    <section id="final" class="center" hidden>
      <div id="numeral" role="timer"></div><div id="eclipse-message"></div>
    </section>
    <section id="farewell" class="center" aria-live="polite" hidden>
      <h1 id="end-title"></h1><button id="back">Return to the sky</button>
    </section>
  </main>
  <div id="time" role="timer" hidden><span id="remaining"></span><span class="time-label"> until midnight in India</span></div>
  <div id="transport" hidden>
    <button id="restart">Restart</button><button id="pause">Pause</button>
    <input type="range" id="seek" aria-label="Preview timeline" min="0" max="68" step=".1" value="0">
    <span id="elapsed"></span>
  </div>
  ${togetherHTML}
  ${cardHTML}
  <footer>
    <div id="meta"><button id="help" aria-label="Star info, about, research, privacy and credits" aria-haspopup="dialog">?</button>
      <button id="sound" aria-pressed="true"><span id="sound-state">Sound on</span>
        <svg class="mobile-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 9h4l5-4v14l-5-4H3Z"/>
          <path class="waves" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>
          <path class="muted" d="m16 10 5 5m0-5-5 5"/>
        </svg></button></div>
    <div id="galaxy-tools">
      <button id="again" hidden><span>Write again</span>
        <svg class="mobile-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v6h6M4 10a8.25 8.25 0 1 1 .6 6"/></svg>
      </button>
      <button id="randomise" title="Change the shape and colors of this galaxy">Surprise</button>
    </div>
    <div id="personal">
      <button id="find-star" hidden>Find my star</button>
      <button id="skip-invite" hidden>Continue alone</button>
    </div>
  </footer>
  <nav id="testbar" aria-label="Local preview controls" hidden>
    <span id="preview-label">Preview</span>
    <div id="test-scroll">${(Object.keys(labels) as Mode[]).map(id=>'<button data-demo="'+id+'" title="'+(id==='live'?'Real releases are saved':'Preview only · no star is saved')+'">'+labels[id]+'</button>').join('')}
      <button data-live-action="invite" title="Invite someone to a live star">Leave together</button>
      <button data-live-action="find" title="Find a live star in this browser">Find my star</button>
    </div>
    <button id="bar-toggle" aria-expanded="true" aria-controls="test-scroll" title="Hide preview controls">Hide</button>
  </nav>
  ${notes}
`;
