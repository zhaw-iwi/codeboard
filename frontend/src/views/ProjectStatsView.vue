<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import api from '@/config/axios';
import { useAuthStore } from '@/stores/auth';
import { useSnackbar } from '@/composables/useSnackbar';
import LineChart from '@/components/LineChart.vue';
import UserStatsTable from '@/components/UserStatsTable.vue';
import BackButton from '@/components/BackButton.vue';

const route = useRoute();
const authStore = useAuthStore();
const { trigger } = useSnackbar();

const today = new Date();
const monthAgo = new Date();
monthAgo.setMonth(monthAgo.getMonth() - 1);

const period = ref([monthAgo, today]);
const openPanels = ref(['compilations']);
const stats = ref(null);
const loading = ref(false);
let lastLoad = 0;

const from = computed(() => period.value[0]);
const until = computed(() => period.value.at(-1));

const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
const dayLabel = (date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const ownProjects = { name: 'UserProjects', params: { username: authStore.user.username } };

// Counts per day, missing days as 0
const countsPerDay = (rows) => {
  const counts = new Map(rows.map(({ _id, count }) => [`${_id.year}-${_id.month}-${_id.day}`, count]));
  const days = [];
  const start = from.value;

  for (
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    day <= until.value;
    day.setDate(day.getDate() + 1)
  ) {
    days.push({
      date: new Date(day),
      count: counts.get(`${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`) ?? 0,
    });
  }

  return days;
};

const chart = (series) => {
  const days = series.map(({ rows }) => countsPerDay(rows));
  return {
    labels: days[0].map((day) => dayLabel(day.date)),
    datasets: series.map(({ label }, i) => ({ label, data: days[i].map((day) => day.count) })),
  };
};

const compileRunChart = computed(() =>
  chart([
    { label: 'Compilations', rows: stats.value.compilationsPerDay },
    { label: 'Runs', rows: stats.value.runsPerDay },
  ]),
);
const accessChart = computed(() => chart([{ label: 'Project accesses', rows: stats.value.accessesPerDay }]));

const loadStats = async () => {
  if (period.value.length < 1) return;

  const id = route.params.projectId;
  const params = { startDateLogs: from.value, endDateLogs: until.value };
  const loadId = ++lastLoad;
  loading.value = true;

  try {
    const [compileRunDay, accessDay, compiler, access, submit] = await Promise.all([
      api.get(`/log/user/summaryProjectCompilationRunDay/${id}`, { params }),
      api.get(`/log/user/summaryProjectAccessDay/${id}`, { params }),
      api.get(`/log/user/summaryCompiler/${id}`, { params }),
      api.get(`/log/user/summaryProjectAccess/${id}`, { params }),
      api.get(`/log/user/summarySubmitAccess/${id}`, { params }),
    ]);

    // Ignore answers of an older period
    if (loadId !== lastLoad) return;

    stats.value = {
      compilationsPerDay: compileRunDay.data.compilerLogs,
      runsPerDay: compileRunDay.data.compilerRunLogs,
      accessesPerDay: accessDay.data.projectAccessPerDay,
      compilations: compiler.data.compilerLogs,
      runs: compiler.data.compilerRunLogs,
      accesses: access.data.projectAccess,
      submissions: submit.data.submitLogs,
    };
  } catch {
    if (loadId === lastLoad) trigger('error', 'The statistics could not be loaded.');
  } finally {
    if (loadId === lastLoad) loading.value = false;
  }
};

watch([() => route.params.projectId, period], loadStats, { immediate: true });
</script>

<template>
  <v-container>
    <!-- Project statistics -->
    <div class="d-flex align-center flex-wrap ga-4 mb-6">
      <BackButton :fallback="ownProjects" />
      <div>
        <h1 class="text-h4">Project statistics</h1>
        <div class="text-medium-emphasis">#{{ route.params.projectId }}</div>
      </div>
      <v-spacer />
      <v-date-input
        v-model="period"
        :max="today"
        label="Period"
        multiple="range"
        prepend-icon=""
        prepend-inner-icon="mdi-calendar"
        max-width="320"
        hide-details
      />
    </div>

    <v-progress-linear v-if="loading" indeterminate color="primary" class="mb-4" />

    <v-card v-if="stats">
      <v-expansion-panels v-model="openPanels" variant="accordion" multiple flat>
        <!-- Compilations and runs -->
        <v-expansion-panel value="compilations">
          <v-expansion-panel-title>
            <div>
              <div class="text-subtitle-1">
                Compilations ({{ sum(stats.compilationsPerDay, 'count') }}) and runs ({{
                  sum(stats.runsPerDay, 'count')
                }})
              </div>
              <div class="text-body-2 text-medium-emphasis">Number of compilations and runs per day</div>
            </div>
          </v-expansion-panel-title>
          <v-expansion-panel-text>
            <LineChart :labels="compileRunChart.labels" :datasets="compileRunChart.datasets" />
            <h3 class="text-subtitle-1 mt-6 mb-2">Compilations per user</h3>
            <UserStatsTable :items="stats.compilations" last-title="Last compilation" count-title="# of compilations" />
            <h3 class="text-subtitle-1 mt-6 mb-2">Runs per user</h3>
            <UserStatsTable :items="stats.runs" last-title="Last run" count-title="# of runs" />
          </v-expansion-panel-text>
        </v-expansion-panel>

        <!-- Project accesses -->
        <v-expansion-panel value="accesses">
          <v-expansion-panel-title>
            <div>
              <div class="text-subtitle-1">Project accesses ({{ sum(stats.accessesPerDay, 'count') }})</div>
              <div class="text-body-2 text-medium-emphasis">
                Number of project accesses per day. Each access, including multiple by the same user, is counted.
              </div>
            </div>
          </v-expansion-panel-title>
          <v-expansion-panel-text>
            <LineChart :labels="accessChart.labels" :datasets="accessChart.datasets" />
            <h3 class="text-subtitle-1 mt-6 mb-2">Accesses per user</h3>
            <UserStatsTable :items="stats.accesses" last-title="Last access" count-title="# of accesses" />
          </v-expansion-panel-text>
        </v-expansion-panel>

        <!-- Submissions -->
        <v-expansion-panel value="submissions">
          <v-expansion-panel-title>
            <div>
              <div class="text-subtitle-1">Submissions ({{ sum(stats.submissions, 'countProjectAccess') }})</div>
              <div class="text-body-2 text-medium-emphasis">Submissions per user</div>
            </div>
          </v-expansion-panel-title>
          <v-expansion-panel-text>
            <UserStatsTable :items="stats.submissions" last-title="Last submission" count-title="# of submissions" />
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>
    </v-card>
  </v-container>
</template>
