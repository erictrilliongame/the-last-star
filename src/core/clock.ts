export const DEADLINE_ISO_UTC = '2026-12-31T18:30:00.000Z';
export const DEADLINE_MS = Date.parse(DEADLINE_ISO_UTC);

export interface CountdownParts {
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
  formatted: string;
}

export function formatCountdownParts(remainingMs: number): CountdownParts {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const dd = String(days).padStart(2, '0');
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  return {
    days: dd,
    hours: hh,
    minutes: mm,
    seconds: ss,
    formatted: `${dd} : ${hh} : ${mm} : ${ss}`,
  };
}


// Preserve the original date on screen, but keep this demo playable after 2026.
// Only preview controls can start the finale.
export function demoTime(now: number) {
  const left = DEADLINE_MS - now;
  const day = 86_400_000;
  return left > 60_000 ? left : day - ((60_000 - left) % day) + 60_000;
}
export function nightLabel(){
  if(Intl.DateTimeFormat().resolvedOptions().timeZone.match(/^Asia\/(Calcutta|Kolkata)$/))
    return null;
  return new Intl.DateTimeFormat('en-US',{
    month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short',
  }).format(DEADLINE_MS-60000);
}
