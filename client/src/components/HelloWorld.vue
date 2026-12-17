<script setup>
import { ref } from 'vue'


// Асинхронно запрашиваем у сервера данные
async function fetchMessage() {
  try {
    const response = await fetch('/api/hello')
    const data = await response.json()
    message.value = data.message
  } catch (e) {
    message.value = 'Ошибка связи с сервером'
  }
}

const message = ref('')
const count = ref(0)
</script>

<template>
  <section id="center">
    <button type="button" class="counter" @click="count++">
      Count is {{ count }}
    </button>
  </section>

  <div>
    <h3>Сообщение с сервера: {{ message }}</h3>
    <button @click="fetchMessage">Получить сообщение</button>
  </div>

  <section id="spacer"></section>
</template>
