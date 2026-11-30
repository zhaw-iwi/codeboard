<script setup>
import { watch } from 'vue';
import { useEditorSettings } from '@/composables/useEditorSettings';
import { themes } from '@/config/codemirror';
import AppDialog from '@/components/AppDialog.vue';

const open = defineModel({ type: Boolean });

const { settings, persist } = useEditorSettings();

const themeItems = Object.keys(themes).map((value) => ({
  value,
  title: value,
}));
const fontSizes = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24];

// The editor previews the changes, cancel restores them
let previous = null;
watch(open, (isOpen) => {
  if (isOpen) previous = { ...settings.value };
});

const cancel = () => {
  settings.value = previous;
  open.value = false;
};

const apply = () => {
  persist();
  open.value = false;
};
</script>

<template>
  <AppDialog
    v-model="open"
    title="Editor settings"
    subtitle="The editor shows your changes right away."
    icon="mdi-cog-outline"
  >
    <v-card-text>
      <v-row density="compact">
        <v-col cols="8">
          <v-select
            v-model="settings.theme"
            :items="themeItems"
            label="Theme"
            prepend-inner-icon="mdi-palette-outline"
          />
        </v-col>
        <v-col cols="4">
          <v-select v-model="settings.fontSize" :items="fontSizes" label="Font size" suffix="px" />
        </v-col>
      </v-row>
      <v-switch v-model="settings.showInvisibles" label="Show invisible characters" color="primary" hide-details />
      <v-switch v-model="settings.showGutter" label="Show gutter" color="primary" hide-details />
    </v-card-text>

    <v-card-actions>
      <v-btn variant="text" @click="cancel">Cancel</v-btn>
      <v-spacer />
      <v-btn color="primary" variant="flat" @click="apply">Apply settings</v-btn>
    </v-card-actions>
  </AppDialog>
</template>
