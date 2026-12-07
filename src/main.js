import { createApp } from 'vue';
import App from './App.vue';
import '../public/app.css';
import './motion.css';
import './site.css';
import '../public/js/hscroll.js';
import './poster-hover.js';
import { initializeInterface } from './interface-mode.js';
import { registerPwa } from './pwa.js';

initializeInterface();
const app = createApp(App);
registerPwa();
app.mount('#app');
