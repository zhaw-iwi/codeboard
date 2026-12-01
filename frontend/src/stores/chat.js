import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import api from '@/config/axios';
import { useIdeStore } from '@/stores/ide';
import { useAuthStore } from '@/stores/auth';

// Cards (tips, help requests) are stored as JSON
const parseLine = (line) => {
  try {
    return { ...line, card: JSON.parse(line.message) };
  } catch {
    return { ...line, card: null };
  }
};

export const useChatStore = defineStore('chat', () => {
  const ide = useIdeStore();
  const authStore = useAuthStore();

  const lines = ref([]);

  // Leaving the project drops pending answers
  let session = 0;

  const hints = computed(() => lines.value.filter((line) => ['hint', 'hintChatbot'].includes(line.type)));

  // The inspected user's chat, otherwise the own one
  const load = async () => {
    const current = session;
    const username = ide.project.username ?? authStore.user.username;
    const { data } = await api.get(`/chat/${username}/${ide.project.id}`);
    if (current === session) lines.value = data.data.map(parseLine);
  };

  // The server sends the next tip as a chat line from Roby
  const requestHint = async () => {
    const current = session;
    const { data } = await api.post(`/projects/${ide.project.id}/hints`, { courseId: ide.course?.id ?? null });
    if (current === session) lines.value.push(parseLine(data));
  };

  const reset = () => {
    session++;
    lines.value = [];
  };

  return { lines, hints, load, requestHint, reset };
});
