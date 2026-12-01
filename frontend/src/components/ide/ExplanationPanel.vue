<script setup>
import { ref, computed } from 'vue';
import { useIdeStore } from '@/stores/ide';
import { useChatStore } from '@/stores/chat';
import SidebarPanel from '@/components/ide/SidebarPanel.vue';
import ChatMessage from '@/components/ide/ChatMessage.vue';

const props = defineProps({
  // Selected code of the editor
  getSelection: { type: Function, required: true },
});

const ide = useIdeStore();
const chat = useChatStore();

const maxSelectionLength = 3000;

const loading = ref(false);
const error = ref('');
const notice = ref('');

const isUser = computed(() => ide.project.userRole === 'user');

const explain = async () => {
  const selection = props.getSelection().trim();
  error.value = '';
  notice.value = '';
  if (!selection) {
    notice.value = 'Bitte markiere den Code, den du dir erklären lassen möchtest.';
    return;
  }
  if (selection.length > maxSelectionLength) {
    notice.value = `Deine Auswahl ist zu lang. Markiere höchstens ${maxSelectionLength} Zeichen.`;
    return;
  }

  loading.value = true;
  try {
    await chat.explain(selection);
  } catch (err) {
    // The reached limit is shown by Roby
    const isLimit = err.response?.status === 429;
    if (!isLimit) error.value = 'Die Erklärung konnte nicht geladen werden. Versuche es nochmals.';
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <SidebarPanel title="Erklärungen zum Code">
    <ChatMessage v-if="error" mood="worried" error>{{ error }}</ChatMessage>
    <ChatMessage v-else-if="notice" mood="worried">{{ notice }}</ChatMessage>
    <ChatMessage v-else-if="isUser && chat.limitReached" mood="worried">
      Du hast dein Limit für Anfragen an den AI-Assistenten erreicht. Du kannst diesen Service ab nächster Woche wieder
      nutzen.
    </ChatMessage>
    <ChatMessage v-else-if="loading" mood="neutral">
      Die Erklärung für den ausgewählten Code wird geladen...
      <v-progress-linear indeterminate color="primary" class="mt-2" />
    </ChatMessage>
    <ChatMessage v-else mood="neutral">
      Gerne erkläre ich dir deinen Code genauer. Bitte markiere den Code, welchen du erklärt haben willst und drücke auf
      den untenstehenden Button. Die aktuellste Erklärung wird dir jeweils zu oberst angezeigt.
    </ChatMessage>

    <!-- Newest first -->
    <ChatMessage v-for="item in chat.explanations" :key="item.id" mood="idea" title="Erklärung">
      <v-sheet color="surface-light" rounded class="selected-code pa-2 mb-3">{{ item.selection }}</v-sheet>
      {{ item.text }}
    </ChatMessage>

    <template v-if="isUser" #footer>
      <v-btn
        block
        color="primary"
        variant="flat"
        prepend-icon="mdi-text-box-search-outline"
        :loading="loading"
        :disabled="chat.limitReached"
        @click="explain"
      >
        Erkläre mir den ausgewählten Code
      </v-btn>
    </template>
  </SidebarPanel>
</template>

<style scoped>
.selected-code {
  font-family: 'Cascadia Mono', Consolas, Menlo, 'DejaVu Sans Mono', monospace;
  font-size: 0.875rem;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 200px;
  overflow-y: auto;
}
</style>
