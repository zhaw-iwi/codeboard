<script setup>
import { ref, computed, useSlots } from 'vue';
import TableToolbar from '@/components/TableToolbar.vue';

const props = defineProps({
  items: { type: Array, required: true },
  title: { type: String, default: null },
  addText: { type: String, default: null },
  addIcon: { type: String, default: 'mdi-plus' },
  emptyText: { type: String, default: 'Nothing here yet.' },
  nameTitle: { type: String, required: true },
  nameKey: { type: String, required: true },
  columns: { type: Array, default: () => [] },
  searchable: { type: Boolean, default: true },
});

const emit = defineEmits(['add']);

const slots = useSlots();
const cellSlots = () => Object.keys(slots).filter((name) => name.startsWith('item.'));

const search = ref('');
const noDataText = computed(() => (props.items.length ? 'Nothing matches your search.' : props.emptyText));

const headers = computed(() => [
  { title: 'ID', key: 'id' },
  { title: props.nameTitle, key: props.nameKey },
  ...props.columns,
  { title: 'Actions', key: 'actions', sortable: false, width: '1%' },
]);
</script>

<template>
  <v-data-table
    :headers="headers"
    :items="items"
    :search="search"
    :filter-keys="['id', nameKey]"
    item-value="id"
    :items-per-page="-1"
    hide-default-footer
    :no-data-text="noDataText"
  >
    <template v-if="title || addText || searchable" #top>
      <TableToolbar
        v-model:search="search"
        :title="title"
        :add-text="addText"
        :add-icon="addIcon"
        :searchable="searchable"
        @add="emit('add')"
      >
        <template #prepend><slot name="prepend" /></template>
      </TableToolbar>
    </template>

    <template v-for="slot in cellSlots()" #[slot]="slotProps">
      <slot :name="slot" v-bind="slotProps" />
    </template>

    <template #[`item.${nameKey}`]="{ item, value }">
      <div class="d-flex align-center ga-2 py-2">
        {{ value }}
        <slot name="badges" :item="item" />
      </div>
    </template>

    <template #item.id="{ value }"> #{{ value }} </template>

    <template #item.description="{ value }">
      <div class="list-table-description text-body-medium" :title="value">
        {{ value?.length > 48 ? value.slice(0, 48) + '...' : value }}
      </div>
    </template>

    <template #item.actions="{ item }">
      <div class="d-flex justify-end align-center ga-1">
        <slot name="actions" :item="item" />
      </div>
    </template>
  </v-data-table>
</template>
