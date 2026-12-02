<script setup>
import { ref, computed } from 'vue';

const props = defineProps({
  items: { type: Array, required: true },
  olderLabel: { type: String, required: true },
  itemKey: { type: Function, default: (item) => item.id },
});

const showOlder = ref(false);
const older = computed(() => props.items.slice(1));
</script>

<template>
  <slot v-if="items.length" :item="items[0]" :older="false" />

  <template v-if="older.length">
    <v-btn
      variant="text"
      :prepend-icon="showOlder ? 'mdi-chevron-up' : 'mdi-chevron-down'"
      class="text-none align-self-start"
      @click="showOlder = !showOlder"
    >
      {{ olderLabel }} ({{ older.length }})
    </v-btn>
    <template v-if="showOlder">
      <template v-for="item in older" :key="itemKey(item)">
        <slot :item="item" :older="true" />
      </template>
    </template>
  </template>
</template>
