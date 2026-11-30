<script setup>
import { computed } from 'vue';

const props = defineProps({
  items: { type: Array, required: true },
  lastTitle: { type: String, required: true },
  countTitle: { type: String, required: true },
});

const headers = computed(() => [
  { title: 'Username', key: '_id' },
  { title: props.lastTitle, key: 'lastDate' },
  { title: props.countTitle, key: 'countProjectAccess', align: 'end' },
]);

const formatDateTime = (date) => new Date(date).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<template>
  <v-data-table
    :headers="headers"
    :items="items"
    :items-per-page="10"
    :sort-by="[{ key: '_id', order: 'asc' }]"
    density="compact"
  >
    <template #item._id="{ value }">
      <router-link :to="`/users/${value}`">{{ value }}</router-link>
    </template>
    <template #item.lastDate="{ value }">{{ formatDateTime(value) }}</template>
  </v-data-table>
</template>
