<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, useTemplateRef } from 'vue';
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { Splitpanes, Pane } from 'splitpanes';
import 'splitpanes/dist/splitpanes.css';
import { useIdeStore, saveFailedMessage } from '@/stores/ide';
import { useRunStore } from '@/stores/run';
import { useTestStore } from '@/stores/test';
import { useChatStore } from '@/stores/chat';
import { useAuthStore } from '@/stores/auth';
import { useSnackbar } from '@/composables/useSnackbar';
import { formatJava } from '@/config/formatCode';
import CodeEditor from '@/components/ide/CodeEditor.vue';
import FileTree from '@/components/ide/FileTree.vue';
import OutputPanel from '@/components/ide/OutputPanel.vue';
import TestPanel from '@/components/ide/TestPanel.vue';
import InfoPanel from '@/components/ide/InfoPanel.vue';
import CompilerPanel from '@/components/ide/CompilerPanel.vue';
import TipsPanel from '@/components/ide/TipsPanel.vue';
import QuestionsPanel from '@/components/ide/QuestionsPanel.vue';
import ExplanationPanel from '@/components/ide/ExplanationPanel.vue';
import CodeReviewPanel from '@/components/ide/CodeReviewPanel.vue';
import SidebarPanel from '@/components/ide/SidebarPanel.vue';
import TeacherHtml from '@/components/ide/TeacherHtml.vue';
import SubmitDialog from '@/components/ide/SubmitDialog.vue';
import AppDialog from '@/components/AppDialog.vue';
import EditorSettingsDialog from '@/components/ide/EditorSettingsDialog.vue';
import ShareProjectDialog from '@/components/ide/ShareProjectDialog.vue';

const route = useRoute();
const router = useRouter();
const ide = useIdeStore();
const run = useRunStore();
const test = useTestStore();
const chat = useChatStore();
const authStore = useAuthStore();
const { trigger } = useSnackbar();

const loading = ref(true);
const saving = ref(false);
const showTree = ref(false);
const isFullscreen = ref(false);
const settingsDialog = ref(false);
const shareDialog = ref(false);
const resetDialog = ref(false);
const submitDialog = ref(false);
const rightTab = ref(null);
const editor = useTemplateRef('editor');

const canFullscreen = document.fullscreenEnabled;
const imageTypes = ['png', 'svg', 'jpg', 'gif'];

const roleIcons = {
  help: 'mdi-help-circle-outline',
  submission: 'mdi-school-outline',
  userproject: 'mdi-account-outline',
};

const roleLabel = computed(() => {
  const { userRole, username } = ide.project;
  const inspected = (type) => (username ? `Inspecting ${type} from user "${username}"` : `Inspection of a ${type}`);
  return {
    owner: 'Project owner',
    user: 'Project user',
    submission: inspected('submission'),
    userproject: inspected('user-project'),
    help: inspected('helpRequest'),
  }[userRole];
});

const needsCompilation = computed(() => !ide.project.language.startsWith('Python'));
const separateCompile = computed(() => needsCompilation.value && ide.config.separateCompileAndRun === true);
const runProgram = () => (needsCompilation.value ? run.compileAndRun() : run.compile());

// Running, testing and submitting exclude each other
const isBusy = computed(() => run.isRunning || test.isRunning);
const hasTests = computed(() => test.tests.length > 0 && !ide.isActionHidden('test'));
// Students get reviews once they solved the task
const hasCodeReview = computed(
  () => !ide.isActionHidden('codeReview') && (ide.project.projectCompleted || ide.project.userRole !== 'user'),
);
const hasTips = computed(
  () =>
    !ide.isActionHidden('tips') &&
    ([].concat(ide.config.Help?.tips ?? []).length > 0 || !ide.isActionHidden('ai-hints')),
);
const showSubmit = computed(() => ['owner', 'user'].includes(ide.project.userRole) && !ide.isActionHidden('submit'));
const canSubmit = computed(() => ide.project.userRole === 'user');

