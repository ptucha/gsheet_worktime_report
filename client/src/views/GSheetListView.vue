<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  fetchGSheets,
  deleteGSheet,
  statusLabel,
  statusColor,
} from '../api/gsheets'

const router = useRouter()
const documents = ref([])
const loading = ref(false)
const error = ref(null)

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

    <!-- Кнопка «Добавить» над списком -->
    <div class="mb-4">
      <v-btn color="primary" prepend-icon="mdi-plus" :to="{ name: 'gsheet-form' }">
        Добавить
      </v-btn>
    </div>

    <!-- Список документов -->
    <v-row justify="center">
      <v-col cols="12" md="10" lg="8">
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
