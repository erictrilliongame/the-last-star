/** Chords in piano.mp3 reach their attacks at 0.30, 3.00, 5.95 and 8.87s.
 * The words begin a little before each attack so they're visible on the note. */
export const phrases=[
  {start:0,end:2.91,lines:['Some words are never spoken.'],cue:[.05,.28,.54,.72,.95]},
  {start:2.91,end:5.84,lines:['Some feelings are never shared.'],cue:[2.91,3.16,3.46,3.64,3.89]},
  {start:5.84,end:9.98,lines:['Before this year ends,','let the stars carry them away.'],
    cue:[5.84,6.03,6.2,6.41,6.98,7.10,7.28,7.6,7.86,8.17]},
] as const;
export const introLength=phrases[2].end;
export const phraseAt=(t:number)=>phrases.findIndex(p=>t>=p.start&&t<p.end);
