<script setup>
import { ideActions } from '@/config/ideActions';

const selected = defineModel({ type: Array, default: () => [] });
</script>

<template>
  <div>
    <div class="text-body-2 text-medium-emphasis">
      Disabled IDE actions (selected actions are disabled for users of the course)
    </div>
    <v-chip-group v-model="selected" selected-class="text-error" multiple column>
      <v-chip
        v-for="action in ideActions"
        :key="action.name"
        :value="action.name"
        v-tooltip="action.desc"
        variant="outlined"
        size="small"
        filter
      >
        {{ action.name }}
      </v-chip>
    </v-chip-group>
  </div>
</template>
