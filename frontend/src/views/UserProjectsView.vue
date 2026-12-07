<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { useAuthStore } from '@/stores/auth';
import ProjectTable from '@/components/ProjectTable.vue';
import NewProjectDialog from '@/components/NewProjectDialog.vue';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const user = ref(null);
const newProjectDialog = ref(false);

const isSelf = computed(() => authStore.user?.username === route.params.username);

const loadProjects = async () => {
  try {
    const { data } = await api.get(`/users/${route.params.username}/projects`);
    user.value = data;
  } catch {
    router.replace({ name: 'NotFound' });
  }
};

watch(() => route.params.username, loadProjects, { immediate: true });
</script>

<template>
  <v-container v-if="user">
    <!-- Own projects -->
    <div class="d-flex align-center flex-wrap ga-4 mb-6">
      <h1 class="text-h4">{{ isSelf ? 'Own projects' : `Projects of ${user.username}` }}</h1>
      <v-spacer />
      <v-btn v-if="isSelf" color="success" prepend-icon="mdi-plus" @click="newProjectDialog = true">
        Create new project
      </v-btn>
    </div>

    <v-empty-state
      v-if="!user.ownerSet.length"
      icon="mdi-folder-outline"
      title="No projects found"
      :action-text="isSelf ? 'Create new project' : undefined"
      @click:action="newProjectDialog = true"
    />

    <ProjectTable v-if="user.ownerSet.length" :projects="user.ownerSet" :show-actions="isSelf" />

    <!-- Assigned projects -->
    <template v-if="user.userSet?.length">
      <h2 class="text-h5 mt-10 mb-1">Assigned projects</h2>
      <p class="text-body-2 text-medium-emphasis mb-4">You are assigned as a user to the following projects.</p>

      <ProjectTable :projects="user.userSet" :searchable="false" />
    </template>

    <NewProjectDialog v-if="isSelf" v-model="newProjectDialog" />
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
