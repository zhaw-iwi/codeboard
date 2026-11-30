import { ref } from 'vue';

const storageKey = 'editorSettings';
const defaults = { theme: 'eclipse', fontSize: 14, showInvisibles: false, showGutter: true };

const load = () => {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(storageKey)) };
  } catch {
    return { ...defaults };
  }
};

// Shared by the editor and the settings dialog
const settings = ref(load());

export const useEditorSettings = () => {
  const persist = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings.value));
    } catch {}
  };

  return { settings, persist };
};
