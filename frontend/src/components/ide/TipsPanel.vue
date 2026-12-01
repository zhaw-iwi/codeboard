<script setup>
import { ref, computed, onMounted } from 'vue';
import { useIdeStore } from '@/stores/ide';
import { useChatStore } from '@/stores/chat';
import SidebarPanel from '@/components/ide/SidebarPanel.vue';
import RobyMessage from '@/components/ide/RobyMessage.vue';
import TeacherHtml from '@/components/ide/TeacherHtml.vue';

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

const formatDate = (value) =>
  new Date(value).toLocaleString('de-DE', {
    weekday: 'short',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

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
    <RobyMessage v-if="error" mood="worried" error>{{ error }}</RobyMessage>
    <RobyMessage v-else-if="remaining > 0 || !canRequest" mood="neutral">
      Nutze diesen Tab, wenn du Schwierigkeiten hast, diese Aufgabe zu lösen. Drücke auf den grünen Knopf und lass dir
      Tipps zu dieser Aufgabe anzeigen.
    </RobyMessage>
    <RobyMessage v-else mood="worried">Du hast alle verfügbaren Tipps für diese Aufgabe abgefragt.</RobyMessage>

    <!-- Newest tip first -->
    <RobyMessage
      v-if="newest"
      mood="idea"
      :title="newest.card?.cardHeader ?? 'Tipp'"
      :subtitle="formatDate(newest.createdAt)"
    >
      <TeacherHtml :html="newest.card?.cardBody" />
    </RobyMessage>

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
        <RobyMessage
          v-for="line in older"
          :key="line.id"
          mood="idea"
          :title="line.card?.cardHeader ?? 'Tipp'"
          :subtitle="formatDate(line.createdAt)"
        >
          <TeacherHtml :html="line.card?.cardBody" />
        </RobyMessage>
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
