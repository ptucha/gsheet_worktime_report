import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  {
    path: '/',
    name: 'home',
    component: () => import('../views/HomeView.vue'),
  },
  {
    // Список документов GSheet
    path: '/gsheet',
    name: 'gsheet-list',
    component: () => import('../views/GSheetListView.vue'),
  },
  {
    // Форма добавления и редактирования документа
    // /gsheet/new      — добавление
    // /gsheet/123      — редактирование документа с id=123
    path: '/gsheet/:id?',
    name: 'gsheet-form',
    component: () => import('../views/GSheetFormView.vue'),
  },
]

export default createRouter({
  history: createWebHistory(),
  routes,
})
