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

const text = ref('');
const pending = ref('');
// lecturer, ai or answer
const loading = ref(null);
const error = ref('');

const isUser = computed(() => ide.project.userRole === 'user');
const isHelpRequest = computed(() => ide.project.userRole === 'help');
const canAskLecturer = computed(() => !ide.isActionHidden('lecturer-qa'));
const canAskAi = computed(() => !ide.isActionHidden('ai-qa'));
const isLimitShown = computed(() => isUser.value && canAskAi.value && chat.limitReached);
const hasText = computed(() => text.value.trim() !== '');

// A question with its answers: by help request or by the reference of a chatbot question
const conversations = computed(() => {
  const groups = new Map();
  for (const line of chat.questions) {
    const key = line.subjectId > 0 ? `request-${line.subjectId}` : (line.card?.cardReference ?? `line-${line.id}`);
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  return [...groups.values()].sort((a, b) => b.at(-1).id - a.at(-1).id);
});

const send = async (action) => {
  const message = text.value.trim();
  loading.value = action;
  pending.value = message;
  error.value = '';
  try {
    if (action === 'ai') await chat.askAi(message);
    else if (action === 'lecturer') await chat.askLecturer(message);
    else await chat.answer(message);
    text.value = '';
  } catch (err) {
    // The reached limit is shown by Roby
    const isLimit = err.response?.status === 429;
    if (!isLimit) {
      error.value =
        action === 'answer'
          ? 'Die Antwort konnte nicht gesendet werden. Versuche es nochmals.'
          : 'Deine Frage konnte nicht gesendet werden. Versuche es nochmals.';
    }
  } finally {
    loading.value = null;
  }
};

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

onMounted(load);
</script>

<template>
  <SidebarPanel title="Fragen zur Aufgabe">
    <ChatMessage v-if="loadFailed" avatar="worried" error>
      Die Fragen konnten nicht geladen werden.
      <div class="mt-2">
        <v-btn variant="tonal" size="small" prepend-icon="mdi-refresh" @click="load">Erneut versuchen</v-btn>
      </div>
    </ChatMessage>
    <ChatMessage v-else-if="error" avatar="worried" error>{{ error }}</ChatMessage>
    <ChatMessage v-else-if="isLimitShown" avatar="worried">{{ aiLimitText }}</ChatMessage>
    <ChatMessage v-else-if="isUser && !canAskLecturer" avatar="neutral">
      Hier kannst du Fragen an den AI-Assistenten stellen. Er hilft dir bei allgemeinen Fragen und beim Verständnis der
      Aufgabe.
    </ChatMessage>
    <ChatMessage v-else-if="isUser" avatar="neutral">
      Nutze die Chat-Funktion, falls dir die anderen Helper-Systeme nicht weiterhelfen. Falls du eine Frage an die
      Dozierenden stellst, erhältst du eine E-Mail, sobald deine Frage beantwortet wurde.
    </ChatMessage>

    <!-- Newest question first, Roby answers while loading -->
    <template v-if="loading === 'ai'">
      <ChatMessage avatar="student" end title="Frage an den AI-Assistenten">{{ pending }}</ChatMessage>
      <ChatMessage avatar="neutral">Deine Frage wird geprüft. Ich melde mich gleich...</ChatMessage>
    </template>
    <HistoryList :items="conversations" older-label="Ältere Fragen und Antworten" :item-key="(lines) => lines[0].id">
      <template #default="{ item, older }">
        <v-divider v-if="older" />
        <ChatLine v-for="line in item" :key="line.id" :line="line" />
      </template>
    </HistoryList>

    <p v-if="!conversations.length && !isUser && !loadFailed" class="text-body-2 text-medium-emphasis">
      Noch keine Fragen.
    </p>

    <template v-if="isUser && (canAskLecturer || canAskAi)" #footer>
      <v-textarea
        v-model="text"
        label="Erfasse hier deine Frage"
        rows="3"
        max-rows="8"
        auto-grow
        counter="2000"
        maxlength="2000"
        :disabled="!!loading"
      />
      <div class="d-flex flex-wrap ga-2">
        <v-btn
          v-if="canAskLecturer"
          variant="tonal"
          prepend-icon="mdi-account-tie-outline"
          class="flex-grow-1"
          :loading="loading === 'lecturer'"
          :disabled="!hasText || !!loading"
          @click="send('lecturer')"
        >
          Dozierende fragen
        </v-btn>
        <v-btn
          v-if="canAskAi"
          color="primary"
          variant="flat"
          prepend-icon="mdi-robot-outline"
          class="flex-grow-1"
          :loading="loading === 'ai'"
          :disabled="!hasText || !!loading || chat.limitReached"
          @click="send('ai')"
        >
          AI-Assistent fragen
        </v-btn>
      </div>
    </template>
    <template v-else-if="isHelpRequest" #footer>
      <v-textarea
        v-model="text"
        label="Deine Antwort"
        rows="3"
        max-rows="8"
        auto-grow
        :disabled="!!loading"
        hide-details
      />
      <v-btn
        block
        color="primary"
        variant="flat"
        prepend-icon="mdi-send-outline"
        :loading="loading === 'answer'"
        :disabled="!hasText"
        @click="send('answer')"
      >
        Antwort senden
      </v-btn>
    </template>
  </SidebarPanel>
</template>
