import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

// Placeholder for unported pages
const Placeholder = () => import('@/views/PlaceholderView.vue');

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { name: 'Main', path: '/', component: () => import('@/views/MainView.vue'), meta: { public: true } },
    { name: 'Signin', path: '/signin', component: Placeholder, meta: { public: true } },

    // user pages
    { name: 'UserProjects', path: '/users/:username', component: Placeholder },
    { name: 'UserOverview', path: '/users/:username/overview', component: Placeholder },
    { name: 'UserSettings', path: '/users/:username/settings', component: Placeholder },
    { name: 'UserCourses', path: '/users/:username/courses', component: Placeholder },
    { name: 'UserCourseProjects', path: '/users/:username/courses/:courseId/projects', component: Placeholder },
    { name: 'UserImages', path: '/users/:username/images', component: Placeholder },

    // projects and courses
    { name: 'ProjectNew', path: '/projects/new', component: Placeholder },
    { name: 'ProjectSettings', path: '/projects/:projectId/settings', component: Placeholder },
    { name: 'ProjectSummary', path: '/projects/:projectId/summary', component: Placeholder },
    { name: 'ProjectStats', path: '/projects/:projectId/stats', component: Placeholder },
    { name: 'CourseNew', path: '/courses/new', component: Placeholder },
    { name: 'CourseSettings', path: '/courses/:courseId/settings', component: Placeholder },

    // user versions
    { name: 'ProjectVersions', path: '/projects/:projectId/:versionType', component: Placeholder },
    { name: 'CourseVersions', path: '/courses/:courseId/:versionType', component: Placeholder },
    {
      name: 'CourseProjectVersions',
      path: '/courses/:courseId/projects/:projectId/:versionType',
      component: Placeholder,
    },

    // IDE
    { name: 'Ide', path: '/projects/:projectId', component: Placeholder, meta: { public: true } },
    { name: 'CourseIde', path: '/courses/:courseId/projects/:projectId', component: Placeholder, meta: { public: true } },
    { name: 'IdeHelpRequest', path: '/projects/:projectId/helprequests/:helpRequestId', component: Placeholder },
    { name: 'IdeSubmission', path: '/projects/:projectId/submissions/:submissionId', component: Placeholder },
    { name: 'IdeUserProject', path: '/projects/:projectId/userprojects/:userprojectId', component: Placeholder },

    { name: 'SupportLtiDebug', path: '/support/lti/debug', component: Placeholder },
    { name: 'NotFound', path: '/404', component: Placeholder, meta: { public: true } },
    { name: 'Unauthorized', path: '/401', component: Placeholder, meta: { public: true } },
    { path: '/:pathMatch(.*)*', redirect: '/404' },
  ],
});

router.beforeEach(async (to) => {
  const authStore = useAuthStore();

  // Refresh the session
  await authStore.fetchCurrentUser();

  const isRegisteredUser = authStore.user?.role === 'user';

  // Redirect registered users to their projects
  if (to.name === 'Main' && isRegisteredUser) {
    return { name: 'UserProjects', params: { username: authStore.user.username } };
  }

  // Guests and LTI users only get public pages
  if (!to.meta.public && !isRegisteredUser) {
    return { name: 'Main' };
  }
});

export default router;
