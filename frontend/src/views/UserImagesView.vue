<script setup>
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { useSnackbar } from '@/composables/useSnackbar';
import { useListFilter } from '@/composables/useListFilter';
import ListFilterBar from '@/components/ListFilterBar.vue';
import ImageUploadDialog from '@/components/ImageUploadDialog.vue';
import AppDialog from '@/components/AppDialog.vue';

const route = useRoute();
const router = useRouter();
const { trigger } = useSnackbar();

const images = ref(null);
const { search, sortBy, filtered: filteredImages } = useListFilter(images, 'imgName');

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

    <ListFilterBar v-if="images.length" v-model:search="search" v-model:sort-by="sortBy" />

    <v-empty-state v-if="!images.length" icon="mdi-image-outline" title="No images uploaded yet" />
    <v-empty-state v-else-if="!filteredImages.length" icon="mdi-magnify" title="No images match your search" />

    <!-- Image cards -->
    <v-row>
      <v-col v-for="img in filteredImages" :key="img.id" cols="12" sm="6" md="4" lg="3">
        <v-card class="h-100 d-flex flex-column">
          <v-img :src="`/${img.path}`" :alt="img.imgName" :aspect-ratio="16 / 9" class="bg-grey-lighten-4" cover />

          <v-card-item class="flex-grow-1">
            <v-card-title class="text-body-1">{{ img.imgName }}</v-card-title>
            <v-card-subtitle>#{{ img.id }} - {{ formatDate(img.createdAt) }}</v-card-subtitle>
          </v-card-item>

          <v-card-actions>
            <v-btn prepend-icon="mdi-content-copy" @click="copyHtml(img)">Copy HTML</v-btn>
            <v-spacer />
            <v-btn
              icon="mdi-delete-outline"
              color="error"
              variant="text"
              size="small"
              aria-label="Delete"
              v-tooltip="'Delete'"
              @click="confirmDelete(img)"
            />
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>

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
