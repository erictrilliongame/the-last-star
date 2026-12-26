/** Time relative to midnight. Previews never adjust the server clock. */
export class PreviewPlayer {
  private anchor = 0;
  private value = 60;
  paused = false;
  active = false;
  start(seconds: number, now: number) {
    this.anchor = now;
    this.value = seconds;
    this.active = true;
    this.paused = false;
  }
  read(now: number) {
    return Math.max(-8, this.value - (this.paused ? 0 : (now-this.anchor)/1000));
  }
  toggle(now: number) {
    if (this.read(now) <= -8) { this.start(60,now); return; }
    this.value = this.read(now);
    this.anchor = now;
    this.paused = !this.paused;
  }
  seek(seconds: number, now: number) {
    this.value = Math.max(-8,Math.min(60,seconds));
    this.anchor = now;
  }
  stop() {
    this.active = false;
    this.paused = false;
  }
}
