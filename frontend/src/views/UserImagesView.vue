<script setup>
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { useSnackbar } from '@/composables/useSnackbar';
import ListTable from '@/components/ListTable.vue';
import ImageUploadDialog from '@/components/ImageUploadDialog.vue';
import AppDialog from '@/components/AppDialog.vue';

const route = useRoute();
const router = useRouter();
const { trigger } = useSnackbar();

const images = ref(null);
const columns = [
  { title: 'Preview', key: 'path', sortable: false },
  { title: 'Uploaded', key: 'createdAt' },
];

const uploadDialog = ref(false);
const deleteDialog = ref(false);
const imageToDelete = ref(null);
const deleting = ref(false);

const formatDate = (date) => new Date(date).toLocaleDateString('en-US', { dateStyle: 'medium' });

const loadImages = async () => {
  try {
    const { data } = await api.get(`/users/${route.params.username}/projectImages`);
    images.value = data.imgSet;
  } catch {
    router.replace({ name: 'NotFound' });
  }
};

const copyHtml = async (img) => {
  const alt = img.imgName.replaceAll('"', '&quot;');

  try {
    await navigator.clipboard.writeText(`<img src="/${encodeURI(img.path)}" alt="${alt}" width="90%">`);
    trigger('success', 'HTML copied');
  } catch {
    trigger('error', 'The HTML could not be copied.');
  }
};

const confirmDelete = (img) => {
  imageToDelete.value = img;
  deleteDialog.value = true;
};

const deleteImage = async () => {
  deleting.value = true;

  try {
    await api.delete(`/users/${route.params.username}/projectImages/${imageToDelete.value.id}`);
    trigger('success', 'Image deleted');
    deleteDialog.value = false;
    await loadImages();
  } catch {
    trigger('error', 'The image could not be deleted.');
  } finally {
    deleting.value = false;
  }
};

watch(() => route.params.username, loadImages, { immediate: true });
</script>

<template>
  <v-container v-if="images">
    <!-- Own images -->
    <div class="d-flex align-center flex-wrap ga-4 mb-6">
      <h1 class="text-h4">Own images</h1>
      <v-spacer />
      <v-btn color="success" prepend-icon="mdi-upload" @click="uploadDialog = true">Upload images</v-btn>
    </div>

    <v-empty-state v-if="!images.length" icon="mdi-image-outline" title="No images uploaded yet" />

    <ListTable v-else :items="images" name-title="Name" name-key="imgName" :columns="columns">
      <template #item.createdAt="{ value }">{{ formatDate(value) }}</template>

      <template #item.path="{ item }">
        <v-img
          :src="`/${item.path}`"
          :alt="`Preview of ${item.imgName}`"
          width="64"
          height="40"
          class="my-2 bg-grey-lighten-4"
          rounded
          cover
        />
      </template>

      <template #actions="{ item }">
        <v-btn
          icon="mdi-content-copy"
          variant="text"
          size="small"
          :aria-label="`Copy the HTML of ${item.imgName}`"
          v-tooltip="'Copy HTML'"
          @click="copyHtml(item)"
        />
        <v-btn
          icon="mdi-delete-outline"
          color="error"
          variant="text"
          size="small"
          :aria-label="`Delete ${item.imgName}`"
          v-tooltip="'Delete'"
          @click="confirmDelete(item)"
        />
      </template>
    </ListTable>

    <ImageUploadDialog v-model="uploadDialog" :username="route.params.username" @uploaded="loadImages" />

    <!-- Delete confirmation -->
    <AppDialog v-model="deleteDialog" title="Delete image?" icon="mdi-delete-outline" color="error">
      <v-card-text>
        {{ imageToDelete?.imgName }} will be deleted. Project descriptions that use it will show a broken image.
      </v-card-text>

      <v-card-actions>
        <v-btn variant="text" @click="deleteDialog = false">Cancel</v-btn>
        <v-spacer />
        <v-btn variant="flat" color="error" :loading="deleting" @click="deleteImage">Delete</v-btn>
      </v-card-actions>
    </AppDialog>
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
