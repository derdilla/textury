import { createRouter, createWebHistory } from 'vue-router'
import { useSessionStorage } from '@vueuse/core'
import RegisterForm from '@/features/login/components/RegisterForm.vue'
import LoginForm from '@/features/login/components/LoginForm.vue'
import ProjectsView from '@/features/projects/views/ProjectsView.vue'
import JoinProjectView from '@/features/projects/views/JoinProjectView.vue'
import EditorView from '@/features/editor/views/EditorView.vue'
import AccountSettingsView from '@/features/settings/views/AccountSettingsView.vue'
import LoginView from '@/features/login/views/LoginView.vue'
import NotFoundView from '@/shared/views/NotFoundView.vue'
import { useAuthStore } from '@/shared/stores/authStore'
import JoinSingleProjectForm from '@/features/login/components/JoinSingleProjectForm.vue'

const savedReturnPath = useSessionStorage<string | null>('auth_return_path', null);

export function setReturnPath(path: string | null) {
  savedReturnPath.value = path;
}

export async function navigateToReturnPath() {
  const path = savedReturnPath.value;
  savedReturnPath.value = null;
  return router.push(path || { name: 'projects' });
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: LoginView,
      meta: { guestOnly: true },
      children: [
        {
          path: '/register',
          name: 'register',
          component: RegisterForm,
          meta: { guestOnly: true },
        },
        {
          path: '/login',
          name: 'login',
          component: LoginForm,
          meta: { guestOnly: true },
        },
        {
          path: '/joinSingleProject/:shareId?',
          name: 'joinSingleProject',
          component: JoinSingleProjectForm,
          props: true,
          meta: { guestOnly: true },
        },
      ]
    },
    {
      path: '/settings/:tabId?/:pageId*',
      name: 'settings',
      component: AccountSettingsView,
      meta: { requiresAuth: true },
    },
    {
      path: '/projects',
      name: 'projects',
      component: ProjectsView,
      meta: { requiresAuth: true },
    },
    {
      path: '/projects/:id',
      name: 'edit',
      component: EditorView,
      meta: { requiresAuth: true },
    },
    {
      path: '/acceptInvite/:token',
      name: 'acceptInvite',
      component: JoinProjectView,
      meta: { requiresAuth: true },
    },
    {
      path: '/kicked',
      name: 'kicked',
      component: NotFoundView,
      meta: { requiresAuth: true },
      props: { type: 'kicked' }
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'notFound',
      component: NotFoundView,
      props: { type: 'generic' },
    },
  ],
});

router.beforeEach(async (to) => {
  const authStore = useAuthStore();

  if (!authStore.state.isInitialized) {
    await authStore.checkAuth();
  }

  if (to.meta.requiresAuth && !authStore.isAuthenticated.value) {
    setReturnPath(to.fullPath);
    return { name: 'login' };
  }

  if (to.meta.guestOnly && authStore.isAuthenticated.value) {
    return { name: 'projects' };
  }
});

export default router;
