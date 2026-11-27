<script setup>
const search = defineModel('search');
const sortBy = defineModel('sortBy');
</script>

<template>
  <div class="d-flex align-center flex-wrap ga-4 mb-4">
    <span class="text-body-2 text-medium-emphasis">Sort by</span>
    <v-chip-group v-model="sortBy" selected-class="text-primary">
      <v-chip value="name" variant="outlined" filter>Name</v-chip>
      <v-chip value="createdAt" variant="outlined" filter>Newest</v-chip>
    </v-chip-group>
    <v-spacer />
    <v-text-field
      v-model="search"
      placeholder="Search by name or ID"
      prepend-inner-icon="mdi-magnify"
      max-width="300"
      hide-details
      clearable
    />
  </div>
</template>
