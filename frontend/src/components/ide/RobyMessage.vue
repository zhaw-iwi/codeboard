<script setup>
import { avatars } from '@/config/avatars';

defineProps({
  mood: { type: String, default: 'neutral' },
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  error: { type: Boolean, default: false },
});
</script>

<template>
  <div class="d-flex align-start ga-3">
    <v-avatar :image="avatars[mood]" size="56" rounded="0" />
    <v-sheet border rounded="lg" class="flex-grow-1 pa-3 text-body-2 roby-text" :class="{ 'roby-error': error }">
      <div v-if="title || subtitle || $slots.title" class="mb-2">
        <slot name="title">
          <div class="font-weight-medium">{{ title }}</div>
        </slot>
        <div v-if="subtitle" class="text-caption text-medium-emphasis">{{ subtitle }}</div>
      </div>
      <slot />
    </v-sheet>
  </div>
</template>

<style scoped>
.roby-text {
  white-space: pre-line;
}

.roby-error {
  --v-border-color: var(--v-theme-error);
  --v-border-opacity: 1;
  background-color: rgba(var(--v-theme-error), 0.08);
}
</style>
