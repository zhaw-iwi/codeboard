<script setup>
import { ref, computed, watch } from 'vue';
import { useIdeStore } from '@/stores/ide';
import { useRunStore } from '@/stores/run';
import { useTestStore } from '@/stores/test';
import RobyMessage from '@/components/ide/RobyMessage.vue';

const props = defineProps({
  canSubmit: { type: Boolean, default: false },
});
const emit = defineEmits(['submit']);

const ide = useIdeStore();
const run = useRunStore();
const test = useTestStore();

const openPanels = ref([]);

const statuses = {
  pending: { icon: 'mdi-circle-outline', color: 'grey', label: 'Noch nicht überprüft' },
  running: { label: 'Wird überprüft …' },
  success: { icon: 'mdi-check-circle', color: 'success', label: 'Bestanden' },
  fail: { icon: 'mdi-close-circle', color: 'error', label: 'Nicht bestanden' },
  ignored: { icon: 'mdi-minus-circle-outline', color: 'grey', label: 'Nicht bewertet' },
  unreachable: { icon: 'mdi-cancel', color: 'grey', label: 'Nicht ausgeführt, ein vorheriger Test ist fehlgeschlagen' },
};
const doneStatuses = ['success', 'fail', 'ignored', 'unreachable'];

const rows = computed(() =>
  test.tests.map((config, index) => ({ ...config, status: 'pending', output: '', note: '', ...test.results[index] })),
);
const passedCount = computed(() => rows.value.filter((row) => row.status === 'success').length);
const isFinished = computed(() => ['passed', 'failed', 'compileError'].includes(test.status));
const showSubmit = computed(() => test.status === 'passed' && props.canSubmit);

const progress = computed(() => {
  const count = test.isRunning
    ? rows.value.filter((row) => doneStatuses.includes(row.status)).length
    : passedCount.value;
  return (count / rows.value.length) * 100;
});

const summary = computed(() => {
  if (test.isRunning) {
    const index = rows.value.findIndex((row) => row.status === 'running');
    return index === -1
      ? 'Dein Programm wird vorbereitet …'
      : `Test ${index + 1} von ${rows.value.length} wird überprüft …`;
  }
  return isFinished.value ? `${passedCount.value} von ${rows.value.length} Tests bestanden` : '';
});

const roby = computed(() => {
  switch (test.status) {
    case 'running':
      return { mood: 'neutral', text: 'Ich bearbeite nun deinen Code.' };
    case 'passed':
      return {
        mood: 'thumbUp',
        text: ide.config.Testing?.onSuccess || 'Super, dein Programm hat alle Tests bestanden!',
      };
    case 'failed':
      return {
        mood: 'worried',
        text: 'Dein Programm besteht noch nicht alle Tests. Bei den rot markierten Tests siehst du, was noch fehlt.',
      };
    case 'compileError':
      return {
        mood: 'worried',
        text: 'Dein Programm kompiliert nicht. Den Fehler findest du in der Ausgabe, die Zeile ist im Editor rot markiert.',
      };
    case 'error':
      return {
        mood: 'worried',
        text: 'Bei der Überprüfung ist ein Fehler aufgetreten. Bitte versuche es erneut. Wenn der Fehler bleibt, wende dich an deine Kursleitung.',
      };
    default:
      return {
        mood: 'neutral',
        text: 'Damit du deine Lösung abgeben kannst, muss dein Programm alle Tests bestehen.',
      };
  }
});

const lines = (value) => [value ?? []].flat().join('\n');

const ioBlocks = (row) =>
  [
    row.input?.length && { label: 'Input', text: lines(row.input) },
    { label: 'Erwartetes Verhalten', text: lines(row.expectedOutput) },
    ['success', 'fail', 'ignored'].includes(row.status) && {
      label: 'Effektives Verhalten',
      text: row.output,
      hint: row.compileError && 'Kompilierungsfehler, den Fehler findest du in der Ausgabe.',
    },
  ].filter(Boolean);

