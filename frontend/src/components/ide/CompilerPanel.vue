<script setup>
import { computed, watch } from 'vue';
import { useIdeStore } from '@/stores/ide';
import { useRunStore } from '@/stores/run';
import SidebarPanel from '@/components/ide/SidebarPanel.vue';
import ChatMessage from '@/components/ide/ChatMessage.vue';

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
  if (!compilation) return { mood: 'neutral', text: texts.info };
  if (compilation.changed) return { mood: 'neutral', text: texts.changed };
  return compilation.error ? { mood: 'worried', text: texts.error } : { mood: 'thumbUp', text: texts.success };
});

const explanationMoods = { loading: 'neutral', done: 'idea', limit: 'worried', error: 'worried' };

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
    <ChatMessage :mood="roby.mood">{{ roby.text }}</ChatMessage>

    <!-- The error with its explanation, outdated after an edit -->
    <ChatMessage
      v-if="run.compilation?.error"
      :mood="explanationMoods[run.compilation.explanationStatus] ?? 'neutral'"
      :title="run.compilation.explanationStatus === 'done' ? 'Erklärung' : ''"
      :class="{ 'opacity-50': run.compilation.changed }"
    >
      <div v-if="run.compilation.explanationStatus" class="mb-3">
        <template v-if="run.compilation.explanationStatus === 'loading'">
          Die Erklärung für den Fehler wird geladen...
          <v-progress-linear indeterminate color="primary" class="mt-2" />
        </template>
        <template v-else-if="run.compilation.explanationStatus === 'done'">{{ run.compilation.explanation }}</template>
        <template v-else-if="run.compilation.explanationStatus === 'limit'">
          Du hast dein Limit für Anfragen an den AI-Assistenten erreicht. Du kannst diesen Service ab nächster Woche
          wieder nutzen.
        </template>
        <span v-else class="text-error">Die Erklärung konnte nicht geladen werden.</span>
      </div>
      <v-sheet color="surface-light" rounded class="compiler-output pa-2">{{ run.compilation.output }}</v-sheet>
      <div class="text-caption text-medium-emphasis mt-1">Die Zeilen mit Fehlern sind im Editor rot markiert.</div>
    </ChatMessage>
  </SidebarPanel>
</template>

<style scoped>
.compiler-output {
  font-family: 'Cascadia Mono', Consolas, Menlo, 'DejaVu Sans Mono', monospace;
  font-size: 0.875rem;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 400px;
  overflow-y: auto;
}
</style>
