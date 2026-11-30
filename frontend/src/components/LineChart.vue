<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useTheme } from 'vuetify';
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
} from 'chart.js';

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Legend);

const props = defineProps({
  labels: { type: Array, required: true },
  datasets: { type: Array, required: true },
});

const theme = useTheme();
const isDark = computed(() => theme.current.value.dark);

// Validated categorical slots (light / dark)
const seriesColors = {
  light: ['#257de0', '#f47230'],
  dark: ['#338ced', '#e76624'],
};

const canvas = ref(null);
let chart = null;

const chartData = () => {
  const colors = seriesColors[isDark.value ? 'dark' : 'light'];
  const surface = isDark.value ? '#191919' : '#ffffff';
  return {
    labels: props.labels,
    datasets: props.datasets.map((dataset, i) => ({
      ...dataset,
      borderColor: colors[i],
      backgroundColor: colors[i],
      borderWidth: 2,
      borderJoinStyle: 'round',
      borderCapStyle: 'round',
      pointRadius: 0,
      pointHoverRadius: 5,
      pointHoverBorderWidth: 2,
      pointHoverBorderColor: surface,
      tension: 0,
    })),
  };
};

const chartOptions = () => {
  const text = isDark.value ? 'rgba(255, 255, 255, 0.7)' : 'rgba(0, 0, 0, 0.6)';
  const grid = isDark.value ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)';
  return {
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: props.datasets.length > 1, labels: { color: text, usePointStyle: true, boxHeight: 8 } },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: text, maxRotation: 0, autoSkipPadding: 16 } },
      y: { beginAtZero: true, grid: { color: grid }, border: { display: false }, ticks: { color: text, precision: 0 } },
    },
  };
};

onMounted(() => {
  chart = new Chart(canvas.value, { type: 'line', data: chartData(), options: chartOptions() });
});

watch([() => props.labels, () => props.datasets, isDark], () => {
  chart.data = chartData();
  chart.options = chartOptions();
  chart.update();
});

onBeforeUnmount(() => chart?.destroy());
</script>

<template>
  <div style="position: relative; height: 300px">
    <canvas ref="canvas" role="img" :aria-label="datasets.map((dataset) => dataset.label).join(', ')" />
  </div>
</template>
