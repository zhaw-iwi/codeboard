import { ref, computed, toValue } from 'vue';

export const useListFilter = (items, nameKey) => {
  const search = ref('');
  const sortBy = ref(null);

  const name = (item) => item[nameKey] ?? '';

  const filtered = computed(() => {
    const txt = (search.value ?? '').toLowerCase();
    const list = (toValue(items) ?? []).filter(
      (item) => name(item).toLowerCase().includes(txt) || String(item.id).includes(txt),
    );

    if (sortBy.value === 'name') return list.sort((a, b) => name(a).localeCompare(name(b)));
    if (sortBy.value === 'createdAt') return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return list;
  });

  return { search, sortBy, filtered };
};
