<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { useAuthStore } from '@/stores/auth';
import { useSnackbar } from '@/composables/useSnackbar';
import DisabledActionsField from '@/components/DisabledActionsField.vue';
import BackButton from '@/components/BackButton.vue';
import AppDialog from '@/components/AppDialog.vue';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const { trigger } = useSnackbar();

const original = ref(null);
const settings = ref(null);
const ownProjects = ref([]);
const form = ref(null);
const saving = ref(false);
const deleteDialog = ref(false);
const deleting = ref(false);

const requiredRule = [(v) => !!String(v ?? '').trim() || 'Required'];
const projectIdsRule = [(v) => (v ?? []).every((id) => /^\d+$/.test(String(id))) || 'Project IDs must be numbers.'];

const ownCourses = computed(() => ({ name: 'UserCourses', params: { username: authStore.user.username } }));

// Own projects and projects already in the course
const projectItems = computed(() => {
  const projects = [...original.value.projectSet, ...ownProjects.value];
  const items = projects.map((prj) => [prj.id, { title: `${prj.projectname} (#${prj.id})`, value: prj.id }]);
  return [...new Map(items).values()];
});

const toForm = (course) => ({
  coursename: course.coursename,
  description: course.description,
  contextId: course.contextId ?? '',
  disabledActions: (course.courseOptions.find((opt) => opt.option === 'userDisabledActions')?.value ?? '')
    .split('|')
    .filter(Boolean),
  projectIds: course.projectSet.map((prj) => prj.id),
});

const loadSettings = async () => {
  try {
    const [{ data }, { data: user }] = await Promise.all([
      api.get(`/courses/${route.params.courseId}/settings`),
      api.get(`/users/${authStore.user.username}/projects`),
    ]);
    ownProjects.value = user.ownerSet;
    original.value = data;
    settings.value = toForm(data);
  } catch {
    router.replace({ name: 'NotFound' });
  }
};

const discard = () => {
  settings.value = toForm(original.value);
  form.value.resetValidation();
};

const save = async () => {
  const { valid } = await form.value.validate();
  if (!valid) return;

  saving.value = true;

  try {
    const { disabledActions, projectIds, ...data } = settings.value;
    const requested = projectIds.map(Number);
    const { data: result } = await api.put(`/courses/${route.params.courseId}/settings`, {
      ...data,
      projectIds: requested,
      courseOptions: { userDisabledActions: disabledActions.join('|') },
    });

    const removed = requested.filter((id) => !result.projectIds.includes(id));
    const hasRemoved = removed.length > 0;
    if (hasRemoved) trigger('warning', `Changes saved. Removed unknown or foreign projects: ${removed.join(', ')}`);
    else trigger('success', 'Changes saved');

    await loadSettings();
  } catch (error) {
    trigger('error', error.response?.data?.message ?? 'Changes not saved. Check your data and try again.');
  } finally {
    saving.value = false;
  }
};

const deleteCourse = async () => {
  deleting.value = true;

  try {
    await api.delete(`/courses/${route.params.courseId}`);
    trigger('success', 'Course deleted');
    router.push(ownCourses.value);
  } catch {
    trigger('error', 'The course could not be deleted.');
  } finally {
    deleting.value = false;
  }
};

watch(() => route.params.courseId, loadSettings, { immediate: true });
</script>

<template>
  <v-container v-if="settings" max-width="900">
    <!-- Course settings -->
    <div class="d-flex align-center flex-wrap ga-4 mb-6">
      <BackButton :fallback="ownCourses" />
      <div>
        <h1 class="text-h4">Course settings</h1>
        <div class="text-medium-emphasis">#{{ route.params.courseId }} - {{ original.coursename }}</div>
      </div>
      <v-spacer />
      <v-btn
        color="primary"
        prepend-icon="mdi-folder-outline"
        :to="{
          name: 'UserCourseProjects',
          params: { username: authStore.user.username, courseId: route.params.courseId },
        }"
      >
        Projects
      </v-btn>
    </div>

    <v-form ref="form" @submit.prevent="save">
      <!-- General -->
      <v-card title="General" class="mb-4">
        <v-card-text>
          <v-text-field v-model="settings.coursename" :rules="requiredRule" label="Course name" />
          <v-textarea v-model="settings.description" label="Description" rows="3" auto-grow />
          <v-text-field v-model="settings.contextId" :rules="requiredRule" label="Context ID (Moodle ID)" />
        </v-card-text>
      </v-card>

      <!-- Course options -->
      <v-card title="Course options" class="mb-4">
        <v-card-text>
          <DisabledActionsField v-model="settings.disabledActions" />
        </v-card-text>
      </v-card>

      <!-- Projects -->
      <v-card title="Course projects" class="mb-4">
        <v-card-text>
          <v-combobox
            v-model="settings.projectIds"
            :items="projectItems"
            :rules="projectIdsRule"
            :return-object="false"
            :delimiters="[',', '|', ' ']"
            label="Projects"
            hint="Pick your projects or type the ID of one of them and press Enter."
            persistent-hint
            multiple
            chips
            closable-chips
          />
        </v-card-text>
      </v-card>

      <div class="d-flex flex-wrap ga-2">
        <v-btn color="error" prepend-icon="mdi-delete-outline" @click="deleteDialog = true">Delete course</v-btn>
        <v-spacer />
        <v-btn variant="text" @click="discard">Discard changes</v-btn>
        <v-btn color="primary" type="submit" :loading="saving">Save changes</v-btn>
      </div>
    </v-form>

    <!-- Delete confirmation -->
    <AppDialog v-model="deleteDialog" title="Delete course?" icon="mdi-delete-outline" color="error">
      <v-card-text>Do you really want to delete this course? Deletion can not be undone.</v-card-text>

      <v-card-actions>
        <v-btn variant="text" @click="deleteDialog = false">Cancel</v-btn>
        <v-spacer />
        <v-btn variant="flat" color="error" :loading="deleting" @click="deleteCourse">Delete course</v-btn>
      </v-card-actions>
    </AppDialog>
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
