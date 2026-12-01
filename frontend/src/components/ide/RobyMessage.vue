<script setup>
import { avatars } from '@/config/avatars';

defineProps({
  mood: { type: String, default: 'neutral' },
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
});
</script>

<template>
  <div class="d-flex align-start ga-3">
    <v-avatar :image="avatars[mood]" size="56" rounded="0" />
    <v-sheet border rounded="lg" class="flex-grow-1 pa-3 text-body-2 roby-text">
      <div v-if="title || subtitle || $slots.title" class="d-flex flex-wrap align-baseline column-gap-2 mb-1">
        <slot name="title">
          <span class="font-weight-medium">{{ title }}</span>
        </slot>
        <span v-if="subtitle" class="text-caption text-medium-emphasis">{{ subtitle }}</span>
      </div>
      <slot />
    </v-sheet>
  </div>
</template>

<style scoped>
.roby-text {
  white-space: pre-line;
}
</style>
