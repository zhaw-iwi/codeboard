<script setup>
import { computed } from 'vue';
import SidebarPanel from '@/components/ide/SidebarPanel.vue';
import ChatMessage from '@/components/ide/ChatMessage.vue';

const props = defineProps({
  tabs: { type: Array, required: true },
});
const emit = defineEmits(['open']);

const texts = {
  test: 'Hier kannst du deine Lösung testen. Dabei wird das effektive Verhalten deines Programms überprüft.',
  explanation:
    'Hier findest du Erklärungen zu deinem geschriebenen Code. Markiere den Code im Editor, den du genauer erklärt haben willst.',
  compiler:
    "Hier findest du Erklärungen zu den Fehlern im Code. Wenn du den Code via 'Run-Button' ausführst, wird dieser Tab bei vorhandenen Fehlern automatisch aufgerufen.",
  tips: 'Hier kannst du Hinweise zur finalen Lösung anfragen.',
  questions:
    'Hier hilft dir ein AI-Assistent bei allgemeinen Fragen oder beim Verständnis. Falls du mit der Aufgabe gar nicht mehr weiterkommst, kannst du auch Fragen an Dozierende stellen.',
  codeReview:
    'Hier findest du deine Code-Reviews. Das Review startet automatisch, nachdem du eine Lösung abgegeben hast, die alle Tests besteht.',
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

    <ChatMessage v-for="helper in helpers" :key="helper.slug" avatar="idea">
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
    </ChatMessage>
  </SidebarPanel>
</template>
