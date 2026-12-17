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
  {
    // Список пользователей
    path: '/user',
    name: 'user-list',
    component: () => import('../views/UserListView.vue'),
  },
  {
    // Форма добавления и редактирования пользователя
    // /user/new  — добавление
    // /user/123  — редактирование пользователя с id=123
    path: '/user/:id?',
    name: 'user-form',
    component: () => import('../views/UserFormView.vue'),
  },
  {
    // Список рабочих часов
    path: '/hour',
    name: 'hour-list',
    component: () => import('../views/HourListView.vue'),
  },
  {
    // Форма добавления и редактирования рабочих часов
    // /hour/new  — добавление
    // /hour/123  — редактирование записи с id=123
    path: '/hour/:id?',
    name: 'hour-form',
    component: () => import('../views/HourFormView.vue'),
  },
]

export default createRouter({
  history: createWebHistory(),
  routes,
})
