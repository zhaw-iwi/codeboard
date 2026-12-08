import { createApp } from 'vue';
import { createPinia } from 'pinia';

import 'vuetify/styles';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import '@mdi/font/css/materialdesignicons.css';

const vuetify = createVuetify({
  components,
  directives,
  theme: {
    defaultTheme: 'light',
  },
  defaults: {
    VContainer: { maxWidth: 1200 },
    VDataTable: {
      density: 'compact',
      headerProps: { class: 'bg-surface-light font-weight-bold' },
      mobileBreakpoint: 'sm',
      class: 'border rounded-lg text-medium-emphasis',
    },
    VCard: { rounded: 'lg', border: true, flat: true },
    VBtn: { rounded: 'lg', variant: 'tonal' },
    VBtnToggle: { rounded: 'lg', VBtn: { rounded: undefined } },
    VTextField: { variant: 'outlined', density: 'compact' },
    VTextarea: { variant: 'outlined', density: 'compact' },
    VSelect: { variant: 'outlined', density: 'compact' },
    VAutocomplete: { variant: 'outlined', density: 'compact' },
    VCombobox: { variant: 'outlined', density: 'compact' },
    VFileInput: { variant: 'outlined', density: 'compact' },
    VDateInput: { variant: 'outlined', density: 'compact' },
    VNumberInput: { variant: 'outlined', density: 'compact' },
  },
});

import App from './App.vue';
import router from './router';

const app = createApp(App);

app.use(createPinia());
app.use(vuetify);
app.use(router);

app.mount('#app');
