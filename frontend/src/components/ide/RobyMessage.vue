<script setup>
import { avatars } from '@/config/avatars';

defineProps({
  mood: { type: String, default: 'neutral' },
});
</script>

<template>
  <div class="d-flex align-start ga-3">
    <v-avatar :image="avatars[mood]" size="56" rounded="0" />
    <v-sheet border rounded="lg" class="flex-grow-1 pa-3 text-body-2 roby-text">
      <slot />
    </v-sheet>
  </div>
</template>

<style scoped>
.roby-text {
  white-space: pre-line;
}
</style>
