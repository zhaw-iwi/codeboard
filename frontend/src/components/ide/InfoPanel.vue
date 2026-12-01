<script setup>
import { computed } from 'vue';
import SidebarPanel from '@/components/ide/SidebarPanel.vue';
import RobyMessage from '@/components/ide/RobyMessage.vue';

const props = defineProps({
  tabs: { type: Array, required: true },
});
const emit = defineEmits(['open']);

const texts = {
  test: 'Hier kannst du deine Lösung testen. Dabei wird das effektive Verhalten deines Programms überprüft.',
  compiler:
    "Hier findest du Erklärungen zu den Fehlern im Code. Wenn du den Code via 'Run-Button' ausführst, wird dieser Tab bei vorhandenen Fehlern automatisch aufgerufen.",
  tips: 'Hier kannst du Hinweise zur finalen Lösung anfragen.',
  sampleSolution: 'Hier findest du die Musterlösung, sobald du die Aufgabe erfolgreich gelöst hast.',
};

// Only helper systems the student can open
const helpers = computed(() => props.tabs.filter((tab) => texts[tab.slug]));
</script>

<template>
  <SidebarPanel title="Erklärung der Helper-Systeme">
    <p class="text-body-2">
      In diesem Tab werden dir die einzelnen Helper-Systeme der rechten Navigationsleiste erläutert.
    </p>

    <RobyMessage v-for="helper in helpers" :key="helper.slug" mood="idea">
      <template #title>
        <v-btn
          :prepend-icon="helper.icon"
          variant="text"
          density="compact"
          class="text-none font-weight-medium px-1"
          @click="emit('open', helper.slug)"
        >
          {{ helper.title }}
        </v-btn>
      </template>
      {{ texts[helper.slug] }}
    </RobyMessage>
  </SidebarPanel>
</template>
