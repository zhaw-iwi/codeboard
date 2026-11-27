<template>
  <v-app>
    <v-main>
      <router-view />

      <!-- Snackbar for feedback -->
      <v-snackbar v-model="show" :color="color" location="bottom right" :timeout="3000" prepend-icon="mdi-information">
        {{ message }}
        <template v-slot:actions>
          <v-btn icon="mdi-close" @click="show = false"></v-btn>
        </template>
      </v-snackbar>
    </v-main>
  </v-app>
</template>

<script setup>
import { useSnackbar } from '@/composables/useSnackbar';

const { show, message, color } = useSnackbar();
</script>
