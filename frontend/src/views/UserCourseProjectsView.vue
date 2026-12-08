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
    <ProjectTable
      :projects="course.projectSet"
      :course-id="route.params.courseId"
      :title="`Projects in ${course.coursename}`"
      empty-text="No projects in this course"
      show-actions
    >
      <template #prepend><BackButton :fallback="ownCourses" /></template>
    </ProjectTable>
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
