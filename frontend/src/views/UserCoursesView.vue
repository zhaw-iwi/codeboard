<script setup>
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { useSnackbar } from '@/composables/useSnackbar';
import ListTable from '@/components/ListTable.vue';
import NewCourseDialog from '@/components/NewCourseDialog.vue';

const route = useRoute();
const router = useRouter();
const { trigger } = useSnackbar();

const user = ref(null);
const duplicate = ref(null);
const newCourseDialog = ref(false);

const columns = [
  { title: 'Description', key: 'description', sortable: false },
  { title: 'Moodle ID', key: 'contextId' },
  { title: 'Created', key: 'createdAt' },
];

const results = [
  { title: 'User versions', path: 'userprojects' },
  { title: 'Submissions', path: 'submissions' },
  { title: 'Help requests', path: 'helprequests' },
];

const projectsLink = (course) => ({
  name: 'UserCourseProjects',
  params: { username: user.value.username, courseId: course.id },
});

const formatDate = (date) => new Date(date).toLocaleDateString('en-US', { dateStyle: 'medium' });

const loadCourses = async () => {
  try {
    const { data } = await api.get(`/users/${route.params.username}/courses/owner`);
    user.value = data;
  } catch {
    router.replace({ name: 'NotFound' });
  }
};

const duplicateCourse = async (course) => {
  duplicate.value = course.id;
  try {
    const { data } = await api.post(`/courses/${course.id}/duplicate`);
    const skipped = data.skippedProjects ? ` ${data.skippedProjects} project(s) of other owners were not added.` : '';
    trigger('success', `Course duplicated. Enter the context ID of the new Moodle course.${skipped}`);
    router.push({ name: 'CourseSettings', params: { courseId: data.id } });
  } catch {
    trigger('error', 'The course could not be duplicated.');
  } finally {
    duplicate.value = null;
  }
};

watch(() => route.params.username, loadCourses, { immediate: true });
</script>

<template>
  <v-container v-if="user">
    <!-- Own courses -->
    <div class="d-flex align-center flex-wrap ga-4 mb-6">
      <h1 class="text-h4">Own courses</h1>
      <v-spacer />
      <v-btn color="success" prepend-icon="mdi-plus" @click="newCourseDialog = true">Create new course</v-btn>
    </div>

    <v-empty-state
      v-if="!user.courseOwnerSet.length"
      icon="mdi-school-outline"
      title="No courses found"
      action-text="Create new course"
      @click:action="newCourseDialog = true"
    />

    <ListTable
      v-if="user.courseOwnerSet.length"
      :items="user.courseOwnerSet"
      name-title="Course"
      name-key="coursename"
      :columns="columns"
    >
      <template #item.contextId="{ value }">
        <template v-if="value">{{ value }}</template>
        <v-chip v-else color="#854D0E" size="small" prepend-icon="mdi-alert-outline">Missing</v-chip>
      </template>

      <template #item.createdAt="{ value }">{{ formatDate(value) }}</template>

      <template #actions="{ item }">
        <v-btn
          icon="mdi-folder-outline"
          variant="text"
          size="small"
          :to="projectsLink(item)"
          :aria-label="`Projects of ${item.coursename}`"
          v-tooltip="'Projects'"
        />

        <v-btn
          icon="mdi-cog-outline"
          variant="text"
          size="small"
          :to="`/courses/${item.id}/settings`"
          :aria-label="`Settings of ${item.coursename}`"
          v-tooltip="'Settings'"
        />

        <v-menu>
          <template #activator="{ props: menu }">
            <v-btn
              v-bind="menu"
              icon="mdi-dots-vertical"
              variant="text"
              size="small"
              :loading="duplicate === item.id"
              :aria-label="`Actions for ${item.coursename}`"
            />
          </template>
          <v-list density="compact" min-width="200">
            <v-list-subheader>Results</v-list-subheader>
            <v-list-item
              v-for="result in results"
              :key="result.path"
              :title="result.title"
              :to="`/courses/${item.id}/${result.path}`"
            />
            <v-divider class="my-1" />
            <v-list-item title="Duplicate" :disabled="duplicate !== null" @click="duplicateCourse(item)" />
          </v-list>
        </v-menu>
      </template>
    </ListTable>

    <NewCourseDialog v-model="newCourseDialog" />
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
