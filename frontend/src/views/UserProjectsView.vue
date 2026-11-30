<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { useAuthStore } from '@/stores/auth';
import { useListFilter } from '@/composables/useListFilter';
import ListFilterBar from '@/components/ListFilterBar.vue';
import ProjectCard from '@/components/ProjectCard.vue';
import NewProjectDialog from '@/components/NewProjectDialog.vue';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const user = ref(null);
const newProjectDialog = ref(false);
const { search, sortBy, filtered: filteredProjects } = useListFilter(() => user.value?.ownerSet, 'projectname');

const isSelf = computed(() => authStore.user?.username === route.params.username);

const formatDate = (date) => new Date(date).toLocaleDateString('en-US', { dateStyle: 'medium' });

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

    <ListFilterBar v-if="user.ownerSet.length" v-model:search="search" v-model:sort-by="sortBy" />

    <v-empty-state
      v-if="!user.ownerSet.length"
      icon="mdi-folder-outline"
      title="No projects found"
      :action-text="isSelf ? 'Create new project' : undefined"
      @click:action="newProjectDialog = true"
    />
    <v-empty-state v-else-if="!filteredProjects.length" icon="mdi-magnify" title="No projects match your search" />

    <!-- Project cards -->
    <v-row>
      <v-col v-for="prj in filteredProjects" :key="prj.id" cols="12" md="6">
        <ProjectCard :project="prj" :show-actions="isSelf" />
      </v-col>
    </v-row>

    <!-- Assigned projects -->
    <template v-if="user.userSet?.length">
      <h2 class="text-h5 mt-10 mb-1">Assigned projects</h2>
      <p class="text-body-2 text-medium-emphasis mb-4">You are assigned as a user to the following projects.</p>

      <v-row>
        <v-col v-for="prj in user.userSet" :key="prj.id" cols="12" md="6">
          <v-card class="h-100 d-flex flex-column">
            <v-card-item>
              <v-card-title>
                {{ prj.projectname }}
              </v-card-title>
              <v-card-subtitle>{{ prj.language }} · {{ formatDate(prj.createdAt) }}</v-card-subtitle>
            </v-card-item>

            <v-card-text class="flex-grow-1" style="white-space: pre-line">{{ prj.description }}</v-card-text>

            <v-card-actions>
              <v-btn color="primary" prepend-icon="mdi-code-braces" :to="`/projects/${prj.id}`">Open in IDE</v-btn>
            </v-card-actions>
          </v-card>
        </v-col>
      </v-row>
    </template>

    <NewProjectDialog v-if="isSelf" v-model="newProjectDialog" />
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
