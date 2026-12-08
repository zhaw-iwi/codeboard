<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { useAuthStore } from '@/stores/auth';
import { useSnackbar } from '@/composables/useSnackbar';
import BackButton from '@/components/BackButton.vue';
import TableToolbar from '@/components/TableToolbar.vue';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const { trigger } = useSnackbar();

const versions = ref(null);
const project = ref(null);
const course = ref(null);
const search = ref('');

const titles = { userprojects: 'User versions', submissions: 'Submissions', helprequests: 'Help requests' };

const type = computed(() => route.params.versionType);

// Like the settings pages, e.g. "Submissions of Loops (#12) in Java 1 (#3)"
const title = computed(() => {
  const parts = [titles[type.value]];
  if (project.value) parts.push(`of ${project.value.projectname} (#${project.value.id})`);
  if (course.value) parts.push(`in ${course.value.coursename} (#${course.value.id})`);
  return parts.join(' ');
});

const backFallback = computed(() => {
  const { projectId, courseId } = route.params;
  const username = authStore.user.username;
  if (courseId && projectId) return { name: 'UserCourseProjects', params: { username, courseId } };
  return { name: courseId ? 'UserCourses' : 'UserProjects', params: { username } };
});

const headers = computed(() => {
  const list = [
    { title: 'User', key: 'user.username' },
    { title: 'Last updated', key: 'updatedAt' },
  ];
  // Versions of all projects of a course
  const hasManyProjects = !route.params.projectId;
  if (hasManyProjects) list.push({ title: 'Project', key: 'project.projectname' });
  const hasManyCourses = !route.params.courseId;
  if (hasManyCourses) list.push({ title: 'Course', key: 'courseId' });
  if (type.value === 'helprequests') {
    list.push({ title: 'Status', key: 'status' }, { title: 'Best submission', key: 'bestSubmission', sortable: false });
  }
  if (type.value === 'submissions') {
    list.push(
      { title: 'Result', key: 'testResult', align: 'end' },
      { title: 'Tests passed', key: 'numTestsPassed', align: 'end' },
      { title: 'Tests failed', key: 'numTestsFailed', align: 'end' },
    );
  }
  list.push({ title: 'Actions', key: 'actions', sortable: false, width: '1%' });
  return list;
});

const formatDateTime = (date) => new Date(date).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
const orDash = (value) => (value === -1 || value == null ? '-' : value);

const loadVersions = async () => {
  const { projectId, courseId, versionType } = route.params;
  const listUrl = `${courseId ? `/courses/${courseId}` : ''}${projectId ? `/projects/${projectId}` : ''}/${versionType}`;

  try {
    const [list, projectSettings, courseSettings] = await Promise.all([
      api.get(listUrl),
      projectId && !courseId ? api.get(`/projects/${projectId}/settings`) : null,
      courseId ? api.get(`/courses/${courseId}/settings`) : null,
    ]);

    versions.value = list.data;
    course.value = courseSettings?.data ?? null;
    project.value =
      projectSettings?.data ?? course.value?.projectSet.find((prj) => prj.id === Number(projectId)) ?? null;
  } catch {
    router.replace({ name: 'NotFound' });
  }
};

const markAnswered = async (helpRequest) => {
  try {
    await api.put(`/projects/${helpRequest.projectId}/helpRequests`, {
      helpRequestId: helpRequest.id,
      status: 'answered',
      courseId: helpRequest.courseId,
    });
    helpRequest.status = 'answered';
    trigger('success', 'Help request marked as answered');
  } catch {
    trigger('error', 'The help request could not be updated.');
  }
};

watch(() => route.fullPath, loadVersions, { immediate: true });
</script>

<template>
  <v-container v-if="versions">
    <v-data-table
      :headers="headers"
      :items="versions"
      :search="search"
      :filter-keys="['user.username', 'project.projectname']"
      :sort-by="[{ key: 'updatedAt', order: 'desc' }]"
      :items-per-page="25"
      no-data-text="No data found."
    >
      <template #top>
        <TableToolbar v-model:search="search" :title="title" search-placeholder="Filter by username or project">
          <template #prepend><BackButton :fallback="backFallback" /></template>
        </TableToolbar>
      </template>

      <template #item.updatedAt="{ value }">{{ formatDateTime(value) }}</template>
      <template #item.courseId="{ value }">
        <v-chip v-if="value > 0" size="small" label>#{{ value }}</v-chip>
        <template v-else>-</template>
      </template>

      <!-- Help requests -->
      <template #item.status="{ value }">
        <v-chip :color="value === 'answered' ? 'success' : 'warning'" size="small" label>{{ value }}</v-chip>
      </template>
      <template #item.bestSubmission="{ item }">
        <template v-if="item.bestSubmission">
          {{ orDash(item.bestSubmission.testResult) }} · {{ formatDateTime(item.bestSubmission.updatedAt) }}
        </template>
        <template v-else>-</template>
      </template>

      <!-- Submissions -->
      <template #item.testResult="{ value }">
        <v-chip :color="value >= 0.99 ? 'success' : undefined" size="small" label>{{ orDash(value) }}</v-chip>
      </template>
      <template #item.numTestsPassed="{ value }">{{ orDash(value) }}</template>
      <template #item.numTestsFailed="{ value }">{{ orDash(value) }}</template>

      <template #item.actions="{ item }">
        <div class="d-flex justify-end ga-1">
          <v-btn
            v-if="type === 'helprequests' && item.status !== 'answered'"
            icon="mdi-check"
            size="small"
            variant="text"
            aria-label="Mark as answered"
            v-tooltip="'Mark as answered'"
            @click="markAnswered(item)"
          />
          <v-btn
            v-if="item.bestSubmission"
            icon="mdi-trophy-outline"
            size="small"
            variant="text"
            :aria-label="`Open the best submission of ${item.user?.username}`"
            v-tooltip="'Open best submission'"
            :to="`/projects/${item.projectId}/submissions/${item.bestSubmission.id}`"
          />
          <v-btn
            icon="mdi-code-braces"
            size="small"
            variant="text"
            :aria-label="`Open the version of ${item.user?.username} in the IDE`"
            v-tooltip="'Open in IDE'"
            :to="`/projects/${item.projectId}/${type}/${item.id}`"
          />
        </div>
      </template>
    </v-data-table>
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
