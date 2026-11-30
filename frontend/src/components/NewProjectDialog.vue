<script setup>
import { ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import api from '@/config/axios';
import { languages } from '@/config/languages';
import { useSnackbar } from '@/composables/useSnackbar';
import AppDialog from '@/components/AppDialog.vue';

const open = defineModel({ type: Boolean });

const router = useRouter();
const { trigger } = useSnackbar();

const form = ref(null);
const project = ref({});
const saving = ref(false);

const requiredRule = [(v) => !!v?.trim() || 'Required'];

// Empty form on open
watch(open, (isOpen) => {
  if (!isOpen) return;
  project.value = { projectname: '', description: '', language: 'Java', isPrivate: false };
  form.value?.resetValidation();
});

const create = async () => {
  const { valid } = await form.value.validate();
  if (!valid) return;

  saving.value = true;

  try {
    const { data } = await api.post('/projects', project.value);
    trigger('success', 'Project created');
    router.push({ name: 'ProjectSettings', params: { projectId: data.id } });
  } catch {
    trigger('error', 'Project not created. Check your data and try again.');
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <AppDialog
    v-model="open"
    title="New project"
    subtitle="You can change everything later in the project settings."
    icon="mdi-folder-plus-outline"
    color="success"
    max-width="600"
  >
    <v-form ref="form" @submit.prevent="create">
      <v-card-text>
        <v-text-field v-model="project.projectname" :rules="requiredRule" label="Project name" />
        <v-textarea v-model="project.description" label="Description" rows="3" auto-grow />
        <v-select v-model="project.language" :items="languages" label="Language" />
        <v-checkbox
          v-model="project.isPrivate"
          label="Private project (only accessible by owners and users)"
          hide-details
        />
      </v-card-text>

      <v-card-actions>
        <v-btn variant="text" @click="open = false">Cancel</v-btn>
        <v-spacer />
        <v-btn variant="flat" color="success" type="submit" :loading="saving">Create</v-btn>
      </v-card-actions>
    </v-form>
  </AppDialog>
</template>
