import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import api from '@/config/axios';
import { useAuthStore } from '@/stores/auth';

// Inspection routes and their API path
const inspectionTypes = { IdeHelpRequest: 'helpRequests', IdeSubmission: 'submissions' };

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

  const hasLtiData = computed(
    () => !!(ltiData.value.ltiSessionId && ltiData.value.ltiUserId && ltiData.value.ltiNonce),
  );
  const isOwner = computed(() => project.value?.userRole === 'owner');
  const isInspection = computed(() => ['submission', 'help', 'userproject'].includes(project.value?.userRole));
  // Root folder has the smallest parentUId
  const rootFile = computed(() =>
    files.value.reduce((root, file) => (!root || file.parentUId < root.parentUId ? file : root), null),
  );

  const reset = () => {
    project.value = null;
    files.value = [];
    course.value = null;
    config.value = {};
    description.value = '';
    sampleSolution.value = '';
    ltiData.value = {};
    courseId.value = null;
  };

  const setState = (data, fileSet) => {
    files.value = fileSet;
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

    // Saved version of the user, matched by filename
    if (data.userRole === 'user' && authStore.isAuthenticated) {
      try {
        const { data: saved } = await api.get(`/users/${authStore.user.username}/projects/${projectId}`, {
          params: { ...ltiParams(), courseId: courseId.value ?? -1 },
        });
        fileSet = fileSet.map((file) =>
          file.isStatic ? file : (saved.files.find((userFile) => userFile.filename === file.filename) ?? file),
        );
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
    const { ltiSessionId, ltiUserId, ltiNonce, ltiReturnUrl } = route.query;
    courseId.value = route.params.courseId ?? route.query.courseId ?? null;
    // Return URL only as http(s) link
    ltiData.value = {
      ltiSessionId,
      ltiUserId,
      ltiNonce,
      ltiReturnUrl: /^https?:\/\//i.test(ltiReturnUrl ?? '') ? ltiReturnUrl : undefined,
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

  return {
    project,
    files,
    course,
    config,
    description,
    sampleSolution,
    ltiData,
    courseId,
    hasLtiData,
    isOwner,
    isInspection,
    rootFile,
    reset,
    load,
  };
});