// Tabs of the right sidebar in the old order, hidden ones are left out
const sidebarTabs = computed(() =>
  [
    { slug: 'description', title: 'Aufgabe', icon: 'mdi-school-outline', visible: !!ide.description },
    { slug: 'info', title: 'Info', icon: 'mdi-information-outline', visible: !ide.isActionHidden('info') },
    { slug: 'test', title: 'Test', icon: 'mdi-check-all', visible: hasTests.value },
    {
      slug: 'explanation',
      title: 'Erklärungen',
      icon: 'mdi-text-box-search-outline',
      visible: !ide.isActionHidden('explanation'),
    },
    { slug: 'compiler', title: 'Compiler', icon: 'mdi-alert-circle-outline', visible: !ide.isActionHidden('compiler') },
    {
      slug: 'tips',
      title: 'Tipps',
      icon: 'mdi-lightbulb-on-outline',
      visible: hasTips.value,
    },
    {
      slug: 'questions',
      title: 'Fragen',
      icon: 'mdi-forum-outline',
      visible: !ide.isActionHidden('lecturer-qa') || !ide.isActionHidden('ai-qa'),
    },
    { slug: 'codeReview', title: 'Code-Review', icon: 'mdi-eye-outline', visible: hasCodeReview.value },
    {
      slug: 'sampleSolution',
      title: 'Lösung',
      icon: 'mdi-flag-checkered',
      visible: !!ide.sampleSolution && !ide.isActionHidden('sampleSolution'),
    },
  ].filter((tab) => tab.visible),
);

// Hidden tabs don't open
const openTab = (slug) => {
  if (sidebarTabs.value.some((tab) => tab.slug === slug)) rightTab.value = slug;
};

const startTest = () => {
  openTab('test');
  test.start();
};

// Compile errors of Run open the compiler tab, the Test tab shows its own
watch(
  () => run.compilation,
  (compilation) => {
    if (compilation?.error && compilation.source === 'run') openTab('compiler');
  },
);

const openFiles = computed(() => ide.openFileIds.map(ide.getFile).filter(Boolean));

// Users can't edit static files or without the edit action
const readOnly = computed(
  () => !ide.isOwner && !!ide.activeFile && (ide.activeFile.isStatic || ide.isActionHidden('edit')),
);

// Image files hold their path as JSON
const activeImage = computed(() => {
  const file = ide.activeFile;
  if (!file || !imageTypes.includes(file.filename.split('.').pop().toLowerCase())) return null;
  try {
    return JSON.parse(file.content).imagePath ?? null;
  } catch {
    return null;
  }
});

const canFormat = computed(
  () =>
    !ide.isActionHidden('beautify') &&
    !!ide.activeFile?.filename.endsWith('.java') &&
    !activeImage.value &&
    !readOnly.value,
);
const formatting = ref(false);

const formatFile = async () => {
  const file = ide.activeFile;
  formatting.value = true;
  try {
    const formatted = await formatJava(file.content);
    const isSameFile = ide.activeFile === file;
    if (isSameFile && formatted !== file.content) editor.value?.setContent(formatted);
  } catch {
    trigger('error', 'Der Code konnte nicht formatiert werden. Prüfe ihn auf Syntaxfehler.');
  } finally {
    formatting.value = false;
  }
};

const homeLink = computed(() => {
  if (ide.ltiData.ltiReturnUrl) return ide.ltiData.ltiReturnUrl;
  return authStore.isRegisteredUser ? { name: 'UserProjects', params: { username: authStore.user.username } } : null;
});

const goHome = () =>
  typeof homeLink.value === 'string' ? window.location.assign(homeLink.value) : router.push(homeLink.value);

const openViewFiles = () => {
  const entries = String(route.query.view ?? '')
    .split('-')
    .map((part) => part.split('.').map(Number))
    .filter(([uniqueId]) => ide.getFile(uniqueId) && !ide.getFile(uniqueId).isFolder);

  entries.forEach(([uniqueId]) => ide.openFile(uniqueId));
  const active = entries.findLast(([, isActive]) => isActive === 1);
  if (active) ide.openFile(active[0]);
};

const loadProject = async () => {
  loading.value = true;
  run.reset();
  test.reset();
  chat.reset();
  rightTab.value = null;

  try {
    await ide.load(route);
    const isTreeOpen = ['owner', 'help', 'submission', 'userproject'].includes(ide.project.userRole);
    showTree.value = !ide.isActionHidden('tree-view') && isTreeOpen;
    openViewFiles();
    // Lecturers answer help requests
    openTab(ide.project.userRole === 'help' ? 'questions' : 'description');
    chat.loadRequestLimit().catch(() => {});
  } catch (error) {
    const isForbidden = [401, 403].includes(error.response?.status);
    router.replace({ name: isForbidden ? 'Unauthorized' : 'NotFound' });
  } finally {
    loading.value = false;
  }
};

