import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import api from '@/config/axios';
import { useAuthStore } from '@/stores/auth';
import { useSnackbar } from '@/composables/useSnackbar';

export const saveFailedMessage =
  'Deine Änderungen konnten nicht gespeichert werden. Vielleicht bist du nicht mehr angemeldet: Melde dich in einem neuen Tab erneut an.';

const snackbar = useSnackbar();

// Inspection routes and their API path
const inspectionTypes = { IdeHelpRequest: 'helpRequests', IdeSubmission: 'submissions' };

// Fields of a file that are saved
const fileFields = ['id', 'filename', 'path', 'uniqueId', 'parentUId', 'isFolder', 'content', 'isHidden', 'isStatic'];
const pickFile = (file) => Object.fromEntries(fileFields.map((key) => [key, file[key]]));
const serialize = (fileSet) => JSON.stringify(fileSet.map(pickFile));

// Path of the children of a folder
const childPath = (folder) => [folder.path, folder.filename].filter(Boolean).join('/');

// Needed to compile and run, see the backend owner save
const isConfigFile = (file) => file.path === 'Root' && file.filename === 'codeboard.json' && !file.isFolder;

// Content of the saved files: same path and name, or the same name if it's unique (e.g. a folder renamed by the owner)
const mergeSavedFiles = (projectFiles, savedFiles) => {
  const countByName = (fileSet, filename) => fileSet.filter((file) => file.filename === filename).length;
  const findSaved = (file) =>
    savedFiles.find((saved) => saved.path === file.path && saved.filename === file.filename) ??
    (countByName(projectFiles, file.filename) === 1 && countByName(savedFiles, file.filename) === 1
      ? savedFiles.find((saved) => saved.filename === file.filename)
      : null);

  return projectFiles.map((file) => {
    if (file.isStatic || file.isFolder) return file;
    const saved = findSaved(file);
    return saved ? { ...file, content: saved.content } : file;
  });
};

// Special files from a file list
const specialFiles = (fileSet) => {
  const find = (filename) => fileSet.find((file) => file.filename === filename && !file.isFolder);
  return {
    configFile: find('codeboard.json'),
    projectDescription: find('projectDescription.html'),
    sampleSolution: find('sampleSolution.html'),
  };
};

