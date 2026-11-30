import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const IdeView = () => import('@/views/IdeView.vue');

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      component: () => import('@/layouts/DefaultLayout.vue'),
      children: [
        { path: '', redirect: { name: 'Login' } },
        { name: 'Login', path: 'login', component: () => import('@/views/LoginView.vue'), meta: { public: true } },

        // User pages
        {
          path: 'users/:username',
          children: [
            { name: 'UserProjects', path: '', component: () => import('@/views/UserProjectsView.vue') },
            { name: 'UserOverview', path: 'overview', component: () => import('@/views/UserOverviewView.vue') },
            { name: 'UserCourses', path: 'courses', component: () => import('@/views/UserCoursesView.vue') },
            {
              name: 'UserCourseProjects',
              path: 'courses/:courseId/projects',
              component: () => import('@/views/UserCourseProjectsView.vue'),
            },
            { name: 'UserImages', path: 'images', component: () => import('@/views/UserImagesView.vue') },
          ],
        },

        // Projects
        {
          path: 'projects',
          children: [
            {
              name: 'ProjectSettings',
              path: ':projectId/settings',
              component: () => import('@/views/ProjectSettingsView.vue'),
            },
            { name: 'ProjectStats', path: ':projectId/stats', component: () => import('@/views/ProjectStatsView.vue') },
            {
              name: 'ProjectVersions',
              path: ':projectId/:versionType(userprojects|submissions|helprequests)',
              component: () => import('@/views/VersionsView.vue'),
            },
          ],
        },

        // Courses
        {
          path: 'courses',
          children: [
            {
              name: 'CourseSettings',
              path: ':courseId/settings',
              component: () => import('@/views/CourseSettingsView.vue'),
            },
            {
              name: 'CourseVersions',
              path: ':courseId/:versionType(userprojects|submissions|helprequests)',
              component: () => import('@/views/VersionsView.vue'),
            },
            {
              name: 'CourseProjectVersions',
              path: ':courseId/projects/:projectId/:versionType(userprojects|submissions|helprequests)',
              component: () => import('@/views/VersionsView.vue'),
            },
          ],
        },

        { name: 'NotFound', path: '404', component: () => import('@/views/NotFoundView.vue'), meta: { public: true } },
        {
          name: 'Unauthorized',
          path: '401',
          component: () => import('@/views/UnauthorizedView.vue'),
          meta: { public: true },
        },
      ],
    },

    // IDE
    { name: 'Ide', path: '/projects/:projectId', component: IdeView, meta: { lti: true } },
    { name: 'CourseIde', path: '/courses/:courseId/projects/:projectId', component: IdeView, meta: { lti: true } },
    { name: 'IdeHelpRequest', path: '/projects/:projectId/helprequests/:helpRequestId', component: IdeView },
    { name: 'IdeSubmission', path: '/projects/:projectId/submissions/:submissionId', component: IdeView },
    { name: 'IdeUserProject', path: '/projects/:projectId/userprojects/:userprojectId', component: IdeView },

    { path: '/:pathMatch(.*)*', redirect: '/404' },
  ],
});

router.beforeEach(async (to) => {
  const authStore = useAuthStore();

  // Refresh the session
  await authStore.fetchCurrentUser();

  // Redirect registered users away from the login page
  if (to.name === 'Login' && authStore.isRegisteredUser) {
    return to.query.redirect || { name: 'UserProjects', params: { username: authStore.user.username } };
  }

  // LTI users only get the IDE, guests only the public pages
  const isAllowed = to.meta.public || authStore.isRegisteredUser || (to.meta.lti && authStore.isAuthenticated);
  if (!isAllowed) {
    return { name: 'Login', query: { redirect: to.fullPath } };
  }
});

export default router;
