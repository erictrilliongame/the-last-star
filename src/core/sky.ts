export type Star = { id:number; partner:number|null; invite:string|null };
export const isKey=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{48}$/.test(v);
export const isId=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0;
// Last Star catalogue labels never replace the numeric identity in storage.
export const numberOf=(n:number)=>'LS-'+String(n).padStart(3,'0');
export const isInviteHash=(hash:string)=>hash.startsWith('#join=')||hash.startsWith('#LS-');
export function readInvite(hash:string){
  const short=/^#LS-\d{3,}\.([A-Za-z0-9_-]{32})$/.exec(hash);
  if(short){
    const bytes=atob(short[1].replace(/-/g,'+').replace(/_/g,'/'));
    return Array.from(bytes,c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');
  }
  if(!hash.startsWith('#join='))return null;
  const token=hash.slice(6).replace(/^LS-\d{3,}\./,'');
  return isKey(token)?token:null;
}
export function invitationURL(origin:string,invite:string,id:number){
  if(!isKey(invite))throw new Error('Invalid invitation');
  const bytes=String.fromCharCode(...invite.match(/../g)!.map(pair=>parseInt(pair,16)));
  const code=btoa(bytes).replace(/\+/g,'-').replace(/\//g,'_');
  return new URL('/#'+numberOf(id)+'.'+code,origin).href;
}
export function newKey(){
  const bytes=crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
}
export type SavedStar = {id:number};
export function validStar(star:Star){
  return !!star&&isId(star.id)&&(
    (star.partner===null&&isKey(star.invite))||
    (isId(star.partner)&&star.partner!==star.id&&star.invite===null)
  );
}
