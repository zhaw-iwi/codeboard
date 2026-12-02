<script setup>
import { computed, watch } from 'vue';
import { useIdeStore } from '@/stores/ide';
import { useRunStore } from '@/stores/run';
import SidebarPanel from '@/components/ide/SidebarPanel.vue';
import ChatMessage from '@/components/ide/ChatMessage.vue';
import CodeBlock from '@/components/ide/CodeBlock.vue';
import TeacherHtml from '@/components/ide/TeacherHtml.vue';
import { markdownToHtml } from '@/config/markdown';
import { aiLimitText } from '@/config/aiTexts';

const ide = useIdeStore();
const run = useRunStore();

const texts = {
  info: 'Nutze diesen Tab, um dir Fehler erklären zu lassen. Wenn du das Programm ausführst und dieses Fehler beinhaltet, wird automatisch in diesen Tab gewechselt.',
  error: 'Pass auf! Dein Code weist einen Fehler auf.',
  success:
    'Super, dein Programm lässt sich ohne Fehler ausführen. Prüfe mit dem Test, ob dein Programm auch die richtigen Ausgaben macht.',
  changed:
    'Wie es scheint hast du Änderungen im Code vorgenommen. Bitte führe den Code erneut aus, oder teste das Programm, um diese zu überprüfen.',
};

const roby = computed(() => {
  const compilation = run.compilation;
  if (!compilation) return { avatar: 'neutral', text: texts.info };
  if (compilation.changed) return { avatar: 'neutral', text: texts.changed };
  return compilation.error ? { avatar: 'worried', text: texts.error } : { avatar: 'thumbUp', text: texts.success };
});

const explanationAvatars = { loading: 'neutral', done: 'idea', limit: 'worried', error: 'worried' };

// Errors of a test are explained once the tab is opened
const canExplain = computed(() => ide.project.userRole === 'user' && !ide.isActionHidden('ai-compiler'));
watch(
  () => run.compilation,
  () => {
    if (canExplain.value) run.explainCompilation();
  },
  { immediate: true },
);
</script>

<template>
  <SidebarPanel title="Compiler-Meldungen">
    <ChatMessage :avatar="roby.avatar">{{ roby.text }}</ChatMessage>

    <!-- The error with its explanation, outdated after an edit -->
    <ChatMessage
      v-if="run.compilation?.error"
      :avatar="explanationAvatars[run.compilation.explanationStatus] ?? 'neutral'"
      :title="run.compilation.explanationStatus === 'done' ? 'Erklärung' : ''"
      :class="{ 'opacity-50': run.compilation.changed }"
    >
      <div v-if="run.compilation.explanationStatus" class="mb-3">
        <template v-if="run.compilation.explanationStatus === 'loading'">
          Die Erklärung für den Fehler wird geladen...
          <v-progress-linear indeterminate color="primary" class="mt-2" />
        </template>
        <TeacherHtml
          v-else-if="run.compilation.explanationStatus === 'done'"
          :html="markdownToHtml(run.compilation.explanation)"
        />
        <template v-else-if="run.compilation.explanationStatus === 'limit'">{{ aiLimitText }}</template>
        <span v-else class="text-error">Die Erklärung konnte nicht geladen werden.</span>
      </div>
      <CodeBlock max-height="400px">{{ run.compilation.output }}</CodeBlock>
      <div class="text-caption text-medium-emphasis mt-1">Die Zeilen mit Fehlern sind im Editor rot markiert.</div>
    </ChatMessage>
  </SidebarPanel>
</template>
