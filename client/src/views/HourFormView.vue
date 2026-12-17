<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchHour, createHour, updateHour } from '../api/hours'
import { fetchGSheets } from '../api/gsheets'
import { fetchUsers } from '../api/users'

const route = useRoute()
const router = useRouter()

// Режим: редактирование, если в маршруте указан числовой id (не "new")
const editingId = ref(null)

const form = reactive({
  document_id: null,
  user_id: null,
  hours: 8,
})

// Списки для выбора
const documents = ref([])
const users = ref([])

const loading = ref(false)
const saving = ref(false)
const error = ref(null)

// Документы: отсортированы по убыванию month (без month — в конец).
// id нормализуем в Number (pg возвращает bigint строкой), title считаем заранее —
// item-title в Vuetify принимает имя свойства, не функцию
async function loadDocuments() {
  const docs = await fetchGSheets()
  documents.value = docs
    .map((d) => ({
      ...d,
      id: Number(d.id),
      title: `${d.name}${d.month ? ` (${d.month.slice(0, 7)})` : ''}`,
    }))
    .sort((a, b) => {
      if (!a.month) return 1
      if (!b.month) return -1
      return b.month.localeCompare(a.month)
    })
}

// Пользователи: пустое поле «Все» + отсортированные по алфавиту.
// id нормализуем в Number
async function loadUsers() {
  const rows = await fetchUsers()
  const sorted = rows
    .filter((u) => u.enabled)
    .map((u) => ({ ...u, id: Number(u.id) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  users.value = [{ id: null, name: 'Все' }, ...sorted]
}

onMounted(async () => {
  loading.value = true
  try {
    await Promise.all([loadDocuments(), loadUsers()])
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }

  const idParam = route.params.id
  if (idParam !== undefined) {
    const id = Number(idParam)
    if (!Number.isInteger(id) || id <= 0) {
      // Маршрут /hour/new — добавление новой записи.
      // Если передан query-параметр document (переход со страницы документа),
      // сразу подставляем документ в форму
      const docParam = route.query.document
      if (docParam !== undefined) {
        const docId = Number(docParam)
        if (Number.isInteger(docId) && docId > 0) {
          form.document_id = docId
        }
      }
      return
    }
    editingId.value = id
    loading.value = true
    try {
      const hour = await fetchHour(id)
      // pg возвращает bigint строками — нормализуем в числа
      form.document_id = hour.document_id !== null ? Number(hour.document_id) : null
      form.user_id = hour.user_id !== null ? Number(hour.user_id) : null
      form.hours = Number(hour.hours)
    } catch (e) {
      error.value = e.message
    } finally {
      loading.value = false
    }
  }
})

async function submit() {
  error.value = null
  if (form.document_id === null) {
    error.value = 'Выберите документ'
    return
  }
  if (!Number.isInteger(Number(form.hours)) || Number(form.hours) < 0) {
    error.value = 'Часы должны быть целым неотрицательным числом'
    return
  }

  saving.value = true
  try {
    const payload = {
      document_id: Number(form.document_id),
      user_id: form.user_id === null || form.user_id === undefined ? null : Number(form.user_id),
      hours: Number(form.hours),
    }
    if (editingId.value !== null) {
      await updateHour(editingId.value, payload)
    } else {
      await createHour(payload)
    }
    router.push({ name: 'hour-list' })
  } catch (e) {
    error.value = e.message
  } finally {
    saving.value = false
  }
}

function cancel() {
  router.push({ name: 'hour-list' })
}
</script>

<template>
  <v-container>
    <h1 class="text-h4 mb-4">
      {{ editingId !== null ? 'Редактирование рабочих часов' : 'Новые рабочие часы' }}
    </h1>

    <v-alert v-if="error" type="error" closable class="mb-4" @click:close="error = null">
      {{ error }}
    </v-alert>

    <v-row justify="center">
      <v-col cols="12" md="8" lg="6">
        <v-card>
          <v-progress-linear v-if="loading" indeterminate color="primary" />

          <v-card-text v-if="!loading">
            <v-form @submit.prevent="submit">
              <!-- Выбор документа: отсортированы по убыванию месяца -->
              <v-select
                v-model="form.document_id"
                :items="documents"
                item-title="title"
                item-value="id"
                label="Документ *"
                required
                class="mb-2"
              />

              <!-- Выбор пользователя: «Все» (пустое поле) + отсортированные по алфавиту -->
              <v-select
                v-model="form.user_id"
                :items="users"
                item-title="name"
                item-value="id"
                label="Пользователь"
                clearable
                class="mb-2"
              />

              <v-text-field
                v-model="form.hours"
                type="number"
                min="0"
                step="1"
                label="Часы *"
                required
                class="mb-4"
              />

              <div class="d-flex ga-2">
                <v-btn
                  color="primary"
                  variant="flat"
                  type="submit"
                  :loading="saving"
                  prepend-icon="mdi-content-save"
                >
                  {{ editingId !== null ? 'Сохранить' : 'Создать' }}
                </v-btn>
                <v-btn variant="text" :disabled="saving" @click="cancel">
                  Отмена
                </v-btn>
              </div>
            </v-form>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>