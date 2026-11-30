<script setup>
import { ref, watch } from 'vue';
import api from '@/config/axios';
import { useSnackbar } from '@/composables/useSnackbar';
import AppDialog from '@/components/AppDialog.vue';

const props = defineProps({
  username: { type: String, required: true },
});
const emit = defineEmits(['uploaded']);
const open = defineModel({ type: Boolean });

const { trigger } = useSnackbar();

const files = ref([]);
const failed = ref([]);
const uploading = ref(false);

const reasons = {
  duplicate: 'already exists, please use a different filename',
  fileFormat: 'wrong file format (JPG, PNG, GIF or SVG only)',
  fileSize: 'larger than 5 MB',
};

// Empty dialog on open
watch(open, (isOpen) => {
  if (!isOpen) return;
  files.value = [];
  failed.value = [];
});

const upload = async () => {
  uploading.value = true;

  try {
    const formData = new FormData();
    files.value.forEach((file) => formData.append('file', file));
    const { data } = await api.post(`/users/${props.username}/projectImages`, formData);

    files.value = [];
    failed.value = data.imgResults.filter((res) => res.type !== 'success');
    if (failed.value.length < data.imgResults.length) emit('uploaded');

    if (!failed.value.length) {
      trigger('success', 'Images uploaded');
      open.value = false;
    }
  } catch {
    trigger('error', 'Error while uploading the images. Please try again.');
  } finally {
    uploading.value = false;
  }
};
</script>

<template>
  <AppDialog
    v-model="open"
    title="Upload images"
    subtitle="JPG, PNG, GIF or SVG up to 5 MB each, to use in your project descriptions."
    icon="mdi-image-plus-outline"
    max-width="600"
  >
    <v-card-text>
      <v-file-input
        v-model="files"
        label="Images"
        accept="image/png, image/jpeg, image/gif, image/svg+xml"
        multiple
        chips
      />

      <v-alert v-if="failed.length" type="warning" variant="tonal" title="Some images were not uploaded">
        <ul class="ml-4">
          <li v-for="(res, i) in failed" :key="i">{{ res.file }}: {{ reasons[res.type] ?? 'upload failed' }}</li>
        </ul>
      </v-alert>
    </v-card-text>

    <v-card-actions>
      <v-btn variant="text" @click="open = false">{{ failed.length ? 'Close' : 'Cancel' }}</v-btn>
      <v-spacer />
      <v-btn variant="flat" color="primary" :disabled="!files.length" :loading="uploading" @click="upload">
        Upload
      </v-btn>
    </v-card-actions>
  </AppDialog>
</template>
