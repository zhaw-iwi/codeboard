<script setup>
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useSnackbar } from '@/composables/useSnackbar';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const { trigger } = useSnackbar();

const username = ref('');
const password = ref('');
const loading = ref(false);
const form = ref(null);

const requiredRule = [(v) => !!v || 'Required'];

const login = async () => {
  const { valid } = await form.value.validate();
  if (!valid) return;

  loading.value = true;

  try {
    await authStore.login(username.value, password.value);

    if (authStore.user?.role === 'user') {
      router.push(route.query.redirect || { name: 'UserProjects', params: { username: authStore.user.username } });
    }
  } catch (error) {
    trigger(
      'error',
      error.response?.status === 401 ? 'Invalid username, email or password.' : 'Unknown error. Please try again.',
    );
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <v-container class="py-16">
    <v-sheet class="mx-auto" max-width="500">
      <!-- Hint for LTI users -->
      <h2 v-if="authStore.isAuthenticated" class="text-h5 text-center">
        Geh zurück in den Moodle-Kurs, um das codeboard zu verwenden
      </h2>

      <!-- Login form -->
      <v-form v-else ref="form" @submit.prevent="login">
        <v-text-field v-model="username" :rules="requiredRule" label="Username or Email" autofocus required />
        <v-text-field v-model="password" :rules="requiredRule" label="Password" type="password" required />

        <v-btn color="primary" class="mt-4" type="submit" :loading="loading" block>Sign in</v-btn>
      </v-form>
    </v-sheet>
  </v-container>
</template>
