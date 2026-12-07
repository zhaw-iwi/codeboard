<script setup>
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { useListFilter } from '@/composables/useListFilter';
import { useSnackbar } from '@/composables/useSnackbar';
import ListFilterBar from '@/components/ListFilterBar.vue';
import NewCourseDialog from '@/components/NewCourseDialog.vue';

const route = useRoute();
const router = useRouter();
const { trigger } = useSnackbar();

const user = ref(null);
const duplicate = ref(null);
const newCourseDialog = ref(false);
const { search, sortBy, filtered: filteredCourses } = useListFilter(() => user.value?.courseOwnerSet, 'coursename');

const courseActions = [
  { icon: 'mdi-cog-outline', title: 'Settings', path: 'settings' },
  { icon: 'mdi-content-duplicate', title: 'User versions', path: 'userprojects' },
  { icon: 'mdi-school-outline', title: 'Submissions', path: 'submissions' },
  { icon: 'mdi-comment-question-outline', title: 'Help requests', path: 'helprequests' },
];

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

    <ListFilterBar v-if="user.courseOwnerSet.length" v-model:search="search" v-model:sort-by="sortBy" />

    <v-empty-state
      v-if="!user.courseOwnerSet.length"
      icon="mdi-school-outline"
      title="No courses found"
      action-text="Create new course"
      @click:action="newCourseDialog = true"
    />
    <v-empty-state v-else-if="!filteredCourses.length" icon="mdi-magnify" title="No courses match your search" />

    <!-- Course cards -->
    <v-row>
      <v-col v-for="course in filteredCourses" :key="course.id" cols="12" md="6">
        <v-card class="h-100 d-flex flex-column">
          <v-card-item>
            <v-card-title>{{ course.coursename }}</v-card-title>
            <v-card-subtitle>#{{ course.id }} - {{ formatDate(course.createdAt) }}</v-card-subtitle>
          </v-card-item>

          <v-card-text class="flex-grow-1">
            <p v-if="course.description" class="mb-2" style="white-space: pre-line">{{ course.description }}</p>
            <div v-if="course.contextId" class="text-caption text-medium-emphasis">
              Context ID (Moodle ID): {{ course.contextId }}
            </div>
          </v-card-text>

          <v-card-actions>
            <v-btn
              color="primary"
              prepend-icon="mdi-folder-outline"
              :to="{ name: 'UserCourseProjects', params: { username: user.username, courseId: course.id } }"
            >
              Projects
            </v-btn>
            <v-spacer />
            <v-btn
              v-for="action in courseActions"
              :key="action.path"
              :icon="action.icon"
              :to="`/courses/${course.id}/${action.path}`"
              :aria-label="action.title"
              v-tooltip="action.title"
              size="small"
              variant="text"
            />
            <v-btn
              icon="mdi-content-copy"
              aria-label="Duplicate"
              v-tooltip="'Duplicate'"
              size="small"
              variant="text"
              :loading="duplicate === course.id"
              :disabled="duplicate !== null"
              @click="duplicateCourse(course)"
            />
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>

    <NewCourseDialog v-model="newCourseDialog" />
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
