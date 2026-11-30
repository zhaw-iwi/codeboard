<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/config/axios';
import { useAuthStore } from '@/stores/auth';
import ProfileDialog from '@/components/ProfileDialog.vue';
import PasswordDialog from '@/components/PasswordDialog.vue';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const user = ref(null);
const profileDialog = ref(false);
const passwordDialog = ref(false);

const isSelf = computed(() => authStore.user?.username === route.params.username);

const profileItems = computed(() => {
  const { name, emailPublic, url, location, institution } = user.value;
  return [
    { icon: 'mdi-account-outline', label: 'Name', value: name },
    { icon: 'mdi-email-outline', label: 'Email', value: emailPublic, href: `mailto:${emailPublic}` },
    { icon: 'mdi-web', label: 'Web', value: url, href: /^https?:\/\//i.test(url) ? url : undefined, target: '_blank' },
    { icon: 'mdi-map-marker-outline', label: 'Located in', value: location },
    { icon: 'mdi-domain', label: 'Institution', value: institution },
  ].filter((item) => item.value);
});

const loadUser = async () => {
  try {
    const { data } = await api.get(`/users/${route.params.username}`);
    user.value = data;
  } catch {
    router.replace({ name: 'NotFound' });
  }
};

watch(() => route.params.username, loadUser, { immediate: true });
</script>

<template>
  <v-container v-if="user" max-width="800">
    <!-- Profile -->
    <div class="d-flex align-center flex-wrap ga-4 mb-6">
      <h1 class="text-h4">{{ user.username }}</h1>
      <v-spacer />
      <template v-if="isSelf">
        <v-btn prepend-icon="mdi-pencil-outline" @click="profileDialog = true">Edit profile</v-btn>
        <v-btn prepend-icon="mdi-lock-reset" @click="passwordDialog = true">Change password</v-btn>
      </template>
    </div>

    <v-empty-state
      v-if="!profileItems.length"
      icon="mdi-account-outline"
      title="No profile information"
      :action-text="isSelf ? 'Edit profile' : undefined"
      @click:action="profileDialog = true"
    />

    <v-card v-else>
      <v-list lines="two">
        <v-list-item
          v-for="item in profileItems"
          :key="item.label"
          :prepend-icon="item.icon"
          :title="item.value"
          :subtitle="item.label"
          :href="item.href"
          :target="item.target"
        />
      </v-list>
    </v-card>

    <!-- Settings -->
    <template v-if="isSelf">
      <ProfileDialog v-model="profileDialog" :user="user" @saved="loadUser" />
      <PasswordDialog v-model="passwordDialog" :username="user.username" />
    </template>
  </v-container>

  <v-progress-linear v-else indeterminate color="primary" />
</template>
