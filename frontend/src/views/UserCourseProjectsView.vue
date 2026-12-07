<script setup>
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { useListFilter } from '@/composables/useListFilter';
import ListFilterBar from '@/components/ListFilterBar.vue';
import ProjectCard from '@/components/ProjectCard.vue';
import BackButton from '@/components/BackButton.vue';

const route = useRoute();
const router = useRouter();

const course = ref(null);
const { search, sortBy, filtered: filteredProjects } = useListFilter(() => course.value?.projectSet, 'projectname');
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

    <ListFilterBar v-if="course.projectSet.length" v-model:search="search" v-model:sort-by="sortBy" />

    <v-empty-state v-if="!course.projectSet.length" icon="mdi-folder-outline" title="No projects in this course" />
    <v-empty-state v-else-if="!filteredProjects.length" icon="mdi-magnify" title="No projects match your search" />

    <!-- Project cards -->
    <v-row>
      <v-col v-for="prj in filteredProjects" :key="prj.id" cols="12" md="6">
        <ProjectCard :project="prj" :course-id="route.params.courseId" show-actions />
      </v-col>
    </v-row>
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
