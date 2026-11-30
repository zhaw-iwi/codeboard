<script setup>
import { ref, watch } from 'vue';
import api from '@/config/axios';
import { useSnackbar } from '@/composables/useSnackbar';
import AppDialog from '@/components/AppDialog.vue';

const props = defineProps({
  username: { type: String, required: true },
});
const open = defineModel({ type: Boolean });

const { trigger } = useSnackbar();

const form = ref(null);
const passwords = ref({ currentPassword: '', newPassword: '', newPasswordConfirm: '' });
const saving = ref(false);

const requiredRule = [(v) => !!v || 'Required'];
const newPasswordRules = [...requiredRule, (v) => v?.length >= 8 || 'Password must be at least 8 characters.'];
const confirmRules = [...requiredRule, (v) => v === passwords.value.newPassword || 'The new passwords do not match.'];

// Empty form on open
watch(open, (isOpen) => {
  if (isOpen) form.value?.reset();
});

const save = async () => {
  const { valid } = await form.value.validate();
  if (!valid) return;

  saving.value = true;

  try {
    const { currentPassword, newPassword } = passwords.value;
    await api.put(`/users/${props.username}/settings/password`, { currentPassword, newPassword });
    trigger('success', 'Your password has been updated.');
    open.value = false;
  } catch (error) {
    trigger(
      'error',
      error.response?.status === 403
        ? 'Your current password was incorrect. Please try again.'
        : 'Problem while saving your new password. Please try again.',
    );
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <AppDialog
    v-model="open"
    title="Change password"
    subtitle="The new password needs at least 8 characters."
    icon="mdi-lock-reset"
  >
    <v-form ref="form" @submit.prevent="save">
      <v-card-text>
        <v-text-field
          v-model="passwords.currentPassword"
          :rules="requiredRule"
          label="Current password"
          type="password"
          autocomplete="current-password"
        />
        <v-text-field
          v-model="passwords.newPassword"
          :rules="newPasswordRules"
          label="New password"
          type="password"
          autocomplete="new-password"
        />
        <v-text-field
          v-model="passwords.newPasswordConfirm"
          :rules="confirmRules"
          label="Confirm new password"
          type="password"
          autocomplete="new-password"
        />
      </v-card-text>

      <v-card-actions>
        <v-btn variant="text" @click="open = false">Cancel</v-btn>
        <v-spacer />
        <v-btn variant="flat" color="primary" type="submit" :loading="saving">Change password</v-btn>
      </v-card-actions>
    </v-form>
  </AppDialog>
</template>
