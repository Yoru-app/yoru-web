import { createApp } from 'vue';
import App from './App.vue';
import '../public/app.css';
import './motion.css';
import './site.css';
import '../public/js/hscroll.js';
import './poster-hover.js';
import { initializeInterface } from './interface-mode.js';

const app = createApp(App);
initializeInterface(app).catch(console.error).finally(() => app.mount('#app'));
