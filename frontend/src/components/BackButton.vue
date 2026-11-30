<script setup>
import { useRouter } from 'vue-router';

const props = defineProps({
  fallback: { type: [Object, String], required: true },
});

const router = useRouter();

const goBack = () => (window.history.state?.back ? router.back() : router.push(props.fallback));
</script>

<template>
  <v-btn icon="mdi-arrow-left" variant="text" aria-label="Back" v-tooltip="'Back'" @click="goBack" />
</template>
