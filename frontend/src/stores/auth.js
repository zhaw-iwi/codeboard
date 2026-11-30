import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import api from '@/config/axios';

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null);
  const isAuthenticated = computed(() => user.value !== null);
  const isRegisteredUser = computed(() => ['user', 'admin'].includes(user.value?.role));

  const fetchCurrentUser = async () => {
    try {
      const { data } = await api.get('/session');
      user.value = data;
    } catch {
      user.value = null;
    }
  };

  const login = async (username, password) => {
    await api.post('/session', { username, password });
    await fetchCurrentUser();
  };

  const logout = async () => {
    try {
      await api.delete('/session');
    } finally {
      user.value = null;
    }
  };

  return {
    user,
    isAuthenticated,
    isRegisteredUser,
    fetchCurrentUser,
    login,
    logout,
  };
});
