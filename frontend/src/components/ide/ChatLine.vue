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

// Avatar, side and title by type; tips of codeboard.json are HTML, Roby's AI answers Markdown
const view = computed(() => {
  const { line } = props;
  const author = line.author?.name || line.author?.username;
  switch (line.type) {
    case 'hint':
      return { avatar: 'idea', title: line.card?.cardHeader ?? 'Tipp', html: line.card?.cardBody };
    case 'hintChatbot':
      return { avatar: 'idea', title: 'AI-Tipp', html: markdownToHtml(line.card?.cardBody) };
    case 'helpRequest':
      return { avatar: 'student', end: true, title: 'Frage an die Dozierenden', text: line.card?.cardBody };
    case 'helpChatbot':
      return { avatar: 'student', end: true, title: 'Frage an den AI-Assistenten', text: line.card?.cardBody };
    case 'helpChatbotAnswer':
      return { avatar: 'neutral', title: author, html: markdownToHtml(line.card?.cardBody) };
    case 'helpRequestAnswer':
      return { avatar: 'teacher', title: author, text: line.message };
    case 'codeReview':
      return { avatar: 'idea', title: 'Code-Review', html: markdownToHtml(line.message) };
    default:
      return { avatar: 'neutral', title: author, text: line.message };
  }
});
</script>

<template>
  <ChatMessage :avatar="view.avatar" :end="view.end" :title="view.title" :subtitle="formatDate(line.createdAt)">
    <TeacherHtml v-if="view.html !== undefined" :html="view.html" />
    <template v-else>{{ view.text }}</template>
  </ChatMessage>
</template>
