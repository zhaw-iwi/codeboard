<script setup>
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useIdeStore } from '@/stores/ide';

const route = useRoute();
const router = useRouter();
const ide = useIdeStore();

const loading = ref(true);

const loadProject = async () => {
  loading.value = true;

  try {
    await ide.load(route);
  } catch (error) {
    router.replace({ name: error.response?.status === 401 ? 'Unauthorized' : 'NotFound' });
  } finally {
    loading.value = false;
  }
};

// Query changes (e.g. view) don't reload the project
watch(() => route.path, loadProject, { immediate: true });
</script>

<template>
  <v-main>
    <v-progress-linear v-if="loading" indeterminate color="primary" />

    <v-container v-else-if="ide.project" fluid>
      <div class="d-flex align-center flex-wrap ga-2 mb-4">
        <h1 class="text-h5">{{ ide.project.name }}</h1>
        <v-chip size="small" label>{{ ide.project.userRole }}</v-chip>
        <v-chip v-if="ide.project.username" prepend-icon="mdi-account-outline" size="small" label>
          {{ ide.project.username }}
        </v-chip>
        <v-chip v-if="ide.course" prepend-icon="mdi-school-outline" size="small" label>
          {{ ide.course.coursename }}
        </v-chip>
      </div>

      <!-- shortcut: plain file list, replaced by the tree and editor in milestone 2 -->
      <v-list density="compact">
        <v-list-item
          v-for="file in ide.files"
          :key="file.uniqueId"
          :title="`${file.path}/${file.filename}`"
          :prepend-icon="file.isFolder ? 'mdi-folder-outline' : 'mdi-file-outline'"
          :subtitle="[file.isHidden && 'hidden', file.isStatic && 'static'].filter(Boolean).join(', ')"
        />
      </v-list>
    </v-container>
  </v-main>
</template>
