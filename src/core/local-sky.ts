import {newKey, validStar, type Star, type SavedStar} from './sky.js';

const storageKey = 'the-last-star.demo.v1';

export function parseSky(raw: string | null): Star[] {
  try {
    const items: unknown = JSON.parse(raw || '[]');
    if (!Array.isArray(items)) return [];
    if (!items.every((s, i) => validStar(s) && s.id === i + 1 &&
      (s.partner === null || items[s.partner - 1]?.partner === s.id))) return [];
    return items.map(({id, partner, invite}) => ({id, partner, invite}));
  } catch {
    return [];
  }
}

// Only star numbers, pairings and local invitation codes belong in this array.
export function addStar(stars: Star[], token: string | null): Star {
  const partner = token && stars.find(star => star.invite === token);
  const star: Star = {
    id: stars.length + 1,
    partner: partner ? partner.id : null,
    invite: partner ? null : newKey()
  };
  if (partner) {
    partner.partner = star.id;
    partner.invite = null;
  }
  stars.push(star);
  return star;
}

export class LocalSky {
  private stars: Star[] = [];
  private selected = 0;
  private active = true;
  persistent = true;
  lostSeat = false;

  constructor(private notify: () => void, signal: AbortSignal) {
    this.read();
    window.addEventListener('storage', event => {
      if (event.key && event.key !== storageKey) return;
      this.read();
      if (this.active) this.notify();
    }, {signal});
  }

  private read() {
    if (!this.persistent) return;
    try {
      this.stars = parseSky(localStorage.getItem(storageKey));
    } catch {
      this.persistent = false;
    }
  }

  get saved(): SavedStar[] {return this.stars.map(({id}) => ({id})).reverse()}
  get mine() {return this.stars[this.selected - 1]}
  get stats() {return {stars: this.stars.length}}
  setActive(active: boolean) {this.active = active}
  clearSelection() {this.selected = 0; this.lostSeat = false}

  invitation(token: string) {
    this.read();
    return this.stars.find(s => s.invite === token)?.id;
  }

  restore(item: SavedStar) {
    this.read();
    if (!this.stars[item.id - 1]) return false;
    this.selected = item.id;
    this.lostSeat = false;
    this.notify();
    return true;
  }

  async release(token: string | null) {
    const save = () => {
      this.read();
      const star = addStar(this.stars, token);
      this.selected = star.id;
      this.lostSeat = !!token && !star.partner;
      try {
        if (this.persistent) localStorage.setItem(storageKey, JSON.stringify(this.stars));
      } catch {
        this.persistent = false;
      }
      this.notify();
    };
    // Two tabs can release stars simultaneously. Re-read inside the lock.
    if (navigator.locks) {
      try {await navigator.locks.request(storageKey, save);return}
      catch (error) {if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error}
    }
    save();
  }
}
