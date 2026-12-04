<script setup>
import { ref, computed, watch } from 'vue';
import api from '@/config/axios';
import { useIdeStore } from '@/stores/ide';
import { useRunStore } from '@/stores/run';
import { useChatStore } from '@/stores/chat';
import { avatars } from '@/config/avatars';
import AppDialog from '@/components/AppDialog.vue';
import TeacherHtml from '@/components/ide/TeacherHtml.vue';
import { markdownToHtml } from '@/config/markdown';

const open = defineModel({ type: Boolean });
const emit = defineEmits(['open-tab']);

const ide = useIdeStore();
const run = useRunStore();
const chat = useChatStore();

const loading = ref(false);
const failed = ref(false);
const passed = ref(0);
const total = ref(0);
const reviewStatus = ref(null);
const review = ref('');

const score = computed(() => (total.value ? passed.value / total.value : 0));
const isBusy = computed(() => loading.value || reviewStatus.value === 'loading');

const improve = 'Versuche dein Programm weiter zu verbessern.';
const view = computed(() => {
  if (loading.value) {
    return {
      title: 'Deine Lösung wird überprüft',
      avatar: 'neutral',
      after:
        'Vor der Abgabe teste ich ein letztes Mal dein Programm. Für jeden bestandenen Test gibt es Punkte. Ich bin gleich so weit.',
    };
  }
  if (failed.value) {
    return {
      title: 'Submission fehlgeschlagen',
      avatar: 'worried',
      before:
        'Bitte versuche deine Aufgabe erneut abzugeben. Wenn die Submission erneut fehlschlägt, wende dich bitte an deine Dozierenden.',
    };
  }
  if (score.value === 1) {
    return {
      title: 'Super gemacht!',
      avatar: 'thumbUp',
      before: 'Gratulation! Dein Programm hat alle Tests bestanden und du hast die maximale Punktzahl erhalten.',
      after: ide.sampleSolution ? 'Du kannst dir nun die Musterlösung anzeigen lassen.' : '',
    };
  }
  if (score.value > 0) {
    return {
      title: 'Die Überprüfung ist abgeschlossen',
      avatar: 'worried',
      before: `Gut gemacht! Dein Programm erfüllt bereits ${passed.value} von ${total.value} Tests.`,
      after: improve,
    };
  }
  return {
    title: 'Die Überprüfung ist abgeschlossen',
    avatar: 'worried',
    before:
      'Leider funktioniert dein Programm noch nicht wie gewünscht. Bei keinem meiner Tests hat dein Programm die richtige Ausgabe erzeugt.',
    after: improve,
  };
});

// The server sends it after a successful submission, unless the action is hidden
const loadSampleSolution = async () => {
  if (ide.sampleSolution || ide.isActionHidden('sampleSolution')) return;
  try {
    const { data } = await api.get(`/projects/${ide.project.id}/sampleSolution`, {
      params: { courseId: ide.course?.id ?? undefined },
    });
    ide.sampleSolution = data;
  } catch {}
};

// Only students get a review, not stored if the AI fails
const loadCodeReview = async () => {
  if (ide.project.userRole !== 'user' || ide.isActionHidden('codeReview')) return;
  reviewStatus.value = 'loading';
  try {
    const line = await chat.requestCodeReview();
    review.value = line?.message ?? '';
    reviewStatus.value = 'done';
  } catch (error) {
    reviewStatus.value = error.response?.status === 429 ? 'limit' : 'error';
  }
};

const openSampleSolution = () => {
  open.value = false;
  emit('open-tab', 'sampleSolution');
};

const submit = async () => {
  loading.value = true;
  failed.value = false;
  passed.value = 0;
  total.value = 0;
  reviewStatus.value = null;
  review.value = '';

  await ide.saveIfModified();

  try {
    const { data } = await api.post(`/projects/${ide.project.id}/submissions`, {
      ...ide.actionPayload(),
      filesInDefaultFormat: ide.fileNodes(),
    });
    passed.value = data.data.numTestsPassed;
    total.value = data.data.numTestsPassed + data.data.numTestsFailed;
    run.output = `${data.message}\n${passed.value} of ${total.value} tests passed.`;
    loading.value = false;
    if (score.value === 1) {
      ide.project.projectCompleted = true;
      ide.project.lastSubmissionHasReview = false;
      await loadSampleSolution();
      await loadCodeReview();
    }
  } catch (error) {
    failed.value = true;
    loading.value = false;
    run.output = error.response?.data?.message ?? error.message;
  }
};

const goToCourse = () => window.location.assign(ide.ltiData.ltiReturnUrl);

watch(open, (isOpen) => {
  if (isOpen) submit();
});
</script>

<template>
  <!-- No closing while the submission or the review runs -->
  <AppDialog
    v-model="open"
    :title="view.title"
    :image="avatars[view.avatar]"
    :close-label="isBusy ? '' : 'Schliessen'"
    max-width="560"
  >
    <v-card-text>
      <p v-if="view.before" class="mb-4">{{ view.before }}</p>

      <v-progress-linear
        v-if="!failed"
        :model-value="score * 100"
        :indeterminate="loading"
        color="success"
        :bg-color="loading ? undefined : 'error'"
        bg-opacity="0.5"
        height="24"
        rounded
      >
        <span v-if="!loading" class="text-caption font-weight-bold text-white">
          {{ passed }} von {{ total }} Tests bestanden
        </span>
      </v-progress-linear>

      <p v-if="view.after" class="mt-4">{{ view.after }}</p>

      <template v-if="reviewStatus">
        <v-divider class="my-4" />
        <div class="text-subtitle-1 font-weight-bold mb-2">Feedback</div>
        <template v-if="reviewStatus === 'loading'">
          <p class="mb-2">Moment, ich schaue mir deine Abgabe noch etwas genauer an.</p>
          <v-progress-linear indeterminate color="primary" />
        </template>
        <TeacherHtml v-else-if="reviewStatus === 'done'" :html="markdownToHtml(review)" />
        <p v-else-if="reviewStatus === 'limit'">
          Es tut mir leid, aber ich kann dir momentan kein Code-Review geben, da du dein Anfragelimit erreicht hast. Du
          kannst diesen Service ab nächster Woche wieder nutzen.
        </p>
        <template v-else>
          <p class="text-error mb-2">Es ist ein Fehler beim Laden des Code-Reviews aufgetreten.</p>
          <v-btn variant="tonal" prepend-icon="mdi-refresh" @click="loadCodeReview">Erneut versuchen</v-btn>
        </template>
      </template>
    </v-card-text>

    <v-card-actions v-if="score === 1 && (ide.ltiData.ltiReturnUrl || ide.sampleSolution)">
      <v-btn v-if="ide.ltiData.ltiReturnUrl" v-show="!isBusy" variant="text" @click="goToCourse">
        Zur Kursübersicht
      </v-btn>
      <v-spacer />
      <v-btn v-if="ide.sampleSolution" v-show="!isBusy" color="primary" variant="flat" @click="openSampleSolution">
        Musterlösung
      </v-btn>
    </v-card-actions>
  </AppDialog>
</template>
