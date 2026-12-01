<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { EditorView, basicSetup } from 'codemirror';
import { EditorState, Compartment } from '@codemirror/state';
import { highlightWhitespace, keymap } from '@codemirror/view';
import { undo, redo, indentWithTab } from '@codemirror/commands';
import { indentUnit } from '@codemirror/language';
import { acceptCompletion } from '@codemirror/autocomplete';
import { setDiagnostics, lintGutter } from '@codemirror/lint';
import { useIdeStore } from '@/stores/ide';
import { useRunStore } from '@/stores/run';
import { useEditorSettings } from '@/composables/useEditorSettings';
import { themes, loadLanguage, javaCompletion, clearEditedErrors } from '@/config/codemirror';

const props = defineProps({
  readOnly: { type: Boolean, default: false },
});

const ide = useIdeStore();
const run = useRunStore();
const { settings } = useEditorSettings();

const container = ref(null);
let view = null;
let shownId = null;
let request = 0;
const states = new Map();

const languageConfig = new Compartment();
const settingsConfig = new Compartment();
const readOnlyConfig = new Compartment();

// Fills the pane and scrolls inside
const layout = EditorView.theme({ '&': { height: '100%' }, '.cm-scroller': { overflow: 'auto' } });
const hiddenGutters = EditorView.theme({ '.cm-gutters': { display: 'none' } });

const tabKeys = keymap.of([{ key: 'Tab', run: acceptCompletion }, indentWithTab]);
const errorGutter = lintGutter();

// Compiler errors of a file, marking the whole line
const toDiagnostics = (state, uniqueId) =>
  (run.diagnostics[uniqueId] ?? [])
    .filter(({ line }) => line <= state.doc.lines)
    .map(({ line, severity, message }) => {
      const { from, to } = state.doc.line(line);
      return { from, to, severity, message };
    });
const withDiagnostics = (state, uniqueId) => state.update(setDiagnostics(state, toDiagnostics(state, uniqueId))).state;

const settingsExtension = () => {
  const { theme, fontSize, showInvisibles, showGutter } = settings.value;
  return [
    themes[theme] ?? themes.eclipse,
    EditorView.theme({ '&': { fontSize: `${fontSize}px` } }),
    showGutter ? [] : hiddenGutters,
    showInvisibles ? highlightWhitespace() : [],
  ];
};

const createState = (file) => {
  const state = EditorState.create({
    doc: file.content ?? '',
    extensions: [
      settingsConfig.of(settingsExtension()),
      basicSetup,
      indentUnit.of('    '),
      EditorState.tabSize.of(4),
      tabKeys,
      errorGutter,
      clearEditedErrors,
      layout,
      javaCompletion,
      languageConfig.of([]),
      readOnlyConfig.of([]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) file.content = update.state.doc.toString();
      }),
    ],
  });
  return withDiagnostics(state, file.uniqueId);
};

const showFile = async () => {
  const file = ide.activeFile;
  if (!view || !file) return;

  const current = ++request;
  const language = await loadLanguage(file.filename);
  // Another file was opened meanwhile
  if (current !== request) return;

  if (shownId !== null) states.set(shownId, view.state);
  if (!states.has(file.uniqueId)) states.set(file.uniqueId, createState(file));
  view.setState(states.get(file.uniqueId));
  shownId = file.uniqueId;

  // Stored states may have older settings
  view.dispatch({
    effects: [
      languageConfig.reconfigure(language),
      settingsConfig.reconfigure(settingsExtension()),
      readOnlyConfig.reconfigure(EditorState.readOnly.of(props.readOnly)),
    ],
  });
  view.focus();
};

const applySettings = () => view?.dispatch({ effects: settingsConfig.reconfigure(settingsExtension()) });

onMounted(() => {
  view = new EditorView({ parent: container.value });
  showFile();
});

onBeforeUnmount(() => view?.destroy());

// New files after a load or reset
watch(
  () => ide.files,
  () => {
    states.clear();
    shownId = null;
    showFile();
  },
);
watch(() => [ide.activeFileId, ide.activeFile?.filename, props.readOnly], showFile);
watch(settings, applySettings, { deep: true });

// New compiler errors: the shown file directly, the others in their stored state
watch(
  () => run.diagnostics,
  () => {
    for (const [uniqueId, state] of states) {
      if (uniqueId === shownId) view.dispatch(setDiagnostics(view.state, toDiagnostics(view.state, uniqueId)));
      else states.set(uniqueId, withDiagnostics(state, uniqueId));
    }
  },
);

defineExpose({
  setContent: (text) => {
    if (!view) return;
    const head = Math.min(view.state.selection.main.head, text.length);
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: head } });
  },
  selectedText: () => {
    if (!view) return '';
    const { from, to } = view.state.selection.main;
    return view.state.sliceDoc(from, to);
  },
  undo: () => {
    if (view) undo(view);
  },
  redo: () => {
    if (view) redo(view);
  },
});
</script>

<template>
  <div ref="container" class="code-editor" />
</template>

<style scoped>
/* Fills the positioned parent */
.code-editor {
  position: absolute;
  inset: 0;
}
</style>