export const useIdeStore = defineStore('ide', () => {
  const authStore = useAuthStore();

  const project = ref(null);
  const files = ref([]);
  const course = ref(null);
  const config = ref({});
  const description = ref('');
  const sampleSolution = ref('');
  const ltiData = ref({});
  const courseId = ref(null);
  const openFileIds = ref([]);
  const activeFileId = ref(null);
  const savedState = ref('');

  const hasLtiData = computed(
    () => !!(ltiData.value.ltiSessionId && ltiData.value.ltiUserId && ltiData.value.ltiNonce),
  );
  const isOwner = computed(() => project.value?.userRole === 'owner');
  const isInspection = computed(() => ['submission', 'help', 'userproject'].includes(project.value?.userRole));
  const canSave = computed(() => ['owner', 'user'].includes(project.value?.userRole));
  const isModified = computed(() => canSave.value && serialize(files.value) !== savedState.value);
  const rootFile = computed(() =>
    files.value.reduce((root, file) => (!root || file.parentUId < root.parentUId ? file : root), null),
  );
  const activeFile = computed(() => getFile(activeFileId.value));

  const getFile = (uniqueId) => files.value.find((file) => file.uniqueId === uniqueId) ?? null;

  // Folders first, then by name
  const getChildren = (uniqueId) =>
    files.value
      .filter((file) => file.parentUId === uniqueId)
      .sort((a, b) => b.isFolder - a.isFolder || a.filename.localeCompare(b.filename));

  // Root folder and codeboard.json can't be renamed or deleted
  const isProtected = (file) => file === rootFile.value || isConfigFile(file);

  // Course and codeboard.json settings apply to users only
  const isActionHidden = (action) => {
    if (project.value?.userRole !== 'user') return false;

    const courseOption = course.value?.courseOptions?.find((option) => option.option === 'userDisabledActions');
    const disabled = [...(courseOption?.value?.split('|') ?? []), ...[].concat(config.value.userDisabledActions ?? [])];
    const isEnabled = [].concat(config.value.userEnabledActions ?? []).includes(action);
    return disabled.includes(action) && !isEnabled;
  };

  const reset = () => {
    project.value = null;
    files.value = [];
    course.value = null;
    config.value = {};
    description.value = '';
    sampleSolution.value = '';
    ltiData.value = {};
    courseId.value = null;
    openFileIds.value = [];
    activeFileId.value = null;
    savedState.value = '';
  };

  const setState = (data, fileSet) => {
    files.value = fileSet;
    savedState.value = serialize(fileSet);
    project.value = {
      id: Number(data.id),
      name: data.projectname,
      language: data.language,
      lastUId: data.lastUId ?? Math.max(0, ...fileSet.map((file) => file.uniqueId)),
      userRole: data.userRole,
      username: data.username ?? null,
      isSubmissionAllowed: !!data.isSubmissionAllowed,
      projectCompleted: !!data.projectCompleted,
      lastSubmissionHasReview: !!data.lastSubmissionHasReview,
      updatedAt: data.updatedAt ?? null,
    };
    course.value = data.course ?? null;

    try {
      config.value = data.configFile ? JSON.parse(data.configFile.content) : {};
    } catch {
      config.value = {};
    }
    description.value = data.projectDescription?.content ?? '';
    sampleSolution.value = data.sampleSolution?.content ?? '';
  };

  const ltiParams = () =>
    hasLtiData.value
      ? {
          ltiSessionId: ltiData.value.ltiSessionId,
          ltiUserId: ltiData.value.ltiUserId,
          ltiNonce: ltiData.value.ltiNonce,
        }
      : {};

  // Owner, user or LTI user
  const loadProject = async (projectId) => {
    const { data } = await api.get(`/projects/${projectId}`, {
      params: { ...ltiParams(), courseId: courseId.value ?? undefined },
    });
    if (courseId.value && !data.course) throw new Error('The project is not part of the course');

    let fileSet = data.fileSet;

    // Saved version of the user
    if (data.userRole === 'user' && authStore.isAuthenticated) {
      try {
        const { data: saved } = await api.get(`/users/${authStore.user.username}/projects/${projectId}`, {
          params: { ...ltiParams(), courseId: courseId.value ?? undefined },
        });
        fileSet = mergeSavedFiles(fileSet, saved.files);
        Object.assign(data, {
          lastUId: saved.project.lastUId,
          projectCompleted: saved.projectCompleted,
          lastSubmissionHasReview: saved.lastSubmissionHasReview,
        });
      } catch (error) {
        // Fall back only without a saved version, never on errors
        if (error.response?.status !== 404) throw error;
      }
    }

    setState({ ...data, id: projectId }, fileSet);
  };

  // Help request or submission of a user
  const loadInspection = async (projectId, type, id) => {
    const { data } = await api.get(`/projects/${projectId}/${type}/${id}`);
    const fileSet = [...data.userFilesDump, ...(data.hiddenFilesDump ?? [])];
    setState(
      {
        id: projectId,
        projectname: data.project.projectname,
        language: data.project.language,
        userRole: data.userRole,
        username: data.user.username,
        updatedAt: data.updatedAt,
        ...specialFiles(fileSet),
      },
      fileSet,
    );
  };

  // Stored version of a user
  const loadUserVersion = async (projectId, userprojectId) => {
    const { data } = await api.get(`/projects/${projectId}/userprojects/${userprojectId}`);
    setState({ ...data, id: projectId, ...specialFiles(data.fileSet) }, data.fileSet);
  };

  const load = async (route) => {
    reset();

    const { projectId } = route.params;
    const { ltiSessionId, ltiUserId, ltiNonce } = route.query;
    const ltiReturnUrl = route.query.ltiReturnUrl ?? '';
    courseId.value = route.params.courseId ?? route.query.courseId ?? null;
    // Return URL only as http(s) link
    ltiData.value = {
      ltiSessionId,
      ltiUserId,
      ltiNonce,
      ltiReturnUrl: /^https?:\/\//i.test(ltiReturnUrl) ? ltiReturnUrl : undefined,
    };

    if (inspectionTypes[route.name]) {
      return loadInspection(
        projectId,
        inspectionTypes[route.name],
        route.params.helpRequestId ?? route.params.submissionId,
      );
    }
    if (route.name === 'IdeUserProject') return loadUserVersion(projectId, route.params.userprojectId);
    return loadProject(projectId);
  };

  // Original files of the project, saved only on the next save
  const resetToOriginal = async () => {
    const { data } = await api.get(`/projects/${project.value.id}`, {
      params: { ...ltiParams(), courseId: courseId.value ?? undefined },
    });
    files.value = data.fileSet;
    openFileIds.value = openFileIds.value.filter((uniqueId) => getFile(uniqueId));
    if (!getFile(activeFileId.value)) activeFileId.value = openFileIds.value.at(-1) ?? null;
  };

  // All files with their saved fields, e.g. stored with a submission
  const fileNodes = () => files.value.map(pickFile);

  // Course and LTI session of a POST or PUT; the server's LTI route only matches with them
  const requestContext = () => {
    const ctx = { courseId: course.value?.id ?? null };
    if (hasLtiData.value) {
      ctx.hasLtiData = true;
      ctx.ltiData = ltiParams();
    }
    return ctx;
  };

  const save = async () => {
    const fileSet = fileNodes();
    await api.put(`/projects/${project.value.id}`, {
      project: { lastUId: project.value.lastUId },
      files: fileSet,
      ...requestContext(),
    });
    savedState.value = serialize(fileSet);
  };

  // Before AI requests and questions: the server reads the saved version
  const saveChanges = async () => {
    if (canSave.value && isModified.value) await save();
  };

  // Before running, testing or submitting: they send the files themselves, so a failed save is only reported
  const saveIfModified = async () => {
    try {
      await saveChanges();
    } catch {
      snackbar.trigger('error', saveFailedMessage);
    }
  };

  // Files and context of a Mantra action (compile, run, test) or a submission
  const actionPayload = () => ({
    language: project.value.language,
    files: files.value
      .filter((file) => !file.isFolder)
      .map((file) => ({ filename: `${file.path}/${file.filename}`, content: file.content })),
    ...requestContext(),
  });

  const openFile = (uniqueId) => {
    if (!openFileIds.value.includes(uniqueId)) openFileIds.value.push(uniqueId);
    activeFileId.value = uniqueId;
  };

  // Activates the next or previous tab
  const closeFile = (uniqueId) => {
    const index = openFileIds.value.indexOf(uniqueId);
    if (index === -1) return;

    openFileIds.value.splice(index, 1);
    if (activeFileId.value === uniqueId) {
      activeFileId.value = openFileIds.value[Math.min(index, openFileIds.value.length - 1)] ?? null;
    }
  };

  // Folder of a file, or the folder itself
  const getFolder = (uniqueId) => {
    const file = getFile(uniqueId) ?? rootFile.value;
    return file.isFolder ? file : getFile(file.parentUId);
  };

  const isNameTaken = (folderId, filename, exceptId = null) =>
    getChildren(folderId).some((file) => file.filename === filename && file.uniqueId !== exceptId);

  const addFile = (folderId, filename, isFolder) => {
    const folder = getFile(folderId);
    project.value.lastUId += 1;
    files.value.push({
      id: -1,
      filename,
      path: childPath(folder),
      uniqueId: project.value.lastUId,
      parentUId: folder.uniqueId,
      isFolder,
      content: '',
      isHidden: false,
      isStatic: false,
    });
    return project.value.lastUId;
  };

  const renameFile = (uniqueId, filename) => {
    const updatePaths = (folder) =>
      getChildren(folder.uniqueId).forEach((child) => {
        child.path = childPath(folder);
        if (child.isFolder) updatePaths(child);
      });

    const file = getFile(uniqueId);
    file.filename = filename;
    if (file.isFolder) updatePaths(file);
  };

  // Folders with all their content
  const removeFile = (uniqueId) => {
    const collect = (id) => [id, ...getChildren(id).flatMap((child) => collect(child.uniqueId))];
    const ids = collect(uniqueId);

    ids.forEach(closeFile);
    // In place, the editor keeps the sessions of the other files
    for (let index = files.value.length - 1; index >= 0; index--) {
      if (ids.includes(files.value[index].uniqueId)) files.value.splice(index, 1);
    }
  };

  return {
    project,
    files,
    course,
    config,
    description,
    sampleSolution,
    ltiData,
    courseId,
    openFileIds,
    activeFileId,
    hasLtiData,
    isOwner,
    isInspection,
    canSave,
    isModified,
    rootFile,
    activeFile,
    requestContext,
    getFile,
    getChildren,
    getFolder,
    isProtected,
    isNameTaken,
    isActionHidden,
    reset,
    load,
    resetToOriginal,
    save,
    saveChanges,
    saveIfModified,
    fileNodes,
    actionPayload,
    openFile,
    closeFile,
    addFile,
    renameFile,
    removeFile,
  };
});
