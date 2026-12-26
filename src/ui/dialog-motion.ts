/** Keep the native modal and its contents alive until the exit finishes. */
export function setupDismiss(dialog:HTMLDialogElement,button:HTMLElement,margin?:HTMLElement){
  function dismiss(){
    if(!dialog.open||dialog.classList.contains('leaving'))return;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){
      dialog.close();
      return;
    }
    const opacity=getComputedStyle(dialog).opacity;
    dialog.classList.add('leaving');
    const exit=dialog.animate([
      {opacity,transform:'translateY(0)'},
      {opacity:0,transform:'translateY(6px)'}
    ],{duration:260,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'});
    const cleanup=()=>{
      dialog.classList.remove('leaving');
      exit.cancel();
    };
    dialog.addEventListener('close',cleanup,{once:true});
    void exit.finished.then(()=>{
      if(dialog.open)dialog.close();
    },()=>{});
  }
  button.onclick=dismiss;
  dialog.addEventListener('cancel',event=>{
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('click',event=>{
    if(event.target===dialog||event.target===margin)dismiss();
  });
}
