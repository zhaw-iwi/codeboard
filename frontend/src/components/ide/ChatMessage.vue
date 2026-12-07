<script setup>
import { avatars } from '@/config/avatars';

defineProps({
  avatar: { type: String, default: 'neutral' },
  title: { type: String, default: '' },
  // below the card, on the side of the message
  date: { type: String, default: '' },
  error: { type: Boolean, default: false },
  end: { type: Boolean, default: false },
});
</script>

<template>
  <div class="d-flex align-start ga-3" :class="{ 'flex-row-reverse': end }">
    <v-avatar :image="avatars[avatar]" size="56" rounded="0" />
    <div class="flex-grow-1">
      <v-sheet border rounded="lg" class="pa-3 text-body-2 message-text" :class="{ 'message-error': error }">
        <div v-if="title || $slots.title" class="mb-2">
          <slot name="title">
            <div class="font-weight-bold">{{ title }}</div>
          </slot>
        </div>
        <slot />
      </v-sheet>
      <div v-if="date" class="message-date mt-1 text-medium-emphasis" :class="end ? 'text-right' : 'text-left'">
        {{ date }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.message-text {
  white-space: pre-line;
}

.message-date {
  font-size: 0.7rem;
}

.message-error {
  --v-border-color: var(--v-theme-error);
  --v-border-opacity: 1;
  background-color: rgba(var(--v-theme-error), 0.08);
}
</style>
