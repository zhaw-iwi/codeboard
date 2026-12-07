<script setup>
import { computed } from 'vue';
import { useSnackbar } from '@/composables/useSnackbar';

const props = defineProps({
  project: { type: Object, required: true },
  showActions: { type: Boolean, default: false },
  courseId: { type: [String, Number], default: null },
});

const { trigger } = useSnackbar();

// settings and stats exist per project only, the version lists also per course
const actions = [
  { icon: 'mdi-cog-outline', title: 'Settings', path: 'settings' },
  { icon: 'mdi-content-duplicate', title: 'User versions', path: 'userprojects', inCourse: true },
  { icon: 'mdi-school-outline', title: 'Submissions', path: 'submissions', inCourse: true },
  { icon: 'mdi-comment-question-outline', title: 'Help requests', path: 'helprequests', inCourse: true },
  { icon: 'mdi-chart-bar', title: 'Statistics', path: 'stats' },
];

const projectPath = computed(() => `/projects/${props.project.id}`);
const courseProjectPath = computed(() =>
  props.courseId ? `/courses/${props.courseId}${projectPath.value}` : projectPath.value,
);

const actionPath = (action) => `${action.inCourse ? courseProjectPath.value : projectPath.value}/${action.path}`;

const formatDate = (date) => new Date(date).toLocaleDateString('en-US', { dateStyle: 'medium' });

const shareProject = async () => {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}${courseProjectPath.value}`);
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
          @click="shareProject"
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
      <v-btn color="primary" prepend-icon="mdi-code-braces" :to="courseProjectPath">Open in IDE</v-btn>
      <v-spacer />
      <template v-if="showActions">
        <v-btn
          v-for="action in actions"
          :key="action.path"
          :icon="action.icon"
          :to="actionPath(action)"
          :aria-label="action.title"
          v-tooltip="action.title"
          size="small"
          variant="text"
        />
      </template>
    </v-card-actions>
  </v-card>
</template>
