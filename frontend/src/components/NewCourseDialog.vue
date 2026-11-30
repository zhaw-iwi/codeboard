<script setup>
import { ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import api from '@/config/axios';
import { useSnackbar } from '@/composables/useSnackbar';
import DisabledActionsField from '@/components/DisabledActionsField.vue';
import AppDialog from '@/components/AppDialog.vue';

const open = defineModel({ type: Boolean });

const router = useRouter();
const { trigger } = useSnackbar();

const form = ref(null);
const course = ref({});
const saving = ref(false);

const requiredRule = [(v) => !!String(v ?? '').trim() || 'Required'];

// Empty form on open
watch(open, (isOpen) => {
  if (!isOpen) return;
  course.value = { coursename: '', description: '', contextId: '', disabledActions: [] };
  form.value?.resetValidation();
});

const create = async () => {
  const { valid } = await form.value.validate();
  if (!valid) return;

  saving.value = true;

  try {
    const { disabledActions, ...data } = course.value;
    const { data: created } = await api.post('/courses', {
      ...data,
      courseOptions: { userDisabledActions: disabledActions.join('|') },
    });
    trigger('success', 'Course created');
    router.push({ name: 'CourseSettings', params: { courseId: created.id } });
  } catch (error) {
    trigger('error', error.response?.data?.message ?? 'Course not created. Check your data and try again.');
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <AppDialog
    v-model="open"
    title="New course"
    subtitle="You can change everything later in the course settings."
    icon="mdi-school-outline"
    color="success"
    max-width="600"
  >
    <v-form ref="form" @submit.prevent="create">
      <v-card-text>
        <v-text-field v-model="course.coursename" :rules="requiredRule" label="Course name" />
        <v-textarea v-model="course.description" label="Description" rows="3" auto-grow />
        <v-text-field v-model="course.contextId" :rules="requiredRule" label="Context ID (Moodle ID)" />
        <DisabledActionsField v-model="course.disabledActions" />
      </v-card-text>

      <v-card-actions>
        <v-btn variant="text" @click="open = false">Cancel</v-btn>
        <v-spacer />
        <v-btn variant="flat" color="success" type="submit" :loading="saving">Create</v-btn>
      </v-card-actions>
    </v-form>
  </AppDialog>
</template>
