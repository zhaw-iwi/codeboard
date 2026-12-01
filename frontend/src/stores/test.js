import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import api from '@/config/axios';
import { useIdeStore } from '@/stores/ide';
import { useRunStore } from '@/stores/run';

export const useTestStore = defineStore('test', () => {
  const ide = useIdeStore();
  const run = useRunStore();

  // idle, running, compileError, error, failed or passed
  const status = ref('idle');
  // Status, output and note of each test, in the order of the tests
  const results = ref([]);

  let session = 0;

  const tests = computed(() => ide.config.Testing?.ioTests ?? []);
  const isRunning = computed(() => status.value === 'running');

  const post = async (payload) => (await api.post(`/projects/${ide.project.id}`, payload)).data;

  const start = async () => {
    if (isRunning.value || run.isRunning || !tests.value.length) return;

    const current = ++session;
    const active = () => current === session;
    status.value = 'running';
    results.value = tests.value.map(() => ({ status: 'pending', output: '', note: '' }));

    await ide.saveIfModified();
    if (!active()) return;

    // filesInDefaultFormat stores compilation errors with the code
    const payload = { ...ide.actionPayload(), filesInDefaultFormat: ide.fileNodes() };

    try {
      let id = '';

      // Python has no compiler, Mantra would only run the program
      if (!ide.project.language.startsWith('Python')) {
        const compilation = await post({ ...payload, action: 'compile', stream: false });
        if (!active()) return;

        // The first test fails, the others don't run
        if (compilation.compilationError) {
          run.showCompilerErrors(compilation.output);
          results.value.forEach((result, index) => {
            result.status = index === 0 ? 'fail' : 'unreachable';
          });
          results.value[0].compileError = true;
          status.value = 'compileError';
          return;
        }
        run.compilationSucceeded();
        id = compilation.id;
      }

      let stopped = false;
      for (const [index, test] of tests.value.entries()) {
        const result = results.value[index];
        if (stopped) {
          result.status = 'unreachable';
          continue;
        }

        result.status = 'running';
        const data = await post({
          ...payload,
          action: 'test',
          id,
          testData: {
            method: 'ioTest',
            index,
            name: test.name,
            input: test.input,
            tests: test.tests,
            expectedOutput: test.expectedOutput,
            stopOnFailure: test.stopOnFailure ?? false,
            id,
          },
        });
        if (!active()) return;

        Object.assign(result, { status: data.status, output: data.output ?? '', note: data.result?.note ?? '' });
        id = data.id;
        if (data.status === 'fail' && test.stopOnFailure) stopped = true;
      }

      status.value = results.value.some((result) => result.status === 'fail') ? 'failed' : 'passed';
    } catch {
      if (!active()) return;
      for (const result of results.value) {
        if (result.status === 'running') result.status = 'pending';
      }
      status.value = 'error';
    }
  };

  const reset = () => {
    session++;
    status.value = 'idle';
    results.value = [];
  };

  return { status, results, tests, isRunning, start, reset };
});
