<script setup>
import { ref, computed, watch } from 'vue';
import api from '@/config/axios';
import { useIdeStore } from '@/stores/ide';
import { useRunStore } from '@/stores/run';
import { avatars } from '@/config/avatars';
import AppDialog from '@/components/AppDialog.vue';

const open = defineModel({ type: Boolean });
const emit = defineEmits(['open-tab']);

const ide = useIdeStore();
const run = useRunStore();

const loading = ref(false);
const failed = ref(false);
const passed = ref(0);
const total = ref(0);

const score = computed(() => (total.value ? passed.value / total.value : 0));

const improve = 'Versuche dein Programm weiter zu verbessern.';
const view = computed(() => {
  if (loading.value) {
    return {
      title: 'Deine Lösung wird überprüft',
      mood: 'neutral',
      after:
        'Vor der Abgabe teste ich ein letztes Mal dein Programm. Für jeden bestandenen Test gibt es Punkte. Ich bin gleich so weit.',
    };
  }
  if (failed.value) {
    return {
      title: 'Submission fehlgeschlagen',
      mood: 'worried',
      before:
        'Bitte versuche deine Aufgabe erneut abzugeben. Wenn die Submission erneut fehlschlägt, wende dich bitte an deinen Kursleiter.',
    };
  }
  if (score.value === 1) {
    return {
      title: 'Super gemacht!',
      mood: 'thumbUp',
      before: 'Gratulation! Dein Programm hat alle Tests bestanden und du hast die maximale Punktzahl erhalten.',
      after: ide.sampleSolution ? 'Du kannst dir nun die Musterlösung anzeigen lassen.' : '',
    };
  }
  if (score.value > 0) {
    return {
      title: 'Die Überprüfung ist abgeschlossen',
      mood: 'worried',
      before: `Gut gemacht! Dein Programm erfüllt bereits ${passed.value} von ${total.value} Tests.`,
      after: improve,
    };
  }
  return {
    title: 'Die Überprüfung ist abgeschlossen',
    mood: 'worried',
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

const openSampleSolution = () => {
  open.value = false;
  emit('open-tab', 'sampleSolution');
};

const submit = async () => {
  loading.value = true;
  failed.value = false;
  passed.value = 0;
  total.value = 0;

  await ide.saveIfModified();

  try {
    const { data } = await api.post(`/projects/${ide.project.id}/submissions`, {
      ...ide.actionPayload(),
      filesInDefaultFormat: ide.fileNodes(),
    });
    passed.value = data.data.numTestsPassed;
    total.value = data.data.numTestsPassed + data.data.numTestsFailed;
    run.output = data.msg;
    if (score.value === 1) {
      ide.project.projectCompleted = true;
      await loadSampleSolution();
    }
  } catch (error) {
    failed.value = true;
    run.output = error.response?.data?.msg ?? error.message;
  } finally {
    loading.value = false;
  }
};

const goToCourse = () => window.location.assign(ide.ltiData.ltiReturnUrl);

watch(open, (isOpen) => {
  if (isOpen) submit();
});
</script>

<template>
  <AppDialog v-model="open" :title="view.title" :image="avatars[view.mood]" max-width="560">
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
        <span v-if="!loading" class="text-caption font-weight-bold">
          {{ passed }} von {{ total }} Tests bestanden
        </span>
      </v-progress-linear>

      <p v-if="view.after" class="mt-4">{{ view.after }}</p>
    </v-card-text>

    <v-card-actions>
      <v-btn v-if="score === 1 && ide.ltiData.ltiReturnUrl" variant="text" @click="goToCourse">
        Zur Kursübersicht
      </v-btn>
      <v-spacer />
      <v-btn v-if="score === 1 && ide.sampleSolution" color="primary" variant="tonal" @click="openSampleSolution">
        Musterlösung
      </v-btn>
      <v-btn color="primary" variant="flat" :disabled="loading" @click="open = false">Zurück zur Aufgabe</v-btn>
    </v-card-actions>
  </AppDialog>
</template>
