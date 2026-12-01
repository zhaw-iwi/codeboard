<script setup>
import { ref, computed, onMounted } from 'vue';
import { useIdeStore } from '@/stores/ide';
import { useChatStore } from '@/stores/chat';
import SidebarPanel from '@/components/ide/SidebarPanel.vue';
import ChatMessage from '@/components/ide/ChatMessage.vue';
import ChatLine from '@/components/ide/ChatLine.vue';

const ide = useIdeStore();
const chat = useChatStore();

const error = ref('');
const notice = ref('');
const showOlder = ref(false);

const isUser = computed(() => ide.project.userRole === 'user');
const canRequest = computed(() => isUser.value && ide.project.projectCompleted && !ide.project.lastSubmissionHasReview);
const newest = computed(() => chat.reviews.at(-1));
const older = computed(() => chat.reviews.slice(0, -1).reverse());

const requestReview = async () => {
  error.value = '';
  notice.value = '';
  try {
    await chat.requestCodeReview();
  } catch (err) {
    const status = err.response?.status;
    // The reached limit is shown by Roby
    if (status === 403)
      notice.value = 'Ein Code-Review gibt es einmal für deine letzte Abgabe, die alle Tests besteht.';
    else if (status !== 429) error.value = 'Das Code-Review konnte nicht geladen werden. Versuche es nochmals.';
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
  <SidebarPanel title="Code-Review">
    <ChatMessage v-if="loadFailed" mood="worried" error>
      Die Code-Reviews konnten nicht geladen werden.
      <div class="mt-2">
        <v-btn variant="tonal" size="small" prepend-icon="mdi-refresh" @click="load">Erneut versuchen</v-btn>
      </div>
    </ChatMessage>
    <ChatMessage v-else-if="error" mood="worried" error>{{ error }}</ChatMessage>
    <ChatMessage v-else-if="notice" mood="worried">{{ notice }}</ChatMessage>
    <ChatMessage v-else-if="canRequest && chat.limitReached" mood="worried">
      Du hast dein Limit für Anfragen an den AI-Assistenten erreicht. Du kannst diesen Service ab nächster Woche wieder
      nutzen.
    </ChatMessage>
    <ChatMessage v-else-if="isUser" mood="neutral">
      Gratulation zum erfolgreichen Abschluss dieser Aufgabe. Du kannst deinen Code gerne erneut submitten, um ein neues
      Code-Review zu erhalten. Du findest untenstehend das Code-Review deiner letzten Submission.
    </ChatMessage>

    <ChatLine v-if="newest" :line="newest" />
    <p v-else-if="!error && !loadFailed" class="text-body-2 text-medium-emphasis">Noch kein Code-Review vorhanden.</p>

    <template v-if="older.length">
      <v-btn
        variant="text"
        :prepend-icon="showOlder ? 'mdi-chevron-up' : 'mdi-chevron-down'"
        class="text-none align-self-start"
        @click="showOlder = !showOlder"
      >
        Ältere Code-Reviews ({{ older.length }})
      </v-btn>
      <template v-if="showOlder">
        <ChatLine v-for="line in older" :key="line.id" :line="line" />
      </template>
    </template>

    <template v-if="canRequest" #footer>
      <div class="text-body-2 text-center">Für deine letzte erfolgreiche Abgabe gibt es noch kein Code-Review.</div>
      <v-btn
        block
        color="primary"
        variant="flat"
        prepend-icon="mdi-eye-check-outline"
        :loading="chat.isReviewLoading"
        :disabled="chat.limitReached"
        @click="requestReview"
      >
        Code-Review anfordern
      </v-btn>
    </template>
  </SidebarPanel>
</template>
