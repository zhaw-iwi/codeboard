<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { languages } from '@/config/languages';
import { ideActions } from '@/config/ideActions';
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

const ownProjects = computed(() => ({ name: 'UserProjects', params: { username: authStore.user.username } }));

const actionState = (prj, name) => {
  if (prj.userEnabledActions.includes(name)) return 'on';
  if (prj.userDisabledActions.includes(name)) return 'off';
  return 'course';
};

// Form values from server data, own courses only
const toForm = (prj) => {
  const ownCourseIds = courses.value.map((course) => course.id);
  return {
    projectname: prj.projectname,
    description: prj.description,
    language: prj.language,
    isPrivate: prj.isPrivate,
    actions: Object.fromEntries(ideActions.map(({ name }) => [name, actionState(prj, name)])),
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
    const { actions, ...data } = settings.value;
    const namesIn = (state) => Object.keys(actions).filter((name) => actions[name] === state);
    await api.put(`/projects/${route.params.projectId}/settings`, {
      ...data,
      userDisabledActions: namesIn('off'),
      userEnabledActions: namesIn('on'),
    });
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

watch(() => route.params.projectId, loadSettings, { immediate: true });
</script>

<template>
  <v-container v-if="settings" max-width="900">
    <!-- Project settings -->
    <div class="d-flex align-center flex-wrap ga-4 mb-6">
      <BackButton :fallback="ownProjects" />
      <h1 class="text-h4">Settings of {{ original.projectname }} (#{{ route.params.projectId }})</h1>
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

      <!-- IDE actions -->
      <v-card title="IDE actions" class="mb-4">
        <v-card-text>
          <div class="text-body-2 text-medium-emphasis mb-2">
            Course: the course settings decide. On or Off: applies in every course. Owners always see all actions.
          </div>
          <v-row density="compact">
            <v-col
              v-for="action in ideActions"
              :key="action.name"
              cols="12"
              md="6"
              class="d-flex align-center ga-2 px-md-8"
            >
              <span v-tooltip="action.desc" class="flex-grow-1">{{ action.name }}</span>
              <v-btn-toggle
                v-model="settings.actions[action.name]"
                density="compact"
                variant="outlined"
                divided
                mandatory
              >
                <v-btn value="course" size="small">Course</v-btn>
                <v-btn value="on" size="small">On</v-btn>
                <v-btn value="off" size="small">Off</v-btn>
              </v-btn-toggle>
            </v-col>
          </v-row>
          <div class="text-caption text-medium-emphasis mt-4">
            LTI (Moodle): key and secret are set in the course settings, the Moodle activity sets the custom parameter
            project_id={{ route.params.projectId }}.
          </div>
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
