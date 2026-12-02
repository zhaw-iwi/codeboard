<script setup>
defineProps({
  maxHeight: { type: String, default: '240px' },
});
</script>

<template>
  <v-sheet color="surface-light" rounded class="code-block pa-2" :style="{ maxHeight }">
    <slot />
  </v-sheet>
</template>

<style scoped>
.code-block {
  font-family: 'Cascadia Mono', Consolas, Menlo, 'DejaVu Sans Mono', monospace;
  font-size: 0.875rem;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-y: auto;
}
</style>
