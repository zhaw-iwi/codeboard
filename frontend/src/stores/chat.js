import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import api from '@/config/axios';
import { useIdeStore } from '@/stores/ide';
import { useAuthStore } from '@/stores/auth';

const questionTypes = ['helpRequest', 'helpRequestAnswer', 'helpChatbot', 'helpChatbotAnswer'];

export const useChatStore = defineStore('chat', () => {
  const ide = useIdeStore();
  const authStore = useAuthStore();

  const lines = ref([]);
  const limitReached = ref(false);
  const explanations = ref([]);
  const isReviewLoading = ref(false);

  // Leaving the project drops pending answers
  let session = 0;

  const hints = computed(() => lines.value.filter((line) => ['hint', 'hintChatbot'].includes(line.type)));
  const questions = computed(() => lines.value.filter((line) => questionTypes.includes(line.type)));
  const reviews = computed(() => lines.value.filter((line) => line.type === 'codeReview'));

  // The inspected user's chat (all courses), otherwise the own one of the course
  const load = async () => {
    const current = session;
    const username = ide.project.username ?? authStore.user.username;
    const { data } = await api.get(`/chat/${username}/${ide.project.id}`, { params: ide.requestQuery() });
    if (current === session) lines.value = data.data;
  };

  // Weekly limit of AI requests, only users have one
  const loadRequestLimit = async () => {
    if (ide.project.userRole !== 'user') return;
    const current = session;
    const { data } = await api.get(`/users/${authStore.user.username}/requestLimit`);
    if (current === session) limitReached.value = data.remainingReq <= 0;
  };

  // The server reads the saved version; null once the project was left
  const postAi = async (tool, body = {}) => {
    const current = session;
    await ide.saveChanges();
    try {
      const { data } = await api.post(`/projects/${ide.project.id}/ai/${tool}`, {
        ...ide.requestContext(),
        ...body,
      });
      if (current !== session) return null;
      limitReached.value = data.remainingRequests <= 0;
      return data;
    } catch (error) {
      if (current === session && error.response?.status === 429) limitReached.value = true;
      throw error;
    }
  };

  // The server sends the next tip as a chat line from Roby
  const requestHint = async () => {
    const current = session;
    const { data } = await api.post(`/projects/${ide.project.id}/hints`, ide.requestContext());
    if (current === session) lines.value.push(data);
  };

  const requestAiHint = async () => {
    const data = await postAi('hints');
    if (data?.line) lines.value.push(data.line);
    return data;
  };

  // Roby's review of the last submission if it passed all tests; the dialog and the tab share the loading
  const requestCodeReview = async () => {
    isReviewLoading.value = true;
    try {
      const data = await postAi('codeReview');
      if (!data) return null;
      lines.value.push(data.line);
      ide.project.lastSubmissionHasReview = true;
      return data.line;
    } finally {
      isReviewLoading.value = false;
    }
  };

  const explain = async (selection) => {
    const data = await postAi('codeExplanation', { selection });
    if (data) explanations.value.unshift({ id: Date.now(), selection, text: data.answer });
  };

  // The server stores the question and Roby's answer
  const askAi = async (question) => {
    const data = await postAi('help', { question });
    if (data) lines.value.push(...data.lines);
  };

  // A help request with the current files; the lecturers get a mail
  const askLecturer = async (question) => {
    const current = session;
    await ide.saveChanges();
    const { data } = await api.post(`/projects/${ide.project.id}/helpRequests`, {
      ...ide.actionPayload(),
      filesInDefaultFormat: ide.fileNodes(),
      question,
    });
    if (current === session) lines.value.push(data);
  };

  // Answer of a lecturer to the inspected help request
  const answer = async (message) => {
    const current = session;
    const { data } = await api.post(`/projects/${ide.project.id}/helpRequests/${ide.project.helpRequestId}/answer`, {
      message,
    });
    if (current === session) lines.value.push(data);
  };

  const reset = () => {
    session++;
    lines.value = [];
    limitReached.value = false;
    explanations.value = [];
    isReviewLoading.value = false;
  };

  return {
    lines,
    limitReached,
    explanations,
    isReviewLoading,
    hints,
    questions,
    reviews,
    load,
    loadRequestLimit,
    postAi,
    requestHint,
    requestAiHint,
    requestCodeReview,
    explain,
    askAi,
    askLecturer,
    answer,
    reset,
  };
});
