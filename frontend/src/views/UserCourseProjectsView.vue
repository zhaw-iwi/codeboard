<script setup>
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import ProjectTable from '@/components/ProjectTable.vue';
import BackButton from '@/components/BackButton.vue';

const route = useRoute();
const router = useRouter();

const course = ref(null);
const ownCourses = { name: 'UserCourses', params: { username: route.params.username } };

const loadProjects = async () => {
  try {
    const { data } = await api.get(`/courses/${route.params.courseId}/projects`);
    course.value = data;
  } catch {
    router.replace({ name: 'NotFound' });
  }
};

watch(() => route.params.courseId, loadProjects, { immediate: true });
</script>

<template>
  <v-container v-if="course">
    <!-- Course projects -->
    <div class="d-flex align-center flex-wrap ga-4 mb-6">
      <BackButton :fallback="ownCourses" />
      <h1 class="text-h4">Projects in {{ course.coursename }}</h1>
    </div>

    <v-empty-state v-if="!course.projectSet.length" icon="mdi-folder-outline" title="No projects in this course" />

    <ProjectTable
      v-if="course.projectSet.length"
      :projects="course.projectSet"
      :course-id="route.params.courseId"
      show-actions
    />
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
