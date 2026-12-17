<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  fetchHours,
  fetchHoursByDocument,
  fetchHoursByUser,
  deleteHour,
} from '../api/hours'
import { fetchGSheets } from '../api/gsheets'
import { fetchUsers } from '../api/users'

const router = useRouter()
const hours = ref([])
const loading = ref(false)
const error = ref(null)

// Фильтры: выбранный документ и пользователь (null = все)
const documents = ref([])
const users = ref([])
const selectedDocument = ref(null)
const selectedUser = ref(null)

// Диалог подтверждения удаления
const deleteDialog = ref(false)
const deletingHour = ref(null)
const deleting = ref(false)

// Список документов для выбора: отсортирован по убыванию month
async function loadDocuments() {
  const docs = await fetchGSheets()
  documents.value = [...docs].sort((a, b) => {
    // документы без month — в конец
    if (!a.month) return 1
    if (!b.month) return -1
    return b.month.localeCompare(a.month)
  })
}

// Список пользователей для выбора: «Все» + отсортированный по алфавиту
async function loadUsers() {
  const rows = await fetchUsers()
  const sorted = [...rows].sort((a, b) =>
    a.name.localeCompare(b.name, 'ru'),
  )
  users.value = [{ id: null, name: 'Все' }, ...sorted]
}

// Загрузка часов с учётом фильтров.
// selectedDocument / selectedUser с item-value="id" хранят числовой id (или null)
async function load() {
  loading.value = true
  error.value = null
  try {
    let rows
    if (selectedDocument.value != null) {
      // Часы выбранного документа (сортировка на сервере по убыванию month)
      rows = await fetchHoursByDocument(selectedDocument.value)
    } else if (selectedUser.value != null) {
      // Часы выбранного пользователя
      rows = await fetchHoursByUser(selectedUser.value)
    } else {
      rows = await fetchHours()
    }
    hours.value = rows
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  try {
    await Promise.all([loadDocuments(), loadUsers()])
  } catch (e) {
    error.value = e.message
  }
  await load()
})

function askDelete(hour) {
  deletingHour.value = hour
  deleteDialog.value = true
}

async function confirmDelete() {
  if (!deletingHour.value) return
  deleting.value = true
  try {
    await deleteHour(deletingHour.value.id)
    deleteDialog.value = false
    deletingHour.value = null
    await load()
  } catch (e) {
    error.value = e.message
    deleteDialog.value = false
  } finally {
    deleting.value = false
  }
}

// Поиск имени документа / пользователя по id для отображения
function documentTitle(id) {
  const doc = documents.value.find((d) => d.id == id)
  return doc ? doc.name : `#${id}`
}

function userTitle(id) {
  if (id === null || id === undefined) return '—'
  const user = users.value.find((u) => u.id == id)
  return user ? user.name : `#${id}`
}

function monthTitle(id) {
  const doc = documents.value.find((d) => d.id == id)
  return doc?.month ?? ''
}
</script>

<template>
  <v-container>
    <h1 class="text-h4 mb-4">Рабочие часы</h1>

    <v-alert v-if="error" type="error" closable class="mb-4" @click:close="error = null">
      {{ error }}
    </v-alert>

    <!-- Фильтры и кнопка «Добавить» -->
    <div class="mb-4 d-flex flex-wrap ga-3 align-center">
      <v-select
        v-model="selectedDocument"
        :items="documents"
        item-title="name"
        item-value="id"
        label="Документ"
        style="max-width: 280px"
        clearable
        @update:model-value="load"
      />

      <v-select
        v-model="selectedUser"
        :items="users"
        item-title="name"
        item-value="id"
        label="Пользователь"
        style="max-width: 280px"
        @update:model-value="load"
      />

      <v-spacer />

      <v-btn color="primary" prepend-icon="mdi-plus" :to="{ name: 'hour-form' }">
        Добавить
      </v-btn>
    </div>

    <!-- Список часов -->
    <v-row justify="center">
      <v-col cols="12" md="10" lg="8">
        <v-card>
          <v-progress-linear v-if="loading" indeterminate color="primary" />

          <v-list v-if="hours.length && !loading">
            <template v-for="(hour, i) in hours" :key="hour.id">
              <v-divider v-if="i > 0" />

              <v-list-item>
                <v-list-item-title>
                  <span class="text-subtitle-1 font-weight-medium">
                    {{ userTitle(hour.user_id) }}
                  </span>
                  <span class="ml-2 text-medium-emphasis">
                    {{ hour.hours }} ч
                  </span>
                </v-list-item-title>
                <v-list-item-subtitle>
                  Документ: {{ documentTitle(hour.document_id) }}
                  <template v-if="monthTitle(hour.document_id)">
                    · месяц: {{ monthTitle(hour.document_id) }}
                  </template>
                </v-list-item-subtitle>

                <template #append>
                  <!-- Редактировать -->
                  <v-btn
                    icon="mdi-pencil"
                    color="primary"
                    variant="text"
                    density="comfortable"
                    title="Редактировать"
                    :to="{ name: 'hour-form', params: { id: hour.id } }"
                  />

                  <!-- Удалить -->
                  <v-btn
                    icon="mdi-delete"
                    color="red"
                    variant="text"
                    density="comfortable"
                    title="Удалить"
                    @click="askDelete(hour)"
                  />
                </template>
              </v-list-item>
            </template>
          </v-list>

          <v-card-text v-else-if="!loading">
            <v-empty-state
              icon="mdi-clock-outline"
              text="Записей пока нет. Добавьте первую."
            />
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <!-- Подтверждение удаления -->
    <v-dialog v-model="deleteDialog" max-width="420">
      <v-card>
        <v-card-title class="text-h6">Удалить запись?</v-card-title>
        <v-card-text>
          Вы действительно хотите удалить
          <strong>«{{ deletingHour?.hours }} ч ({{ deletingHour?.user_id ? userTitle(deletingHour.user_id) : 'без пользователя' }})»</strong>
          (id: {{ deletingHour?.id }})? Это действие нельзя отменить.
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn :disabled="deleting" @click="deleteDialog = false">Отмена</v-btn>
          <v-btn color="red" variant="flat" :loading="deleting" @click="confirmDelete">
            Удалить
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>