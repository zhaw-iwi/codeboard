<script setup>
import { computed } from 'vue';
import ChatMessage from '@/components/ide/ChatMessage.vue';
import TeacherHtml from '@/components/ide/TeacherHtml.vue';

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

// Avatar, side and title by type; only tips of codeboard.json are HTML
const view = computed(() => {
  const { line } = props;
  const author = line.author?.name || line.author?.username;
  switch (line.type) {
    case 'hint':
      return { mood: 'idea', title: line.card?.cardHeader ?? 'Tipp', html: line.card?.cardBody };
    case 'hintChatbot':
      return { mood: 'idea', title: 'AI-Tipp', text: line.card?.cardBody };
    case 'helpRequest':
      return { mood: 'student', end: true, title: 'Frage an die Dozierenden', text: line.card?.cardBody };
    case 'helpChatbot':
      return { mood: 'student', end: true, title: 'Frage an den AI-Assistenten', text: line.card?.cardBody };
    case 'helpChatbotAnswer':
      return { mood: 'neutral', title: author, text: line.card?.cardBody };
    case 'helpRequestAnswer':
      return { mood: 'teacher', title: author, text: line.message };
    case 'codeReview':
      return { mood: 'idea', title: 'Code-Review', text: line.message };
    default:
      return { mood: 'neutral', title: author, text: line.message };
  }
});
</script>

<template>
  <ChatMessage :mood="view.mood" :end="view.end" :title="view.title" :subtitle="formatDate(line.createdAt)">
    <TeacherHtml v-if="view.html !== undefined" :html="view.html" />
    <template v-else>{{ view.text }}</template>
  </ChatMessage>
</template>
