<script setup>
import { useSnackbar } from '@/composables/useSnackbar';
import ListTable from '@/components/ListTable.vue';

const props = defineProps({
  projects: { type: Array, required: true },
  showActions: { type: Boolean, default: false },
  courseId: { type: [String, Number], default: null },
});

const { trigger } = useSnackbar();

const columns = [
  { title: 'Description', key: 'description', sortable: false },
  { title: 'Language', key: 'language' },
  { title: 'Created', key: 'createdAt' },
];

// test variants keep the color of their language; dark shades keep the text at 4.5:1
const languageChips = {
  Java: { label: 'Java', color: '#9A3412', icon: 'mdi-language-java' },
  'Java-JUnit': { label: 'Java · JUnit', color: '#9A3412', icon: 'mdi-language-java' },
  Python: { label: 'Python', color: '#1E40AF', icon: 'mdi-language-python' },
  'Python-UnitTest': { label: 'Python · unittest', color: '#1E40AF', icon: 'mdi-language-python' },
};
const languageChip = (language) => languageChips[language] ?? { label: language };

// stats exist per project only, the version lists also per course
const results = [
  { title: 'User versions', path: 'userprojects', inCourse: true },
  { title: 'Submissions', path: 'submissions', inCourse: true },
  { title: 'Help requests', path: 'helprequests', inCourse: true },
  { title: 'Statistics', path: 'stats' },
];

const projectPath = (project) => `/projects/${project.id}`;
const idePath = (project) =>
  props.courseId ? `/courses/${props.courseId}${projectPath(project)}` : projectPath(project);
const resultPath = (project, result) => `${result.inCourse ? idePath(project) : projectPath(project)}/${result.path}`;

const formatDate = (date) => new Date(date).toLocaleDateString('en-US', { dateStyle: 'medium' });

const copyLink = async (project) => {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}${idePath(project)}`);
    trigger('success', 'Link copied');
  } catch {
    trigger('error', 'The link could not be copied.');
  }
};
</script>

<template>
  <ListTable :items="projects" name-title="Project" name-key="projectname" :columns="columns">
    <template v-if="$slots.prepend" #prepend><slot name="prepend" /></template>

    <template #badges="{ item }">
      <v-icon
        v-if="item.isPrivate"
        icon="mdi-lock-outline"
        size="x-small"
        aria-label="Private project"
        v-tooltip="'Private project'"
      />
    </template>

    <template #item.language="{ value }">
      <v-chip :color="languageChip(value).color" :prepend-icon="languageChip(value).icon" size="small">
        {{ languageChip(value).label }}
      </v-chip>
    </template>

    <template #item.createdAt="{ value }">{{ formatDate(value) }}</template>

    <template #actions="{ item }">
      <v-btn
        icon="mdi-code-braces"
        variant="text"
        size="small"
        :to="idePath(item)"
        :aria-label="`Open ${item.projectname} in the IDE`"
        v-tooltip="'Open in IDE'"
      />

      <template v-if="showActions">
        <v-btn
          icon="mdi-cog-outline"
          variant="text"
          size="small"
          :to="`${projectPath(item)}/settings`"
          :aria-label="`Settings of ${item.projectname}`"
          v-tooltip="'Settings'"
        />
        <v-menu>
          <template #activator="{ props: menu }">
            <v-btn
              v-bind="menu"
              icon="mdi-dots-vertical"
              variant="text"
              size="small"
              :aria-label="`Actions for ${item.projectname}`"
            />
          </template>
          <v-list density="compact" min-width="200">
            <v-list-subheader>Results</v-list-subheader>
            <v-list-item
              v-for="result in results"
              :key="result.path"
              :title="result.title"
              :to="resultPath(item, result)"
            />
            <v-divider class="my-1" />
            <v-list-item title="Copy link" @click="copyLink(item)" />
          </v-list>
        </v-menu>
      </template>
      <v-btn
        v-else
        icon="mdi-link-variant"
        variant="text"
        size="small"
        aria-label="Copy link"
        v-tooltip="'Copy link'"
        @click="copyLink(item)"
      />
    </template>
  </ListTable>
</template>
