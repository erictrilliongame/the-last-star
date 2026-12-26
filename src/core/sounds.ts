export type Track = 'piano' | 'stellate' | 'passage' | 'gravity' | 'infall' | 'buttonsound' | 'countdown' | 'drift';
export const music: {id: Track; gain:number}[] = [{id:'piano',gain:.59}];
export const effects: {id: Track; gain:number; rate:number}[] = [{id:'stellate',gain:.145,rate:1}];
