<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  fetchGSheets,
  deleteGSheet,
  copyGSheet,
  statusLabel,
  statusColor,
} from '../api/gsheets'

const router = useRouter()
const documents = ref([])
const loading = ref(false)
const error = ref(null)

// Идёт копирование: id документа (для кнопки в строке) или 'empty' (для «Создать пустой отчёт»)
const copying = ref(null)

// Диалог подтверждения удаления
const deleteDialog = ref(false)
const deletingDoc = ref(null) // документ, который удаляем
const deleting = ref(false)

// Сортировка по убыванию id
async function load() {
  loading.value = true
  error.value = null
  try {
    const rows = await fetchGSheets()
    documents.value = [...rows].sort((a, b) => b.id - a.id)
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

onMounted(load)

// Месяц: 'YYYY-MM-01' от сервера → 'март 2025 г.'
function formatMonth(value) {
  if (!value) return '—'
  return new Date(`${value}T00:00:00`).toLocaleString('ru-RU', {
    month: 'long',
    year: 'numeric',
  })
}

// Создать копию документа
async function copyDocument(doc) {
  copying.value = doc.id
  error.value = null
  try {
    await copyGSheet(doc.id)
    await load()
  } catch (e) {
    error.value = e.message
  } finally {
    copying.value = null
  }
}

// Создать пустой отчёт: копия документа с самым большим id
async function createEmptyReport() {
  const latest = documents.value[0] // список отсортирован по убыванию id
  if (!latest) return
  copying.value = 'empty'
  error.value = null
  try {
    await copyGSheet(latest.id)
    await load()
  } catch (e) {
    error.value = e.message
  } finally {
    copying.value = null
  }
}

function askDelete(doc) {
  deletingDoc.value = doc
  deleteDialog.value = true
}

async function confirmDelete() {
  if (!deletingDoc.value) return
  deleting.value = true
  try {
    await deleteGSheet(deletingDoc.value.id)
    deleteDialog.value = false
    deletingDoc.value = null
    await load()
  } catch (e) {
    error.value = e.message
    deleteDialog.value = false
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <v-container>
    <h1 class="text-h4 mb-4">Документы GSheet</h1>

    <v-alert v-if="error" type="error" closable class="mb-4" @click:close="error = null">
      {{ error }}
    </v-alert>

    <!-- Кнопки действий над списком -->
    <div class="mb-4 d-flex flex-wrap ga-3">
      <v-btn color="primary" prepend-icon="mdi-plus" :to="{ name: 'gsheet-form' }">
        Добавить
      </v-btn>

      <v-btn
        color="primary"
        variant="tonal"
        prepend-icon="mdi-file-plus-outline"
        :disabled="documents.length === 0 || (copying !== null && copying !== 'empty')"
        :loading="copying === 'empty'"
        @click="createEmptyReport"
      >
        Создать пустой отчёт
      </v-btn>
    </div>

    <!-- Список документов -->
    <v-row>
      <v-col cols="12" lg="10" xl="8">
        <v-card>
          <v-progress-linear v-if="loading" indeterminate color="primary" />

          <v-list v-if="documents.length && !loading">
            <template v-for="(doc, i) in documents" :key="doc.id">
              <v-divider v-if="i > 0" />

              <v-list-item>
                <v-list-item-title>
                  <span class="text-subtitle-1 font-weight-medium">{{ doc.name }}</span>
                </v-list-item-title>
                <v-list-item-subtitle>
                  id: {{ doc.id }} · {{ formatMonth(doc.month) }}
                  <a
                    v-if="doc.url"
                    :href="doc.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="ml-2"
                  >
                    {{ doc.url }}
                  </a>
                </v-list-item-subtitle>

                <template #append>
                  <v-chip :color="statusColor(doc.status)" size="small" class="mr-2">
                    {{ statusLabel(doc.status) }}
                  </v-chip>

                  <!-- Копировать -->
                  <v-btn
                    icon="mdi-content-copy"
                    color="primary"
                    variant="text"
                    density="comfortable"
                    title="Создать пустой отчёт"
                    :loading="copying === doc.id"
                    :disabled="copying !== null && copying !== doc.id"
                    @click="copyDocument(doc)"
                  />

                  <!-- Редактировать -->
                  <v-btn
                    icon="mdi-pencil"
                    color="primary"
                    variant="text"
                    density="comfortable"
                    title="Редактировать"
                    :to="{ name: 'gsheet-form', params: { id: doc.id } }"
                  />

                  <!-- Удалить -->
                  <v-btn
                    icon="mdi-delete"
                    color="red"
                    variant="text"
                    density="comfortable"
                    title="Удалить"
                    @click="askDelete(doc)"
                  />
                </template>
              </v-list-item>
            </template>
          </v-list>

          <v-card-text v-else-if="!loading">
            <v-empty-state
              icon="mdi-file-document-outline"
              text="Документов пока нет. Добавьте первый."
            />
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <!-- Подтверждение удаления -->
    <v-dialog v-model="deleteDialog" max-width="420">
      <v-card>
        <v-card-title class="text-h6">Удалить документ?</v-card-title>
        <v-card-text>
          Вы действительно хотите удалить документ
          <strong>«{{ deletingDoc?.name }}»</strong> (id: {{ deletingDoc?.id }})?
          Это действие нельзя отменить.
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
