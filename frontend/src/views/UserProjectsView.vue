<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { useAuthStore } from '@/stores/auth';
import { useSnackbar } from '@/composables/useSnackbar';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const { trigger } = useSnackbar();

const user = ref(null);
const search = ref('');
const sortBy = ref(null);

const projectActions = [
  { icon: 'mdi-cog-outline', title: 'Settings', path: 'settings' },
  { icon: 'mdi-content-duplicate', title: 'User versions', path: 'userprojects' },
  { icon: 'mdi-school-outline', title: 'Submissions', path: 'submissions' },
  { icon: 'mdi-comment-question-outline', title: 'Help requests', path: 'helprequests' },
  { icon: 'mdi-chart-bar', title: 'Statistics', path: 'stats' },
];

const isSelf = computed(() => authStore.user?.username === route.params.username);

const filteredProjects = computed(() => {
  const txt = (search.value ?? '').toLowerCase();
  const projects = user.value.ownerSet.filter(
    (prj) => prj.projectname.toLowerCase().includes(txt) || String(prj.id).includes(txt),
  );

  if (sortBy.value === 'name') return projects.sort((a, b) => a.projectname.localeCompare(b.projectname));
  if (sortBy.value === 'createdAt') return projects.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return projects;
});

const formatDate = (date) => new Date(date).toLocaleDateString('en-US', { dateStyle: 'medium' });

const loadProjects = async () => {
  try {
    const { data } = await api.get(`/users/${route.params.username}/projects`);
    user.value = data;
  } catch {
    router.replace({ name: 'NotFound' });
  }
};

const shareProject = async (id) => {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}/projects/${id}`);
    trigger('success', 'Link copied');
  } catch {
    trigger('error', 'The link could not be copied.');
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
      <v-btn v-if="isSelf" color="success" to="/projects/new" prepend-icon="mdi-plus">Create new project</v-btn>
    </div>

    <!-- Sort and search -->
    <div v-if="user.ownerSet.length" class="d-flex align-center flex-wrap ga-4 mb-4">
      <span class="text-body-2 text-medium-emphasis">Sort by</span>
      <v-chip-group v-model="sortBy" selected-class="text-primary">
        <v-chip value="name" variant="outlined" filter>Name</v-chip>
        <v-chip value="createdAt" variant="outlined" filter>Newest</v-chip>
      </v-chip-group>
      <v-spacer />
      <v-text-field
        v-model="search"
        placeholder="Search by name or ID"
        prepend-inner-icon="mdi-magnify"
        max-width="300"
        hide-details
        clearable
      />
    </div>

    <v-empty-state v-if="!user.ownerSet.length" icon="mdi-folder-outline" title="No projects found" />
    <v-empty-state v-else-if="!filteredProjects.length" icon="mdi-magnify" title="No projects match your search" />

    <!-- Project cards -->
    <v-row>
      <v-col v-for="prj in filteredProjects" :key="prj.id" cols="12" md="6">
        <v-card class="h-100 d-flex flex-column">
          <v-card-item>
            <v-card-title>
              {{ prj.projectname }}
              <v-icon
                v-if="prj.isPrivate"
                icon="mdi-lock-outline"
                size="x-small"
                class="ml-2"
                v-tooltip="'Private project'"
              />
            </v-card-title>
            <v-card-subtitle>#{{ prj.id }} - {{ prj.language }} - {{ formatDate(prj.createdAt) }}</v-card-subtitle>

            <template #append>
              <v-btn
                icon="mdi-share-variant"
                variant="text"
                size="small"
                aria-label="Copy link"
                v-tooltip="'Copy link'"
                @click="shareProject(prj.id)"
              />
            </template>
          </v-card-item>

          <v-card-text class="flex-grow-1">
            <p v-if="prj.description" class="mb-2" style="white-space: pre-line">{{ prj.description }}</p>
            <div class="text-caption text-medium-emphasis">
              Owners:
              <router-link
                v-for="owner in prj.ownerSet"
                :key="owner.username"
                :to="`/users/${owner.username}`"
                class="mr-1"
              >
                {{ owner.username }}
              </router-link>
            </div>
          </v-card-text>

          <v-card-actions>
            <v-btn color="primary" prepend-icon="mdi-code-braces" :to="`/projects/${prj.id}`"> Open in IDE </v-btn>
            <v-spacer />
            <template v-if="isSelf">
              <v-btn
                v-for="action in projectActions"
                :key="action.path"
                :icon="action.icon"
                :to="`/projects/${prj.id}/${action.path}`"
                :aria-label="action.title"
                v-tooltip="action.title"
                size="small"
                variant="text"
              />
            </template>
          </v-card-actions>
        </v-card>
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
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
