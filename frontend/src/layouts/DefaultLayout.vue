<script setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const router = useRouter();
const authStore = useAuthStore();

const links = computed(() => {
  const username = authStore.user.username;
  return [
    { title: 'Projects', to: `/users/${username}` },
    { title: 'Courses', to: `/users/${username}/courses` },
    { title: 'Images', to: `/users/${username}/images` },
    { title: 'Profile', to: `/users/${username}/overview` },
  ];
});

const logout = async () => {
  try {
    await authStore.logout();
  } finally {
    router.push({ name: 'Login' });
  }
};
</script>

<template>
  <v-app-bar flat border="b">
    <v-app-bar-title>
      <router-link to="/" class="text-decoration-none text-medium-emphasis">codeboard</router-link>
    </v-app-bar-title>

    <template #append>
      <template v-if="authStore.isRegisteredUser">
        <v-btn v-for="link in links" :key="link.title" :to="link.to" variant="text" exact>{{ link.title }}</v-btn>
      </template>
      <v-btn v-if="authStore.isAuthenticated" variant="text" prepend-icon="mdi-logout" @click="logout">Sign out</v-btn>
    </template>
  </v-app-bar>

  <v-main>
    <router-view />
  </v-main>
</template>
