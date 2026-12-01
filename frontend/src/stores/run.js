import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import api from '@/config/axios';
import { useIdeStore } from '@/stores/ide';
import { useChatStore } from '@/stores/chat';

const outputLimit = 50000;
const successMessage = 'Compilation successful';
const compiledMessage = /^Compilation successful\r?\n?/m;

// Start and stop URLs come with the /api prefix
const apiPath = (url) => url.replace(/^\/api/, '');

const parseJavacErrors = (text) =>
  [...text.matchAll(/^(?:\.\/)?(Root\/\S+?\.java):(\d+): (error|warning): (.+)$/gm)].map(
    ([, path, line, severity, message]) => ({ path, line: Number(line), severity, message }),
  );

const parsePythonError = (text) => {
  const frames = [...text.matchAll(/File "(?:[^"]*\/)?(Root\/[^"]+\.py)", line (\d+)/g)];
  if (!frames.length) return [];

  const [, path, line] = frames.at(-1);
  const message = text.trimEnd().split('\n').at(-1).trim();
  return [{ path, line: Number(line), severity: 'error', message }];
};

export const useRunStore = defineStore('run', () => {
  const ide = useIdeStore();
  const chat = useChatStore();

  const output = ref('');
  const isRunning = ref(false);
  const acceptsInput = ref(false);
  const diagnostics = ref({});
  const compilation = ref(null);

  let socket = null;
  let stopUrl = null;
  let compilationId = '';
  let compiledFiles = '';
  let truncated = false;
  let stopping = false;
  let received = false;

  // Mantra compiles incrementally only with the same file names
  const fileNames = () =>
    ide.files
      .filter((file) => !file.isFolder)
      .map((file) => `${file.path}/${file.filename}`)
      .sort()
      .join('|');

  // Program output up to the limit
  const append = (text) => {
    if (truncated) return;

    output.value += text;
    if (output.value.length > outputLimit) {
      truncated = true;
      output.value +=
        `\n\nYour program output has more than ${outputLimit} characters. That's quite a lot.\n` +
        'For this reason, Codeboard has terminated your program.\n';
      stop();
    }
  };

  // An error output, or null after a successful compilation; source: 'run' or 'test'
  const setCompilation = (errorOutput, source) => {
    compilation.value = {
      error: errorOutput !== null,
      output: errorOutput ?? '',
      source,
      changed: false,
      explanationStatus: null,
      explanation: '',
    };
  };

  // AI explanation of the last error, requested once
  const explainCompilation = async () => {
    const current = compilation.value;
    if (!current?.error || current.explanationStatus) return;
    if (chat.limitReached) {
      current.explanationStatus = 'limit';
      return;
    }

    current.explanationStatus = 'loading';
    try {
      const data = await chat.postAi('compilerExplanation', { output: current.output });
      current.explanation = data?.answer ?? '';
      current.explanationStatus = 'done';
    } catch (error) {
      current.explanationStatus = error.response?.status === 429 ? 'limit' : 'error';
    }
  };

  // Any edit makes the last result outdated
  watch(
    () => ide.files.map((file) => file.content),
    () => {
      if (compilation.value) compilation.value.changed = true;
    },
  );

  const setDiagnostics = (found) => {
    const byFile = {};
    for (const { path, ...diagnostic } of found) {
      const file = ide.files.find((candidate) => `${candidate.path}/${candidate.filename}` === path);
      if (file) (byFile[file.uniqueId] ??= []).push(diagnostic);
    }
    diagnostics.value = byFile;
  };

  const request = async (action) => {
    const { files, ...context } = ide.actionPayload();
    const payload = { ...context, action };

    if (action === 'run') {
      payload.id = compilationId;
    } else {
      payload.files = files;
      if (compilationId && compiledFiles === fileNames()) payload.id = compilationId;
    }

    const { data } = await api.post(`/projects/${ide.project.id}`, payload);
    if (action !== 'run') {
      compilationId = data.id;
      compiledFiles = fileNames();
    }
    return data;
  };

  const openStream = (data, action) => {
    const decoder = new TextDecoder();
    const isPython = ide.project.language.startsWith('Python');
    const startsProgram = action === 'run' || isPython;
    let text = '';
    let pending = '';

    stopUrl = data.stopUrl;
    truncated = false;
    stopping = false;
    received = false;
    socket = new WebSocket(data.streamUrl);
    socket.binaryType = 'arraybuffer';

    socket.onopen = async () => {
      try {
        await api.get(apiPath(data.startUrl));
        if (startsProgram) acceptsInput.value = true;
      } catch {
        received = true;
        output.value = 'The program could not be started. Please try again.\n';
      }
    };

    socket.onmessage = ({ data: chunk }) => {
      const decoded = typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
      text += decoded;
      if (action === 'compileandrun' && compiledMessage.test(text)) acceptsInput.value = true;

      if (received) {
        append(decoded);
      } else {
        pending += decoded;
        let visible = pending;
        if (action === 'compileandrun') {
          if (successMessage.startsWith(pending.trim())) return;

          const match = pending.match(compiledMessage);
          if (match) {
            const before = pending.slice(0, match.index);
            visible = (before.trim() ? before : '') + pending.slice(match.index + match[0].length);
          }
        }
        if (!visible.trim()) return;

        received = true;
        output.value = '';
        append(visible);
      }

      // Only the program output after a successful compilation
      if (action === 'compileandrun' && compiledMessage.test(output.value)) {
        output.value = output.value.replace(compiledMessage, '');
      }
    };

    socket.onclose = () => {
      socket = null;
      stopUrl = null;
      isRunning.value = false;
      acceptsInput.value = false;

      if (!stopping && (!received || !output.value)) output.value = '--Program finished without output--';
      if (stopping || !text) return;

      if (isPython) {
        const errors = parsePythonError(text);
        setDiagnostics(errors);
        setCompilation(errors.length ? text : null, 'run');
      } else if (action !== 'run') {
        const failed = !compiledMessage.test(text);
        if (failed) setDiagnostics(parseJavacErrors(text));
        setCompilation(failed ? text : null, 'run');
      }
    };
  };

  const start = async (action) => {
    if (isRunning.value) return;

    isRunning.value = true;
    diagnostics.value = {};
    output.value = action === 'run' ? 'Waiting for results...' : 'Waiting for (previous) results...';

    // AI help reads the saved code
    await ide.saveIfModified();

    try {
      openStream(await request(action), action);
    } catch (error) {
      compilationId = '';
      isRunning.value = false;

      // The last compilation expired: compile again
      if (action === 'run' && error.response?.status === 404) return start('compileandrun');

      const { status, data } = error.response ?? {};
      output.value =
        'Error while trying to run your program. The server responded:\n' +
        (status ? `Status code: ${status}\nError message: ${data?.msg ?? data?.output ?? ''}` : error.message);
    }
  };

  const stop = async () => {
    if (!stopUrl) return;

    stopping = true;
    try {
      await api.get(apiPath(stopUrl));
      output.value = received ? `${output.value}\n\n--Program stopped--` : '--Program stopped--';
      received = true;
    } catch {
      output.value += '\n\nAn error occurred while trying to stop your program.';
    }
  };

  // Compiler output of a test, with the error markers
  const showCompilerErrors = (text) => {
    output.value = text;
    setDiagnostics(parseJavacErrors(text));
    setCompilation(text, 'test');
  };
  const compilationSucceeded = () => setCompilation(null, 'test');

  const sendInput = (line) => {
    if (acceptsInput.value && socket?.readyState === WebSocket.OPEN) socket.send(`${line}\n`);
  };

  // Leaving or reloading the IDE: closing the socket doesn't stop the container
  const reset = () => {
    if (stopUrl) api.get(apiPath(stopUrl)).catch(() => {});
    if (socket) {
      socket.onclose = null;
      socket.close();
    }
    socket = null;
    stopUrl = null;
    compilationId = '';
    compiledFiles = '';
    isRunning.value = false;
    acceptsInput.value = false;
    output.value = '';
    diagnostics.value = {};
    compilation.value = null;
  };

  return {
    output,
    isRunning,
    acceptsInput,
    diagnostics,
    compilation,
    compile: () => start('compile'),
    compileAndRun: () => start('compileandrun'),
    run: () => start('run'),
    stop,
    sendInput,
    showCompilerErrors,
    compilationSucceeded,
    explainCompilation,
    reset,
  };
});
