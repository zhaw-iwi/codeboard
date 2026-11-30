<script setup>
import { ref, computed, watch } from 'vue';
import { useIdeStore } from '@/stores/ide';
import { useSnackbar } from '@/composables/useSnackbar';
import AppDialog from '@/components/AppDialog.vue';
import FileNameDialog from '@/components/ide/FileNameDialog.vue';

const ide = useIdeStore();
const { trigger } = useSnackbar();

const notify = (message) => trigger('info', `${message} (not saved yet)`);

const activated = ref([]);
const opened = ref([]);
const nameDialog = ref({ open: false, action: 'add', isFolder: false, name: '', folderId: null, fileId: null });
const deleteDialog = ref({ open: false, file: null });

const fileIcons = {
  java: 'mdi-language-java',
  py: 'mdi-language-python',
  html: 'mdi-language-html5',
  json: 'mdi-code-json',
};
const getIcon = (file) =>
  file.isFolder
    ? 'mdi-folder-outline'
    : (fileIcons[file.filename.split('.').pop().toLowerCase()] ?? 'mdi-file-outline');

const toItem = (file) => ({
  title: file.filename,
  value: file.uniqueId,
  file,
  children: file.isFolder ? ide.getChildren(file.uniqueId).map(toItem) : undefined,
});
const items = computed(() => (ide.rootFile ? [toItem(ide.rootFile)] : []));

const onActivate = ([uniqueId]) => {
  if (uniqueId == null) return;

  activated.value = [uniqueId];
  if (!ide.getFile(uniqueId).isFolder) ide.openFile(uniqueId);
};

// Into the active folder or the folder of the active file
const openAddDialog = (isFolder, targetId = activated.value[0]) => {
  const folder = ide.getFolder(targetId);
  nameDialog.value = { open: true, action: 'add', isFolder, name: '', folderId: folder.uniqueId, fileId: null };
};

const openRenameDialog = (file) => {
  nameDialog.value = {
    open: true,
    action: 'rename',
    isFolder: file.isFolder,
    name: file.filename,
    folderId: file.parentUId,
    fileId: file.uniqueId,
  };
};

const isTaken = (filename) => ide.isNameTaken(nameDialog.value.folderId, filename, nameDialog.value.fileId);

const submitName = (filename) => {
  const { action, isFolder, name, folderId, fileId } = nameDialog.value;
  if (action === 'rename') {
    ide.renameFile(fileId, filename);
    notify(`${name} renamed to ${filename}`);
    return;
  }

  const uniqueId = ide.addFile(folderId, filename, isFolder);
  opened.value = [...new Set([...opened.value, folderId])];
  if (!isFolder) ide.openFile(uniqueId);
  notify(`${filename} added`);
};

const toggleHidden = (file) => {
  file.isHidden = !file.isHidden;
  notify(`${file.filename} is ${file.isHidden ? 'hidden from' : 'visible to'} users`);
};

const toggleStatic = (file) => {
  file.isStatic = !file.isStatic;
  notify(`${file.filename} is ${file.isStatic ? 'read-only' : 'editable'} for users`);
};

const remove = () => {
  const { filename, uniqueId } = deleteDialog.value.file;
  ide.removeFile(uniqueId);
  activated.value = [];
  deleteDialog.value.open = false;
  notify(`${filename} deleted`);
};

// All folders open after a load
watch(
  () => ide.files,
  (files) => (opened.value = files.filter((file) => file.isFolder).map((file) => file.uniqueId)),
  { immediate: true },
);

// Highlight the file of the active tab
watch(
  () => ide.activeFileId,
  (uniqueId) => {
    if (uniqueId != null) activated.value = [uniqueId];
  },
);
</script>

