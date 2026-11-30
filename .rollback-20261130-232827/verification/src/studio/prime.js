import PrimeVue from 'primevue/config';
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

const studioPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#eefaf7', 100: '#cef1e7', 200: '#b0e9da', 300: '#8fdfcd',
      400: '#79d6c5', 500: '#50b7a6', 600: '#36897c', 700: '#2c7066',
      800: '#245850', 900: '#1d463f', 950: '#102a26',
    },
    colorScheme: {
      dark: {
        primary: { color: '{primary.300}', inverseColor: '#081e19', hoverColor: '{primary.200}', activeColor: '{primary.100}' },
        surface: {
          0: '#fff', 50: '#ecf3ef', 100: '#d9e7e1', 200: '#c0d2ca', 300: '#a9bdb5',
          400: '#899e96', 500: '#627971', 600: '#445a53', 700: '#304640', 800: '#213530', 900: '#152923', 950: '#0c1b17',
        },
      },
    },
  },
});

export function installPrime(app) {
  app.use(PrimeVue, {
    ripple: false,
    theme: { preset: studioPreset, options: { darkModeSelector: '[data-interface="studio"]' } },
  });
}