const save = async () => {
  saving.value = true;

  try {
    await ide.save();
    trigger('success', 'Änderungen gespeichert.');
  } catch (error) {
    const isRejectedOwnerSave = ide.isOwner && error.response?.status === 400;
    trigger('error', (isRejectedOwnerSave && error.response.data?.message) || saveFailedMessage);
  } finally {
    saving.value = false;
  }
};

const resetToOriginal = async () => {
  try {
    await ide.resetToOriginal();
    run.diagnostics = {};
    resetDialog.value = false;
    trigger('info', 'Original wiederhergestellt (noch nicht gespeichert)');
  } catch {
    trigger('error', 'Das Original konnte nicht geladen werden.');
  }
};

const toggleFullscreen = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
const onFullscreenChange = () => (isFullscreen.value = !!document.fullscreenElement);

// Unsaved changes: browser dialog on reload or close, confirm on navigation
const onBeforeUnload = (event) => {
  if (!ide.isModified) return;
  event.preventDefault();
  event.returnValue = '';
};
const confirmLeave = () =>
  !ide.isModified || window.confirm('You currently have unsaved changes.\n\nAre you sure you want to leave this page?');

onBeforeRouteLeave(confirmLeave);
onBeforeRouteUpdate((to, from) => to.path === from.path || confirmLeave());

onMounted(() => {
  window.addEventListener('beforeunload', onBeforeUnload);
  document.addEventListener('fullscreenchange', onFullscreenChange);
});

onBeforeUnmount(() => {
  run.reset();
  test.reset();
  chat.reset();
  window.removeEventListener('beforeunload', onBeforeUnload);
  document.removeEventListener('fullscreenchange', onFullscreenChange);
});

// Query changes (e.g. view) don't reload the project
watch(() => route.path, loadProject, { immediate: true });
</script>

