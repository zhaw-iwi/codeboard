<script setup>
import { ref, computed, watch, nextTick, onMounted } from 'vue';
import Prism from 'prismjs';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-python';
import 'prismjs/plugins/line-numbers/prism-line-numbers';
import 'prismjs/themes/prism.css';
import 'prismjs/plugins/line-numbers/prism-line-numbers.css';
import { sanitize } from '@/config/sanitize';

const props = defineProps({
  html: { type: String, default: '' },
});

const container = ref(null);
const content = computed(() => sanitize(props.html));

// Code blocks with class="language-java" etc.
const highlight = async () => {
  await nextTick();
  if (container.value) Prism.highlightAllUnder(container.value);
};

onMounted(highlight);
watch(content, highlight);
</script>

<template>
  <div ref="container" class="teacher-html" v-html="content" />
</template>

<style scoped>
/* Vuetify resets the browser styles of plain HTML */
.teacher-html {
  line-height: 1.6;
  overflow-wrap: break-word;
  white-space: normal;
}

.teacher-html :deep(h1) {
  font-size: 1.5rem;
}

.teacher-html :deep(h2) {
  font-size: 1.3rem;
}

.teacher-html :deep(h3) {
  font-size: 1.15rem;
}

.teacher-html :deep(:is(h1, h2, h3, h4, h5, h6)) {
  font-weight: 500;
  margin: 1em 0 0.5em;
}

.teacher-html :deep(:is(h1, h2, h3, h4, h5, h6):first-child) {
  margin-top: 0;
}

.teacher-html :deep(:is(p, ul, ol, pre, table, blockquote)) {
  margin-bottom: 0.75em;
}

.teacher-html :deep(> :last-child) {
  margin-bottom: 0;
}

.teacher-html :deep(ul) {
  list-style: disc;
  padding-left: 1.5em;
}

.teacher-html :deep(ol) {
  list-style: decimal;
  padding-left: 1.5em;
}

.teacher-html :deep(img) {
  max-width: 100%;
  height: auto;
}

.teacher-html :deep(table) {
  border-collapse: collapse;
}

.teacher-html :deep(:is(th, td)) {
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  padding: 0.25em 0.5em;
}

.teacher-html :deep(:not(pre) > code) {
  background: rgb(var(--v-theme-surface-light));
  border-radius: 4px;
  padding: 0 0.25em;
}

.teacher-html :deep(a) {
  color: rgb(var(--v-theme-primary));
}

.teacher-html :deep(blockquote) {
  border-left: 4px solid rgba(var(--v-border-color), var(--v-border-opacity));
  padding-left: 1em;
}
</style>
