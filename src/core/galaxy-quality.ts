/** Keep the drawing buffer independent of the animated particle budget. Limit
 * total pixels as well as the longest axis for high-DPI displays and tablets. */
export function galaxyPixelRatio(width:number, height:number, dpr:number, software=false){
  const compact=Math.min(width,height)<700;
  const budget=software?1_050_000:compact?1_900_000:3_800_000;
  return Math.min(dpr||1,software?1.25:compact?2:1.75,
    (software?1440:3072)/Math.max(width,height),Math.sqrt(budget/(width*height)));
}

/** Both the GPU disk and CPU fallback sample frame delivery, not wall time.
 * A steady 30 Hz browser produces 33 ms intervals even on an empty page.
 * Count genuine stalls and mixed fast/slow frames. Ignore one-off compiles.
 * Recovery is slower than backoff and changes are blended over several frames. */
export class GalaxyQuality {
  private elapsed=0;
  private frames=0;
  private fast=0;
  private stalls=0;
  private pressure=0;
  private target=1;
  density=1;

  sample(ms:number){
    if(ms<=0||ms>200)return this.density;
    this.elapsed+=ms;
    this.frames++;
    if(ms<22)this.fast++;
    if(ms>37)this.stalls++;
    if(this.elapsed>=1100){
      const fast=this.fast/this.frames;
      const stalls=this.stalls/this.frames;
      const overloaded=stalls>.16||(fast>.1&&fast<.72);
      const smooth=fast>.94||(fast<.04&&stalls<.04);
      if(overloaded)this.pressure=Math.max(0,this.pressure)+1;
      else if(smooth)this.pressure=Math.min(0,this.pressure)-1;
      else this.pressure=0;
      if(this.pressure>=2){
        this.target=Math.max(.6,this.target-.2);
        this.pressure=0;
      }else if(this.pressure<=-5){
        this.target=Math.min(1,this.target+.2);
        this.pressure=0;
      }
      this.elapsed=this.frames=this.fast=this.stalls=0;
    }
    const step=ms/3000;
    this.density+=Math.max(-step,Math.min(step,this.target-this.density));
    return this.density;
  }
}
