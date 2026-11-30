<script setup>
import { ref, computed, watch } from 'vue';
import AppDialog from '@/components/AppDialog.vue';

const props = defineProps({
  action: { type: String, default: 'add' },
  isFolder: { type: Boolean, default: false },
  name: { type: String, default: '' },
  isTaken: { type: Function, required: true },
});
const open = defineModel({ type: Boolean });

const emit = defineEmits(['submit']);

const form = ref(null);
const filename = ref('');

const type = computed(() => (props.isFolder ? 'folder' : 'file'));
const title = computed(() => `${props.action === 'rename' ? 'Rename' : 'Add'} ${type.value}`);
const text = computed(() =>
  props.action === 'rename' ? `Enter a new name for ${props.name}.` : `Enter the name of the new ${type.value}.`,
);
const icon = computed(() => (props.action === 'rename' ? 'mdi-pencil-outline' : `mdi-${type.value}-plus-outline`));
const hint = computed(() =>
  props.isFolder
    ? 'Letters, numbers, . - and _, e.g. My_Folder'
    : 'Letters, numbers, . - and _ with an extension, e.g. My_File.java',
);

const rules = computed(() => [
  (v) => (props.isFolder ? /^[\w.-]+$/ : /^[\w.-]+\.[0-9a-zA-Z]{1,4}$/).test(v) || hint.value,
  (v) => v === props.name || !props.isTaken(v) || `A file or folder named ${v} already exists here.`,
]);

// Current name on open
watch(open, (isOpen) => {
  if (isOpen) filename.value = props.name;
});

const submit = async () => {
  const { valid } = await form.value.validate();
  if (!valid) return;

  if (filename.value !== props.name) emit('submit', filename.value);
  open.value = false;
};
</script>

<template>
  <AppDialog v-model="open" :title="title" :subtitle="text" :icon="icon">
    <v-form ref="form" @submit.prevent="submit">
      <v-card-text>
        <v-text-field
          v-model.trim="filename"
          :rules="rules"
          :hint="hint"
          :prepend-inner-icon="`mdi-${type}-outline`"
          label="Name"
          persistent-hint
          autofocus
        />
      </v-card-text>

      <v-card-actions>
        <v-btn variant="text" @click="open = false">Cancel</v-btn>
        <v-spacer />
        <v-btn color="primary" variant="flat" type="submit">{{ title }}</v-btn>
      </v-card-actions>
    </v-form>
  </AppDialog>
</template>
