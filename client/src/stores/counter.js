import { defineStore } from 'pinia'

// Пример хранилища; замените на свои stores по мере надобности
export const useCounterStore = defineStore('counter', {
  state: () => ({
    count: 0,
  }),
  actions: {
    increment() {
      this.count++
    },
  },
})
