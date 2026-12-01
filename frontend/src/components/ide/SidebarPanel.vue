<script setup>
defineProps({
  title: { type: String, required: true },
});
</script>

<template>
  <div class="d-flex flex-column h-100">
    <div class="pa-4 pb-3 border-b">
      <h2 class="text-h5">{{ title }}</h2>
      <slot name="header" />
    </div>

    <div class="d-flex flex-column ga-4 flex-grow-1 overflow-y-auto pa-4">
      <slot />
    </div>

    <!-- Actions stay visible -->
    <div v-if="$slots.footer" class="d-flex flex-column ga-2 pa-3 border-t">
      <slot name="footer" />
    </div>
  </div>
</template>
