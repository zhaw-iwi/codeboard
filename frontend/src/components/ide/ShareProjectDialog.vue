<script setup>
import { ref, computed } from 'vue';
import { useRoute } from 'vue-router';
import { useIdeStore } from '@/stores/ide';
import { useSnackbar } from '@/composables/useSnackbar';
import AppDialog from '@/components/AppDialog.vue';

const open = defineModel({ type: Boolean });

const route = useRoute();
const ide = useIdeStore();
const { trigger } = useSnackbar();

const withOpenFiles = ref(false);

const url = computed(() => {
  const base = `${window.location.origin}${route.path}`;
  if (!withOpenFiles.value || !ide.openFileIds.length) return base;

  const view = ide.openFileIds.map((uniqueId) => `${uniqueId}.${uniqueId === ide.activeFileId ? 1 : 0}`);
  return `${base}?view=${view.join('-')}`;
});

const copy = async () => {
  try {
    await navigator.clipboard.writeText(url.value);
    trigger('success', 'Link copied');
  } catch {
    trigger('error', 'The link could not be copied.');
  }
};
</script>

<template>
  <AppDialog
    v-model="open"
    title="Share project"
    subtitle="Send this link to share the project with others."
    icon="mdi-share-variant-outline"
    max-width="600"
  >
    <v-card-text>
      <v-text-field :model-value="url" label="Link" prepend-inner-icon="mdi-link-variant" readonly hide-details />
      <v-switch
        v-model="withOpenFiles"
        label="Reopen the files that are open in the editor"
        color="primary"
        class="mt-2"
        hide-details
      />
    </v-card-text>

    <v-card-actions>
      <v-btn variant="text" @click="open = false">Close</v-btn>
      <v-spacer />
      <v-btn color="primary" variant="flat" prepend-icon="mdi-content-copy" @click="copy">Copy link</v-btn>
    </v-card-actions>
  </AppDialog>
</template>
