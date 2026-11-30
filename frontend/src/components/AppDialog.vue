<script setup>
defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  icon: { type: String, required: true },
  color: { type: String, default: 'primary' },
  maxWidth: { type: [Number, String], default: 500 },
});
const open = defineModel({ type: Boolean });
</script>

<template>
  <v-dialog v-model="open" :max-width="maxWidth" persistent>
    <v-card rounded="xl" class="pa-3">
      <!-- Header -->
      <v-card-item>
        <template #prepend>
          <v-avatar :color="color" variant="tonal" size="48">
            <v-icon :icon="icon" />
          </v-avatar>
        </template>
        <v-card-title>{{ title }}</v-card-title>
        <v-card-subtitle v-if="subtitle" class="text-wrap">{{ subtitle }}</v-card-subtitle>
      </v-card-item>

      <slot />
    </v-card>
  </v-dialog>
</template>
