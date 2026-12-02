<script setup>
import { ref, computed, onMounted } from 'vue';
import { useIdeStore } from '@/stores/ide';
import { useChatStore } from '@/stores/chat';
import SidebarPanel from '@/components/ide/SidebarPanel.vue';
import ChatMessage from '@/components/ide/ChatMessage.vue';
import ChatLine from '@/components/ide/ChatLine.vue';
import HistoryList from '@/components/ide/HistoryList.vue';
import { aiLimitText } from '@/config/aiTexts';

const ide = useIdeStore();
const chat = useChatStore();

const loading = ref(false);
const error = ref('');
const notice = ref('');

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
const defaultLeft = computed(() => tips.value.filter((tip, index) => !sentIndexes.value.has(index)).length);
const isAiEnabled = computed(() => !ide.isActionHidden('ai-hints'));
const tipLimit = computed(() => ide.config.Help?.tipLimit || 5);
const remaining = computed(() => {
  if (!isAiEnabled.value) return defaultLeft.value;
  const leftInLimit = Math.max(0, tipLimit.value - chat.hints.length);
  return chat.limitReached ? Math.min(leftInLimit, defaultLeft.value) : leftInLimit;
});
const useAi = computed(() => isAiEnabled.value && !chat.limitReached);
const isLimitShown = computed(() => isAiEnabled.value && chat.limitReached && defaultLeft.value === 0);
const canAsk = computed(() => remaining.value > 0 && !isLimitShown.value);
const canRequest = computed(() => ide.project.userRole === 'user');

const hintsNewestFirst = computed(() => [...chat.hints].reverse());

const loadFailed = ref(false);

// Chat history; a failed load can be retried
const load = async () => {
  loadFailed.value = false;
  try {
    await chat.load();
  } catch {
    loadFailed.value = true;
  }
};

// Without an AI answer the next tip of codeboard.json
const requestAiHint = async () => {
  try {
    const data = await chat.requestAiHint();
    if (data && !data.line) notice.value = 'Es wurde kein relevanter Tipp für deine aktuelle Lösung gefunden!';
  } catch (err) {
    if (defaultLeft.value === 0) throw err;
    await chat.requestHint();
  }
};

const requestHint = async () => {
  loading.value = true;
  error.value = '';
  notice.value = '';
  try {
    if (useAi.value) await requestAiHint();
    else await chat.requestHint();
  } catch (err) {
    const status = err.response?.status;
    // All tips sent meanwhile: the history shows them; the AI limit is shown by Roby
    if (status === 409) await load();
    else if (status !== 429) error.value = 'Der Tipp konnte nicht abgerufen werden. Versuche es nochmals.';
  } finally {
    loading.value = false;
  }
};

onMounted(load);
</script>

<template>
  <SidebarPanel title="Tipps zur Aufgabe">
    <ChatMessage v-if="loadFailed" avatar="worried" error>
      Die Tipps konnten nicht geladen werden.
      <div class="mt-2">
        <v-btn variant="tonal" size="small" prepend-icon="mdi-refresh" @click="load">Erneut versuchen</v-btn>
      </div>
    </ChatMessage>
    <ChatMessage v-else-if="error" avatar="worried" error>{{ error }}</ChatMessage>
    <ChatMessage v-else-if="notice" avatar="worried">{{ notice }}</ChatMessage>
    <ChatMessage v-else-if="canRequest && isLimitShown" avatar="worried">{{ aiLimitText }}</ChatMessage>
    <ChatMessage v-else-if="remaining > 0 || !canRequest" avatar="neutral">
      Nutze diesen Tab, wenn du Schwierigkeiten hast, diese Aufgabe zu lösen. Drücke auf den grünen Knopf und lass dir
      Tipps zu dieser Aufgabe anzeigen.
    </ChatMessage>
    <ChatMessage v-else avatar="worried">Du hast alle verfügbaren Tipps für diese Aufgabe abgefragt.</ChatMessage>

    <HistoryList :items="hintsNewestFirst" older-label="Ältere Tipps">
      <template #default="{ item }"><ChatLine :line="item" /></template>
    </HistoryList>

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
        :disabled="!canAsk"
        @click="requestHint"
      >
        Tipp anfordern
      </v-btn>
    </template>
  </SidebarPanel>
</template>
