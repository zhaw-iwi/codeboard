<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { languages } from '@/config/languages';
import { useAuthStore } from '@/stores/auth';
import { useSnackbar } from '@/composables/useSnackbar';
import BackButton from '@/components/BackButton.vue';
import AppDialog from '@/components/AppDialog.vue';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const { trigger } = useSnackbar();

const original = ref(null);
const settings = ref(null);
const courses = ref([]);
const form = ref(null);
const saving = ref(false);
const deleteDialog = ref(false);
const deleting = ref(false);

const requiredRule = [(v) => !!v?.trim() || 'Required'];
const ownersRule = [(v) => !!v?.length || 'A project needs at least one owner.'];

const ltiUrl = computed(() => `${window.location.origin}/lti/projects/${route.params.projectId}`);
const ownProjects = computed(() => ({ name: 'UserProjects', params: { username: authStore.user.username } }));

// Form values from server data, own courses only
const toForm = (prj) => {
  const ownCourseIds = courses.value.map((course) => course.id);
  return {
    projectname: prj.projectname,
    description: prj.description,
    language: prj.language,
    isPrivate: prj.isPrivate,
    isSubmissionAllowed: prj.isSubmissionAllowed,
    isLtiAllowed: prj.isLtiAllowed,
    ltiKey: prj.ltiKey,
    ltiSecret: prj.ltiSecret,
    ownerSet: prj.ownerSet.map((usr) => usr.username),
    userSet: prj.userSet.map((usr) => usr.username),
    courseSet: prj.courseSet.map((course) => course.id).filter((id) => ownCourseIds.includes(id)),
  };
};

const loadSettings = async () => {
  try {
    const [{ data }, { data: user }] = await Promise.all([
      api.get(`/projects/${route.params.projectId}/settings`),
      api.get(`/users/${authStore.user.username}/courses/owner`),
    ]);
    courses.value = user.courseOwnerSet;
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
    await api.put(`/projects/${route.params.projectId}/settings`, settings.value);
    trigger('success', 'Changes saved');

    // No access after removing yourself
    if (!settings.value.ownerSet.includes(authStore.user.username)) return router.push(ownProjects.value);
    await loadSettings();
  } catch (error) {
    const unknownUsers = error.response?.data?.unknownUsers;
    trigger(
      'error',
      unknownUsers ? `Unknown users: ${unknownUsers.join(', ')}` : 'Changes not saved. Check your data and try again.',
    );
  } finally {
    saving.value = false;
  }
};

const deleteProject = async () => {
  deleting.value = true;

  try {
    await api.delete(`/projects/${route.params.projectId}`);
    trigger('success', 'Project deleted');
    router.push(ownProjects.value);
  } catch {
    trigger('error', 'The project could not be deleted.');
  } finally {
    deleting.value = false;
  }
};

const copyLtiUrl = async () => {
  try {
    await navigator.clipboard.writeText(ltiUrl.value);
    trigger('success', 'Link copied');
  } catch {
    trigger('error', 'The link could not be copied.');
  }
};

watch(() => route.params.projectId, loadSettings, { immediate: true });
</script>

<template>
  <v-container v-if="settings" max-width="900">
    <!-- Project settings -->
    <div class="d-flex align-center flex-wrap ga-4 mb-6">
      <BackButton :fallback="ownProjects" />
      <div>
        <h1 class="text-h4">Project settings</h1>
        <div class="text-medium-emphasis">#{{ route.params.projectId }} - {{ original.projectname }}</div>
      </div>
      <v-spacer />
      <v-btn color="primary" prepend-icon="mdi-code-braces" :to="`/projects/${route.params.projectId}`">
        Open in IDE
      </v-btn>
    </div>

    <v-form ref="form" @submit.prevent="save">
      <!-- General -->
      <v-card title="General" class="mb-4">
        <v-card-text>
          <v-text-field v-model="settings.projectname" :rules="requiredRule" label="Project name" />
          <v-textarea v-model="settings.description" label="Description" rows="3" auto-grow />
          <v-select v-model="settings.language" :items="languages" label="Language" />
          <v-checkbox
            v-model="settings.isPrivate"
            label="Private project (only accessible by owners and users)"
            hide-details
          />
        </v-card-text>
      </v-card>

      <!-- Members -->
      <v-card title="Members" class="mb-4">
        <v-card-text>
          <v-combobox
            v-model="settings.ownerSet"
            :rules="ownersRule"
            :delimiters="[',']"
            label="Owners"
            hint="Owners can fully modify the project. Type a username and press Enter."
            class="mb-4"
            persistent-hint
            multiple
            chips
            closable-chips
          />
          <v-combobox
            v-model="settings.userSet"
            :delimiters="[',']"
            :disabled="!settings.isPrivate"
            :hint="
              settings.isPrivate ? 'Users can open the private project.' : 'Not used because the project is public.'
            "
            label="Users"
            persistent-hint
            multiple
            chips
            closable-chips
          />
        </v-card-text>
      </v-card>

      <!-- Courses -->
      <v-card title="Courses" class="mb-4">
        <v-card-text>
          <v-autocomplete
            v-model="settings.courseSet"
            :items="courses"
            :disabled="!courses.length"
            :hint="courses.length ? 'Only your own courses are listed.' : 'You do not own any courses.'"
            item-title="coursename"
            item-value="id"
            label="Courses"
            persistent-hint
            multiple
            chips
            closable-chips
          />
        </v-card-text>
      </v-card>

      <!-- Submission and LTI -->
      <v-card title="Submission and LTI" class="mb-4">
        <v-card-text>
          <v-checkbox
            v-model="settings.isSubmissionAllowed"
            label="Allow users to submit their code (e.g. for grading or evaluating users' implementations)"
            hide-details
          />
          <v-checkbox
            v-model="settings.isLtiAllowed"
            label="Allow LTI access (LTI users can access the project regardless of access control settings)"
            hide-details
          />

          <template v-if="settings.isLtiAllowed">
            <v-text-field v-model="settings.ltiKey" label="LTI consumer key" class="mt-4" />
            <v-text-field v-model="settings.ltiSecret" label="LTI consumer secret" />
            <v-text-field
              :model-value="ltiUrl"
              label="URL for LTI access"
              append-inner-icon="mdi-content-copy"
              readonly
              @click:append-inner="copyLtiUrl"
            />
          </template>
        </v-card-text>
      </v-card>

      <div class="d-flex flex-wrap ga-2">
        <v-btn color="error" prepend-icon="mdi-delete-outline" @click="deleteDialog = true">Delete project</v-btn>
        <v-spacer />
        <v-btn variant="text" @click="discard">Discard changes</v-btn>
        <v-btn color="primary" type="submit" :loading="saving">Save changes</v-btn>
      </div>
    </v-form>

    <!-- Delete confirmation -->
    <AppDialog v-model="deleteDialog" title="Delete project?" icon="mdi-delete-outline" color="error">
      <v-card-text>Do you really want to delete this project? Deletion can not be undone.</v-card-text>

      <v-card-actions>
        <v-btn variant="text" @click="deleteDialog = false">Cancel</v-btn>
        <v-spacer />
        <v-btn variant="flat" color="error" :loading="deleting" @click="deleteProject">Delete project</v-btn>
      </v-card-actions>
    </AppDialog>
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
