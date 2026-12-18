<script setup>
// Меню навигации. v-list-item с `to` подсвечивает активный маршрут автоматически
const items = [
  { title: 'Главная', to: { name: 'home' }, icon: 'mdi-home' },
  { title: 'Документы', to: { name: 'gsheet-list' }, icon: 'mdi-file-document-outline' },
  { title: 'Пользователи', to: { name: 'user-list' }, icon: 'mdi-account-multiple' },
  { title: 'Рабочие часы', to: { name: 'hour-list' }, icon: 'mdi-clock-outline' },
]
</script>

<template>
  <v-navigation-drawer permanent>
    <v-list nav>
      <v-list-item
        v-for="item in items"
        :key="item.title"
        :to="item.to"
        :prepend-icon="item.icon"
        :title="item.title"
        exact
        class="text-left"
      />
    </v-list>
  </v-navigation-drawer>
</template>
