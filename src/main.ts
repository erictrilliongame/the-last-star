import './type.css';
import '@fontsource/karla/latin-400.css';
import '@fontsource/karla/latin-500.css';
import './styles.css';
import { LastStarApp } from './ui/ritual-app.js';

const root = document.querySelector<HTMLElement>('#app')!;
const app = new LastStarApp(root);
window.addEventListener('pagehide', e => { if (!e.persisted) app.dispose(); });