watch(
  () => test.status,
  (status) => {
    if (status === 'running') openPanels.value = [];
    if (['failed', 'compileError'].includes(status)) {
      openPanels.value = [rows.value.findIndex((row) => row.status === 'fail')];
    }
  },
);
</script>

<template>
  <div class="d-flex flex-column h-100">
    <!-- Title and progress -->
    <div class="pa-4 pb-3 border-b">
      <h2 class="text-h5">Überprüfe deine Lösung</h2>

      <template v-if="summary">
        <div class="text-body-2 mt-3 mb-1">{{ summary }}</div>
        <v-progress-linear
          :model-value="progress"
          :color="test.isRunning ? 'primary' : 'success'"
          :bg-color="isFinished ? 'error' : undefined"
          height="8"
          rounded
        />
      </template>
    </div>

    <!-- Feedback and tests -->
    <div class="d-flex flex-column ga-4 flex-grow-1 overflow-y-auto pa-4">
      <RobyMessage :mood="roby.mood">{{ roby.text }}</RobyMessage>

      <div>
        <div class="text-subtitle-2 text-medium-emphasis mb-2">Deine Lösung muss folgende Tests bestehen</div>

        <v-expansion-panels v-model="openPanels" multiple flat variant="accordion" class="border rounded-lg">
          <v-expansion-panel v-for="(row, index) in rows" :key="index" :value="index">
            <v-expansion-panel-title>
              <div class="d-flex align-center ga-3 overflow-hidden">
                <v-progress-circular
                  v-if="row.status === 'running'"
                  indeterminate
                  size="22"
                  width="2"
                  color="primary"
                  class="flex-shrink-0"
                />
                <v-icon
                  v-else
                  :icon="statuses[row.status].icon"
                  :color="statuses[row.status].color"
                  class="flex-shrink-0"
                />
                <div class="overflow-hidden">
                  <div class="text-body-1 text-truncate" :title="row.name">{{ row.name }}</div>
                  <div class="text-caption text-medium-emphasis">{{ statuses[row.status].label }}</div>
                </div>
              </div>
            </v-expansion-panel-title>

            <v-expansion-panel-text>
              <RobyMessage v-if="row.note" :mood="row.status === 'success' ? 'thumbUp' : 'worried'" class="mb-4">
                {{ row.note }}
              </RobyMessage>

              <div v-for="block in ioBlocks(row)" :key="block.label" class="mb-3">
                <div class="text-caption text-medium-emphasis mb-1">{{ block.label }}</div>
                <v-sheet color="surface-light" rounded class="io-text pa-2">
                  <template v-if="block.text">{{ block.text }}</template>
                  <span v-else-if="block.hint" class="text-error">{{ block.hint }}</span>
                  <span v-else class="text-disabled">(keine Ausgabe)</span>
                </v-sheet>
              </div>
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>
      </div>
    </div>

    <!-- Actions -->
    <div class="d-flex flex-column ga-2 pa-3 border-t">
      <v-btn
        v-if="showSubmit"
        block
        color="primary"
        variant="flat"
        prepend-icon="mdi-send"
        :disabled="run.isRunning"
        @click="emit('submit')"
      >
        Submit
      </v-btn>
      <v-btn
        block
        color="success"
        :variant="showSubmit ? 'tonal' : 'flat'"
        prepend-icon="mdi-check-all"
        :loading="test.isRunning"
        :disabled="run.isRunning"
        @click="test.start"
      >
        {{ test.status === 'idle' ? 'Lösung überprüfen' : 'Lösung erneut überprüfen' }}
      </v-btn>
    </div>
  </div>
</template>

<style scoped>
.io-text {
  font-family: 'Cascadia Mono', Consolas, Menlo, 'DejaVu Sans Mono', monospace;
  font-size: 0.875rem;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 240px;
  overflow-y: auto;
}
</style>
