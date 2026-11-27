<script setup>
import { useRoute } from 'vue-router';

const route = useRoute();
</script>

<template>
  <v-container>
    <v-alert type="info" variant="tonal">The page "{{ route.name }}" is not ported to Vue yet.</v-alert>
  </v-container>
</template>
