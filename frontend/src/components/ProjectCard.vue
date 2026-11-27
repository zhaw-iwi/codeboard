<script setup>
import { useSnackbar } from '@/composables/useSnackbar';

defineProps({
  project: { type: Object, required: true },
  showActions: { type: Boolean, default: false },
});

const { trigger } = useSnackbar();

const actions = [
  { icon: 'mdi-cog-outline', title: 'Settings', path: 'settings' },
  { icon: 'mdi-content-duplicate', title: 'User versions', path: 'userprojects' },
  { icon: 'mdi-school-outline', title: 'Submissions', path: 'submissions' },
  { icon: 'mdi-comment-question-outline', title: 'Help requests', path: 'helprequests' },
  { icon: 'mdi-chart-bar', title: 'Statistics', path: 'stats' },
];

const formatDate = (date) => new Date(date).toLocaleDateString('en-US', { dateStyle: 'medium' });

const shareProject = async (id) => {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}/projects/${id}`);
    trigger('success', 'Link copied');
  } catch {
    trigger('error', 'The link could not be copied.');
  }
};
</script>

<template>
  <v-card class="h-100 d-flex flex-column">
    <v-card-item>
      <v-card-title>
        {{ project.projectname }}
        <v-icon
          v-if="project.isPrivate"
          icon="mdi-lock-outline"
          size="x-small"
          class="ml-2"
          v-tooltip="'Private project'"
        />
      </v-card-title>
      <v-card-subtitle>
        #{{ project.id }} - {{ project.language }} - {{ formatDate(project.createdAt) }}
      </v-card-subtitle>

      <template #append>
        <v-btn
          icon="mdi-share-variant"
          variant="text"
          size="small"
          aria-label="Copy link"
          v-tooltip="'Copy link'"
          @click="shareProject(project.id)"
        />
      </template>
    </v-card-item>

    <v-card-text class="flex-grow-1">
      <p v-if="project.description" class="mb-2" style="white-space: pre-line">{{ project.description }}</p>
      <div v-if="project.ownerSet" class="text-caption text-medium-emphasis">
        Owners:
        <router-link
          v-for="owner in project.ownerSet"
          :key="owner.username"
          :to="`/users/${owner.username}`"
          class="mr-1"
        >
          {{ owner.username }}
        </router-link>
      </div>
    </v-card-text>

    <v-card-actions>
      <v-btn color="primary" prepend-icon="mdi-code-braces" :to="`/projects/${project.id}`">Open in IDE</v-btn>
      <v-spacer />
      <template v-if="showActions">
        <v-btn
          v-for="action in actions"
          :key="action.path"
          :icon="action.icon"
          :to="`/projects/${project.id}/${action.path}`"
          :aria-label="action.title"
          v-tooltip="action.title"
          size="small"
          variant="text"
        />
      </template>
    </v-card-actions>
  </v-card>
</template>
