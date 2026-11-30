<script setup>
import { ref, watch } from 'vue';
import api from '@/config/axios';
import { useSnackbar } from '@/composables/useSnackbar';
import AppDialog from '@/components/AppDialog.vue';

const props = defineProps({
  user: { type: Object, required: true },
});
const emit = defineEmits(['saved']);
const open = defineModel({ type: Boolean });

const { trigger } = useSnackbar();

const form = ref(null);
const profile = ref({});
const saving = ref(false);

const emailRule = [(v) => !v || /^\S+@\S+\.\S+$/.test(v) || 'Please provide a valid email address.'];
const urlRule = [(v) => !v || /^https?:\/\/\S+$/i.test(v) || 'Please provide a valid URL (http:// or https://).'];

// Fresh copy on open
watch(open, (isOpen) => {
  if (!isOpen) return;
  const { emailPublic, name, url, institution, location } = props.user;
  profile.value = { emailPublic, name, url, institution, location };
  form.value?.resetValidation();
});

const save = async () => {
  const { valid } = await form.value.validate();
  if (!valid) return;

  saving.value = true;

  try {
    await api.put(`/users/${props.user.username}/settings`, profile.value);
    trigger('success', 'Your changes have been saved.');
    open.value = false;
    emit('saved');
  } catch {
    trigger('error', 'Problem while saving your changes. Please try again.');
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <AppDialog
    v-model="open"
    title="Edit profile"
    subtitle="These details are shown on your public profile."
    icon="mdi-account-edit-outline"
    max-width="600"
  >
    <v-form ref="form" @submit.prevent="save">
      <v-card-text>
        <v-text-field
          v-model="profile.emailPublic"
          :rules="emailRule"
          label="Email (publicly displayed on your profile)"
          type="email"
        />
        <v-text-field v-model="profile.name" label="Full name" />
        <v-text-field v-model="profile.url" :rules="urlRule" label="Web" type="url" />
        <v-text-field v-model="profile.institution" label="Institution" />
        <v-text-field v-model="profile.location" label="Located in" />
      </v-card-text>

      <v-card-actions>
        <v-btn variant="text" @click="open = false">Cancel</v-btn>
        <v-spacer />
        <v-btn variant="flat" color="primary" type="submit" :loading="saving">Save changes</v-btn>
      </v-card-actions>
    </v-form>
  </AppDialog>
</template>