<template>
  <v-progress-linear v-if="loading" indeterminate color="primary" />

  <template v-else-if="ide.project">
    <!-- Toolbar -->
    <v-app-bar density="compact" flat border>
      <div class="d-flex align-center ga-1 px-2 w-100">
        <v-btn
          v-if="homeLink && !ide.isActionHidden('home')"
          icon="mdi-home-outline"
          size="small"
          variant="text"
          aria-label="Zurück zur Übersicht"
          v-tooltip="'Zurück zur Übersicht'"
          @click="goHome"
        />
        <v-btn
          v-if="canFullscreen && !ide.isActionHidden('full-screen')"
          :icon="isFullscreen ? 'mdi-fullscreen-exit' : 'mdi-fullscreen'"
          size="small"
          variant="text"
          aria-label="Fullscreen"
          v-tooltip="'Fullscreen'"
          @click="toggleFullscreen"
        />
        <v-btn
          v-if="!ide.isActionHidden('tree-view')"
          icon="mdi-file-tree-outline"
          size="small"
          :variant="showTree ? 'tonal' : 'text'"
          aria-label="Project files"
          v-tooltip="'Project files'"
          @click="showTree = !showTree"
        />
        <v-btn
          v-if="!ide.isActionHidden('editor-settings')"
          icon="mdi-cog-outline"
          size="small"
          variant="text"
          aria-label="Editor settings"
          v-tooltip="'Editor settings'"
          @click="settingsDialog = true"
        />
        <v-btn
          v-if="ide.isOwner"
          icon="mdi-share-variant-outline"
          size="small"
          variant="text"
          aria-label="Share project"
          v-tooltip="'Share project'"
          @click="shareDialog = true"
        />

        <v-divider vertical class="mx-1" />

        <v-btn
          v-if="!ide.isOwner && !ide.isActionHidden('reset')"
          icon="mdi-restore"
          size="small"
          variant="text"
          :disabled="ide.project.userRole !== 'user'"
          aria-label="Original wiederherstellen"
          v-tooltip="'Original wiederherstellen'"
          @click="resetDialog = true"
        />
        <v-btn
          v-if="ide.canSave && !ide.isActionHidden('save')"
          icon="mdi-content-save-outline"
          size="small"
          :variant="ide.isModified ? 'tonal' : 'text'"
          :color="ide.isModified ? 'warning' : undefined"
          :loading="saving"
          :aria-label="ide.isModified ? 'Save project (unsaved changes)' : 'Save project'"
          v-tooltip="ide.isModified ? 'Save project (unsaved changes)' : 'Save project'"
          @click="save"
        />
        <template v-if="!ide.isActionHidden('unredo')">
          <v-btn
            icon="mdi-undo"
            size="small"
            variant="text"
            aria-label="Undo"
            v-tooltip="'Undo'"
            @click="editor?.undo()"
          />
          <v-btn
            icon="mdi-redo"
            size="small"
            variant="text"
            aria-label="Redo"
            v-tooltip="'Redo'"
            @click="editor?.redo()"
          />
        </template>
        <v-btn
          v-if="canFormat"
          icon="mdi-auto-fix"
          size="small"
          variant="text"
          :loading="formatting"
          aria-label="Format code"
          v-tooltip="'Format code'"
          @click="formatFile"
        />

        <!-- Run -->
        <template v-if="!ide.isActionHidden('compile')">
          <v-divider vertical class="mx-1" />
          <v-btn
            v-if="separateCompile"
            color="warning"
            variant="flat"
            size="small"
            prepend-icon="mdi-cog-outline"
            :disabled="isBusy"
            @click="run.compile"
          >
            Compile
          </v-btn>
          <v-btn
            color="warning"
            variant="flat"
            size="small"
            prepend-icon="mdi-play"
            :disabled="isBusy"
            @click="separateCompile ? run.run() : runProgram()"
          >
            Run
          </v-btn>
          <v-btn
            v-if="run.isRunning"
            color="error"
            variant="flat"
            size="small"
            prepend-icon="mdi-stop"
            @click="run.stop"
          >
            Stop
          </v-btn>
        </template>

        <!-- Test and submit -->
        <v-divider v-if="hasTests || showSubmit" vertical class="mx-1" />
        <v-btn
          v-if="hasTests"
          color="success"
          variant="flat"
          size="small"
          prepend-icon="mdi-check-all"
          :disabled="isBusy"
          v-tooltip="'Lösung überprüfen'"
          @click="startTest"
        >
          Test
        </v-btn>
        <v-btn
          v-if="showSubmit"
          color="primary"
          variant="flat"
          size="small"
          prepend-icon="mdi-send"
          :disabled="isBusy || !canSubmit"
          v-tooltip="ide.project.projectCompleted ? 'Es zählt immer das beste Ergebnis' : 'Deine Lösung submitten'"
          @click="submitDialog = true"
        >
          {{ ide.project.projectCompleted ? 'Re-Submit' : 'Submit' }}
        </v-btn>

        <v-spacer />

        <!-- Project title -->
        <v-chip
          :prepend-icon="roleIcons[ide.project.userRole]"
          :title="ide.project.name"
          color="primary"
          class="font-weight-bold"
          style="max-width: 100%"
        >
          <span class="text-truncate">{{ ide.project.name }}</span>
          <v-icon v-if="ide.project.projectCompleted" icon="mdi-check-circle" color="success" end />
        </v-chip>

        <v-spacer />
      </div>
    </v-app-bar>

    <v-main>
      <div class="d-flex h-100">
        <splitpanes class="default-theme h-100" style="min-width: 0">
          <pane v-if="showTree" size="15" min-size="10">
            <FileTree />
          </pane>

          <pane>
            <splitpanes horizontal>
              <!-- Tabs and editor -->
              <pane size="75" class="d-flex flex-column">
                <v-tabs
                  v-if="openFiles.length"
                  v-model="ide.activeFileId"
                  density="compact"
                  show-arrows
                  class="border-b"
                >
                  <v-tab
                    v-for="file in openFiles"
                    :key="file.uniqueId"
                    :value="file.uniqueId"
                    :title="`${file.path}/${file.filename}`"
                    class="text-none"
                  >
                    <v-icon
                      v-if="file.isStatic"
                      icon="mdi-lock-outline"
                      size="small"
                      start
                      v-tooltip="'Dieser Tab kann nicht bearbeitet werden'"
                    />
                    {{ file.filename }}
                    <v-icon
                      icon="mdi-close"
                      size="small"
                      end
                      aria-label="Close"
                      @click.stop="ide.closeFile(file.uniqueId)"
                    />
                  </v-tab>
                </v-tabs>

                <div class="flex-grow-1 position-relative">
                  <CodeEditor v-show="ide.activeFile && !activeImage" ref="editor" :read-only="readOnly" />

                  <div v-if="activeImage" class="pa-4">
                    <v-img :src="activeImage" max-height="400" class="mb-4" />
                    <v-text-field :model-value="activeImage" label="Image path" readonly />
                  </div>

                  <v-empty-state
                    v-if="!ide.activeFile"
                    icon="mdi-file-outline"
                    title="No files are open."
                    text="Click on a file from the project tree."
                  />
                </div>
              </pane>

              <pane size="25">
                <OutputPanel />
              </pane>
            </splitpanes>
          </pane>

          <pane v-if="rightTab" size="30" min-size="15">
            <TestPanel v-if="rightTab === 'test'" :can-submit="showSubmit && canSubmit" @submit="submitDialog = true" />
            <InfoPanel v-else-if="rightTab === 'info'" :tabs="sidebarTabs" @open="openTab" />
            <CompilerPanel v-else-if="rightTab === 'compiler'" />
            <TipsPanel v-else-if="rightTab === 'tips'" />
            <QuestionsPanel v-else-if="rightTab === 'questions'" />
            <ExplanationPanel
              v-else-if="rightTab === 'explanation'"
              :get-selection="() => editor?.selectedText() ?? ''"
            />
            <CodeReviewPanel v-else-if="rightTab === 'codeReview'" />
            <SidebarPanel v-else-if="rightTab === 'description'" title="Aufgabe">
              <TeacherHtml :html="ide.description" />
            </SidebarPanel>
            <SidebarPanel v-else-if="rightTab === 'sampleSolution'" title="Musterlösung">
              <TeacherHtml :html="ide.sampleSolution" />
            </SidebarPanel>
          </pane>
        </splitpanes>

        <!-- Right sidebar, a click on the open tab closes it -->
        <v-tabs
          v-if="sidebarTabs.length"
          v-model="rightTab"
          direction="vertical"
          :mandatory="false"
          stacked
          color="primary"
          class="border-s flex-shrink-0 pt-2"
        >
          <template v-for="(tab, index) in sidebarTabs" :key="tab.slug">
            <v-divider v-if="index" class="mx-2" />
            <v-tab :value="tab.slug" :prepend-icon="tab.icon" :text="tab.title" class="text-none my-2" />
          </template>
        </v-tabs>
      </div>
    </v-main>

    <!-- Status bar -->
    <v-footer app height="30" class="text-caption ga-6 border-t">
      <v-chip prepend-icon="mdi-account" size="x-small"> {{ authStore.user?.username }}</v-chip>
      <v-chip v-if="!(ide.hasLtiData && !ide.isOwner)" prepend-icon="mdi-account-key" size="x-small">
        {{ roleLabel }}
      </v-chip>
      <v-chip v-if="ide.course" prepend-icon="mdi-school" size="x-small"> {{ ide.course.coursename }}</v-chip>
    </v-footer>

    <EditorSettingsDialog v-model="settingsDialog" />
    <ShareProjectDialog v-model="shareDialog" />
    <SubmitDialog v-model="submitDialog" @open-tab="openTab" />

    <AppDialog
      v-model="resetDialog"
      title="Original wiederherstellen?"
      subtitle="Möchtest du deinen Code durch den ursprünglichen Code ersetzen?"
      icon="mdi-restore"
      color="warning"
    >
      <v-card-actions>
        <v-btn variant="text" @click="resetDialog = false">Abbrechen</v-btn>
        <v-spacer />
        <v-btn color="error" variant="flat" @click="resetToOriginal">Ja, überschreiben</v-btn>
      </v-card-actions>
    </AppDialog>
  </template>
</template>

<style scoped>
/* The default theme paints the panes grey */
.default-theme.splitpanes :deep(.splitpanes__pane) {
  background-color: rgb(var(--v-theme-surface));
}
</style>
