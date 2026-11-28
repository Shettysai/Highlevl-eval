import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import './style.css';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: () => import('./pages/Experiments.vue') },
    { path: '/experiments/:id', component: () => import('./pages/Results.vue'), props: true },
    { path: '/runs/:id', component: () => import('./pages/Run.vue'), props: true },
    { path: '/how-it-works', component: () => import('./pages/Diagrams.vue') },
    { path: '/suite/:id?', redirect: (to) => ({ path: to.params.id ? `/datasets/${to.params.id}` : '/datasets', query: to.query, hash: to.hash }) },
    { path: '/datasets/:id?', component: () => import('./pages/Dataset.vue'), props: true },
  ],
  scrollBehavior: () => ({ top: 0 }),
});

createApp(App).use(router).mount('#app');
