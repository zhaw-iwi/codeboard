<script setup>
defineProps({
  title: { type: String, default: null },
  addText: { type: String, default: null },
  addIcon: { type: String, default: 'mdi-plus' },
  searchable: { type: Boolean, default: true },
  searchPlaceholder: { type: String, default: 'Search by name or ID' },
});

const emit = defineEmits(['add']);
const search = defineModel('search', { type: String });
</script>

<template>
  <v-toolbar flat extension-height="56">
    <slot name="prepend" />
    <v-toolbar-title>{{ title }}</v-toolbar-title>
    <v-btn v-if="addText" :prepend-icon="addIcon" :text="addText" class="me-2" @click="emit('add')" border />

    <template v-if="searchable" #extension>
      <v-text-field
        v-model="search"
        :placeholder="searchPlaceholder"
        prepend-inner-icon="mdi-magnify"
        class="ms-5 me-2"
        variant="outlined"
        hide-details
        clearable
      />
    </template>
  </v-toolbar>
</template>
