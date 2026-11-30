<script setup>
import { ref, watch, nextTick } from 'vue';
import { useRunStore } from '@/stores/run';

const run = useRunStore();

const input = ref('');
const outputEl = ref(null);
const inputEl = ref(null);

const send = () => {
  run.sendInput(input.value);
  input.value = '';
};

watch(
  () => run.output,
  async () => {
    const el = outputEl.value;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
    await nextTick();
    if (atBottom) el.scrollTop = el.scrollHeight;
  },
);

watch(
  () => run.acceptsInput,
  async (acceptsInput) => {
    if (!acceptsInput) return;
    await nextTick();
    inputEl.value?.focus();
  },
);
</script>

<template>
  <v-sheet theme="dark" color="#1e1e1e" rounded="0" class="d-flex flex-column h-100">
    <v-progress-linear :active="run.isRunning" indeterminate color="primary" height="2" />

    <!-- Plain text, never HTML -->
    <div ref="outputEl" class="output flex-grow-1 overflow-y-auto pa-2">
      <template v-if="run.output">{{ run.output }}</template>
      <span v-else-if="!run.isRunning" class="text-medium-emphasis">This will display the output.</span>
    </div>

    <div class="px-2 pb-2">
      <v-text-field
        ref="inputEl"
        v-model="input"
        :disabled="!run.acceptsInput"
        placeholder="Input for your program (Enter to send)"
        prepend-inner-icon="mdi-chevron-right"
        class="terminal-input"
        autocomplete="off"
        hide-details
        @keydown.enter="send"
      />
    </div>
  </v-sheet>
</template>

<style scoped>
.output,
.terminal-input :deep(input) {
  font-family: 'Cascadia Mono', Consolas, Menlo, 'DejaVu Sans Mono', monospace;
  font-size: 0.875rem;
}

.output {
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.5;
}
</style>
