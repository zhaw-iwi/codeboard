<script setup>
defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  icon: { type: String, default: '' },
  image: { type: String, default: '' },
  color: { type: String, default: 'primary' },
  maxWidth: { type: [Number, String], default: 500 },
  closeLabel: { type: String, default: '' },
});
const open = defineModel({ type: Boolean });
</script>

<template>
  <v-dialog v-model="open" :max-width="maxWidth" persistent>
    <v-card rounded="xl" class="pa-3">
      <!-- Header -->
      <v-card-item>
        <template #prepend>
          <v-avatar v-if="image" :image="image" size="64" rounded="0" />
          <v-avatar v-else :color="color" variant="tonal" size="48">
            <v-icon :icon="icon" />
          </v-avatar>
        </template>
        <v-card-title>{{ title }}</v-card-title>
        <v-card-subtitle v-if="subtitle" class="text-wrap">{{ subtitle }}</v-card-subtitle>
        <template v-if="closeLabel" #append>
          <v-btn icon="mdi-close" variant="text" :aria-label="closeLabel" @click="open = false" />
        </template>
      </v-card-item>

      <slot />
    </v-card>
  </v-dialog>
</template>
