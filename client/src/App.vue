<script setup>
</script>

<template>
  <v-app>
    <AppNav />

    <v-main>
      <v-container>
        <router-view />
      </v-container>
    </v-main>
  </v-app>
</template>

<script>
import AppNav from './components/AppNav.vue'

export default {
  components: { AppNav },
}
</script>
