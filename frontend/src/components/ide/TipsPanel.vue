<script setup>
import { ref, computed, onMounted } from 'vue';
import { useIdeStore } from '@/stores/ide';
import { useChatStore } from '@/stores/chat';
import SidebarPanel from '@/components/ide/SidebarPanel.vue';
import ChatMessage from '@/components/ide/ChatMessage.vue';
import ChatLine from '@/components/ide/ChatLine.vue';

const ide = useIdeStore();
const chat = useChatStore();

const loading = ref(false);
const error = ref('');
const showOlder = ref(false);

const tips = computed(() => [].concat(ide.config.Help?.tips ?? []));

const sentIndexes = computed(
  () =>
    new Set(
      chat.hints
        .filter((line) => line.type === 'hint')
        .map(({ card }) =>
          Number.isInteger(card?.tipIndex)
            ? card.tipIndex
            : tips.value.findIndex((tip) => tip.name === card?.cardHeader),
        ),
    ),
);
const remaining = computed(() => tips.value.filter((tip, index) => !sentIndexes.value.has(index)).length);
const canRequest = computed(() => ide.project.userRole === 'user');

const newest = computed(() => chat.hints.at(-1));
const older = computed(() => chat.hints.slice(0, -1).reverse());

const loadTips = async () => {
  try {
    await chat.load();
  } catch {
    error.value = 'Die Tipps konnten nicht geladen werden. Versuche es nochmals.';
  }
};

const requestHint = async () => {
  loading.value = true;
  error.value = '';
  try {
    await chat.requestHint();
  } catch (err) {
    // All tips sent meanwhile: the history shows them
    if (err.response?.status === 409) await loadTips();
    else error.value = 'Der Tipp konnte nicht abgerufen werden. Versuche es nochmals.';
  } finally {
    loading.value = false;
  }
};

onMounted(loadTips);
</script>

<template>
  <SidebarPanel title="Tipps zur Aufgabe">
    <ChatMessage v-if="error" mood="worried" error>{{ error }}</ChatMessage>
    <ChatMessage v-else-if="remaining > 0 || !canRequest" mood="neutral">
      Nutze diesen Tab, wenn du Schwierigkeiten hast, diese Aufgabe zu lösen. Drücke auf den grünen Knopf und lass dir
      Tipps zu dieser Aufgabe anzeigen.
    </ChatMessage>
    <ChatMessage v-else mood="worried">Du hast alle verfügbaren Tipps für diese Aufgabe abgefragt.</ChatMessage>

    <!-- Newest tip first -->
    <ChatLine v-if="newest" :line="newest" />

    <template v-if="older.length">
      <v-btn
        variant="text"
        :prepend-icon="showOlder ? 'mdi-chevron-up' : 'mdi-chevron-down'"
        class="text-none align-self-start"
        @click="showOlder = !showOlder"
      >
        Ältere Tipps ({{ older.length }})
      </v-btn>
      <template v-if="showOlder">
        <ChatLine v-for="line in older" :key="line.id" :line="line" />
      </template>
    </template>

    <template v-if="canRequest" #footer>
      <div v-if="remaining > 0" class="text-body-2 text-center">
        Du hast aktuell noch <strong>{{ remaining }} {{ remaining === 1 ? 'Tipp' : 'Tipps' }}</strong> zur Verfügung.
      </div>
      <v-btn
        block
        color="success"
        variant="flat"
        prepend-icon="mdi-lightbulb-on-outline"
        :loading="loading"
        :disabled="remaining === 0"
        @click="requestHint"
      >
        Tipp anfordern
      </v-btn>
    </template>
  </SidebarPanel>
</template>
