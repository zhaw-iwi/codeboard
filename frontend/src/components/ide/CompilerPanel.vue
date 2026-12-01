<script setup>
import { computed } from 'vue';
import { useIdeStore } from '@/stores/ide';
import { useRunStore } from '@/stores/run';
import SidebarPanel from '@/components/ide/SidebarPanel.vue';
import RobyMessage from '@/components/ide/RobyMessage.vue';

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

const errorLabel = computed(() =>
  ide.project.language.startsWith('Python') ? 'Fehlermeldung' : 'Kompilierungsfehler',
);
</script>

<template>
  <SidebarPanel title="Compiler-Meldungen">
    <RobyMessage :mood="roby.mood">{{ roby.text }}</RobyMessage>

    <!-- Outdated after an edit -->
    <div v-if="run.compilation?.error" :class="{ 'opacity-50': run.compilation.changed }">
      <div class="text-subtitle-2 mb-1">{{ errorLabel }}</div>
      <v-sheet color="surface-light" rounded class="compiler-output pa-2">{{ run.compilation.output }}</v-sheet>
      <div class="text-caption text-medium-emphasis mt-1">Die Zeilen mit Fehlern sind im Editor rot markiert.</div>
    </div>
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
