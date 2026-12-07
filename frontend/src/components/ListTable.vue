<script setup>
import { ref, computed, useSlots } from 'vue';

const props = defineProps({
  items: { type: Array, required: true },
  nameTitle: { type: String, required: true },
  nameKey: { type: String, required: true },
  columns: { type: Array, default: () => [] },
  searchable: { type: Boolean, default: true },
});

const slots = useSlots();
const cellSlots = () => Object.keys(slots).filter((name) => name.startsWith('item.'));

const search = ref('');

const headers = computed(() => [
  { title: 'ID', key: 'id' },
  { title: props.nameTitle, key: props.nameKey },
  ...props.columns,
  { title: 'Actions', key: 'actions', sortable: false, width: '1%' },
]);
</script>

<template>
  <div>
    <div v-if="searchable" class="d-flex justify-end mb-4">
      <v-text-field
        v-model="search"
        placeholder="Search by name or ID"
        prepend-inner-icon="mdi-magnify"
        max-width="240"
        class="list-table-search"
        hide-details
        clearable
      />
    </div>

    <v-data-table
      :headers="headers"
      :items="items"
      :search="search"
      :filter-keys="['id', nameKey]"
      item-value="id"
      :items-per-page="-1"
      hide-default-footer
      no-data-text="Nothing matches your search."
      density="compact"
      :header-props="{ class: 'bg-surface-light font-weight-bold' }"
      mobile-breakpoint="sm"
      class="border rounded-lg text-medium-emphasis"
    >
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
        <div class="list-table-description text-body-medium" :title="value">{{ value }}</div>
      </template>

      <template #item.actions="{ item }">
        <div class="d-flex justify-end align-center ga-1">
          <slot name="actions" :item="item" />
        </div>
      </template>
    </v-data-table>
  </div>
</template>

<style>
.list-table-search {
  --v-input-control-height: 32px;
  --v-input-padding-top: 4px;
}

.list-table-search .v-field {
  --v-field-padding-bottom: 4px;
}

.list-table-description {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
</style>
