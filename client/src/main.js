import { createApp } from 'vue'
import { createPinia } from 'pinia'
import './style.css'
import vuetify from './plugins/vuetify'
import router from './router'
import App from './App.vue'

createApp(App).use(vuetify).use(createPinia()).use(router).mount('#app')