<template>
  <div class="d-flex flex-column h-100">
    <!-- Header -->
    <div class="d-flex align-center ga-1 pl-3 pr-1 border-b">
      <v-chip prepend-icon="mdi-folder" size="small">
        {{ ide.project.name }}
      </v-chip>
      <v-spacer />
      <template v-if="ide.isOwner">
        <v-btn
          icon="mdi-file-plus-outline"
          size="small"
          variant="text"
          aria-label="Add file"
          v-tooltip="'Add file'"
          @click="openAddDialog(false)"
        />
        <v-btn
          icon="mdi-folder-plus-outline"
          size="small"
          variant="text"
          aria-label="Add folder"
          v-tooltip="'Add folder'"
          @click="openAddDialog(true)"
        />
      </template>
    </div>

    <v-treeview
      v-model:opened="opened"
      :items="items"
      :activated="activated"
      activatable
      density="compact"
      class="flex-grow-1 overflow-y-auto"
      @update:activated="onActivate"
      indent="15"
    >
      <template #prepend="{ item }">
        <v-icon :icon="getIcon(item.file)" size="small" />
      </template>

      <template #append="{ item }">
        <v-icon v-if="item.file.isHidden" icon="mdi-eye-off-outline" size="x-small" v-tooltip="'Hidden'" />
        <v-icon v-if="item.file.isStatic" icon="mdi-lock-outline" size="x-small" v-tooltip="'Static (read-only)'" />

        <!-- Owner actions -->
        <v-menu v-if="ide.isOwner">
          <template #activator="{ props: menuProps }">
            <v-btn
              v-bind="menuProps"
              icon="mdi-dots-vertical"
              size="x-small"
              variant="text"
              aria-label="File actions"
              @click.stop
            />
          </template>

          <v-list density="compact">
            <template v-if="item.file.isFolder">
              <v-list-item
                title="Add file"
                prepend-icon="mdi-file-plus-outline"
                @click="openAddDialog(false, item.value)"
              />
              <v-list-item
                title="Add folder"
                prepend-icon="mdi-folder-plus-outline"
                @click="openAddDialog(true, item.value)"
              />
            </template>
            <v-list-item
              v-if="!ide.isProtected(item.file)"
              title="Rename"
              prepend-icon="mdi-pencil-outline"
              @click="openRenameDialog(item.file)"
            />
            <!-- Files only: a hidden folder would orphan its files for users -->
            <template v-if="!item.file.isFolder">
              <v-list-item
                :title="item.file.isHidden ? 'Unhide file' : 'Hide file'"
                :prepend-icon="item.file.isHidden ? 'mdi-eye-outline' : 'mdi-eye-off-outline'"
                @click="toggleHidden(item.file)"
              />
              <v-list-item
                :title="item.file.isStatic ? 'Make file editable' : 'Make file static'"
                :prepend-icon="item.file.isStatic ? 'mdi-lock-open-outline' : 'mdi-lock-outline'"
                @click="toggleStatic(item.file)"
              />
            </template>
            <v-list-item
              v-if="!ide.isProtected(item.file)"
              title="Delete"
              prepend-icon="mdi-delete-outline"
              base-color="error"
              @click="deleteDialog = { open: true, file: item.file }"
            />
          </v-list>
        </v-menu>
      </template>
    </v-treeview>

    <FileNameDialog
      v-model="nameDialog.open"
      :action="nameDialog.action"
      :is-folder="nameDialog.isFolder"
      :name="nameDialog.name"
      :is-taken="isTaken"
      @submit="submitName"
    />

    <AppDialog
      v-model="deleteDialog.open"
      :title="`Delete ${deleteDialog.file?.isFolder ? 'folder' : 'file'}?`"
      icon="mdi-delete-outline"
      color="error"
    >
      <v-card-text v-if="deleteDialog.file">
        Do you really want to delete <strong>{{ deleteDialog.file.filename }}</strong
        >?
        <template v-if="deleteDialog.file.isFolder">All files and folders in it are deleted as well.</template>
      </v-card-text>
      <v-card-actions>
        <v-btn variant="text" @click="deleteDialog.open = false">Cancel</v-btn>
        <v-spacer />
        <v-btn color="error" variant="flat" @click="remove">Delete</v-btn>
      </v-card-actions>
    </AppDialog>
  </div>
</template>
