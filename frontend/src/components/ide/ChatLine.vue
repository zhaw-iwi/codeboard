<script setup>
import { computed } from 'vue';
import ChatMessage from '@/components/ide/ChatMessage.vue';
import TeacherHtml from '@/components/ide/TeacherHtml.vue';
import { markdownToHtml } from '@/config/markdown';

const props = defineProps({
  line: { type: Object, required: true },
});

const formatDate = (value) =>
  new Date(value).toLocaleString('de-DE', {
    weekday: 'short',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

// Avatar and side by type; tips of codeboard.json are HTML, Roby's AI texts Markdown
const view = computed(() => {
  const { line } = props;
  switch (line.type) {
    case 'hint':
      return { avatar: 'idea', html: line.message };
    case 'hintChatbot':
    case 'codeReview':
      return { avatar: 'idea', html: markdownToHtml(line.message) };
    case 'helpRequest':
    case 'helpChatbot':
      return { avatar: 'student', end: true, text: line.message };
    case 'helpChatbotAnswer':
      return { avatar: 'neutral', html: markdownToHtml(line.message) };
    case 'helpRequestAnswer':
      return { avatar: 'teacher', text: line.message };
    default:
      return { avatar: 'neutral', text: line.message };
  }
});
</script>

<template>
  <ChatMessage :avatar="view.avatar" :end="view.end" :title="line.title" :subtitle="formatDate(line.createdAt)">
    <TeacherHtml v-if="view.html !== undefined" :html="view.html" />
    <template v-else>{{ view.text }}</template>
  </ChatMessage>
</template>
