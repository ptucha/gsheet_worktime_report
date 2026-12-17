<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { STATUSES, fetchGSheet, createGSheet, updateGSheet, statusLabel } from '../api/gsheets'
import { fetchHoursByDocument, deleteHour } from '../api/hours'
import { fetchUsers } from '../api/users'

const route = useRoute()
const router = useRouter()

// Режим: редактирование, если в маршруте указан числовой id (не "new")
const editingId = ref(null)

const form = reactive({
  name: '',
  url: '',
  status: 'created',
  month: null,
})

// Рабочие часы этого документа (для блока под формой)
const hours = ref([])
const users = ref([])
const hoursLoading = ref(false)

// Диалог удаления записи часов
const deleteDialog = ref(false)
const deletingHour = ref(null)
const deleting = ref(false)

const loading = ref(false)
const saving = ref(false)
const error = ref(null)

const statusItems = computed(() =>
  STATUSES.map((s) => ({ value: s, title: statusLabel(s) })),
)

// Загрузка списка часов документа
async function loadHours() {
  if (editingId.value === null) return
  hoursLoading.value = true
  try {
    // Сортировка по убыванию month — на сервере (внутри одного документа она одна)
    const rows = await fetchHoursByDocument(editingId.value)
    hours.value = [...rows].sort((a, b) => b.id - a.id)
  } catch (e) {
    // блок часов второстепенный — ошибку не перекрываем формой, просто показываем
    error.value = e.message
  } finally {
    hoursLoading.value = false
  }
}

async function loadUsers() {
  const rows = await fetchUsers()
  const sorted = [...rows]
    .filter((u) => u.enabled)
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  users.value = [{ id: null, name: 'Все' }, ...sorted]
}

function userName(id) {
  if (id === null || id === undefined) return '—'
  const u = users.value.find((x) => x.id == id)
  return u ? u.name : `#${id}`
}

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
    await loadHours()
  } catch (e) {
    error.value = e.message
    deleteDialog.value = false
  } finally {
    deleting.value = false
  }
}

onMounted(async () => {
  const idParam = route.params.id
  if (idParam !== undefined) {
    const id = Number(idParam)
    if (!Number.isInteger(id) || id <= 0) {
      // Маршрут /gsheet/new — добавление нового документа
      return
    }
    editingId.value = id
    loading.value = true
    try {
      const doc = await fetchGSheet(id)
      form.name = doc.name
      form.url = doc.url
      form.status = doc.status
      // Сервер отдаёт месяц как 'YYYY-MM-01'; v-date-input работает с объектом Date
      form.month = doc.month ? new Date(`${doc.month}T00:00:00`) : null
    } catch (e) {
      error.value = e.message
    } finally {
      loading.value = false
    }

    // Часы документа — под формой (пользователи нужны для имён)
    try {
      await loadUsers()
    } catch {
      // имена пользователей не критичны
    }
    await loadHours()
  }
})

async function submit() {
  error.value = null
  if (!form.name.trim()) {
    error.value = 'Укажите название документа'
    return
  }
  if (!form.url.trim()) {
    error.value = 'Укажите ссылку на документ'
    return
  }
  if (!form.month) {
    error.value = 'Укажите месяц документа'
    return
  }

  saving.value = true
  try {
    // Приводим к виду YYYY-MM-01, которого ждёт сервер
    const y = form.month.getFullYear()
    const m = String(form.month.getMonth() + 1).padStart(2, '0')
    const payload = {
      name: form.name.trim(),
      url: form.url.trim(),
      status: form.status,
      month: `${y}-${m}-01`,
    }
    if (editingId.value !== null) {
      await updateGSheet(editingId.value, payload)
    } else {
      await createGSheet(payload)
    }
    router.push({ name: 'gsheet-list' })
  } catch (e) {
    error.value = e.message
  } finally {
    saving.value = false
  }
}

function cancel() {
  router.push({ name: 'gsheet-list' })
}
</script>

<template>
  <v-container>
    <h1 class="text-h4 mb-4">
      {{ editingId !== null ? 'Редактирование документа' : 'Новый документ' }}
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
              <v-text-field
                v-model="form.name"
                label="Название документа"
                required
                class="mb-2"
              />

              <v-text-field
                v-model="form.url"
                label="Ссылка на документ"
                required
                hint="URL Google-таблицы"
                persistent-hint
                class="mb-2"
              />

              <v-select
                v-model="form.status"
                :items="statusItems"
                label="Статус"
                class="mb-2"
              />

              <v-date-input
                v-model="form.month"
                label="Месяц"
                view-mode="months"
                prepend-icon=""
                prepend-inner-icon="mdi-calendar"
                hint="Месяц, к которому относится документ"
                persistent-hint
                clearable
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

        <!-- Рабочие часы этого документа -->
        <v-card v-if="editingId !== null" class="mt-4">
          <v-card-title class="d-flex align-center ga-2">
            Рабочие часы документа
            <v-spacer />
            <!-- Добавить новую запись с уже указанным документом -->
            <v-btn
              size="small"
              color="primary"
              variant="flat"
              prepend-icon="mdi-plus"
              :to="{
                name: 'hour-form',
                params: { id: 'new' },
                query: { document: editingId },
              }"
            >
              Добавить
            </v-btn>
          </v-card-title>

          <v-progress-linear v-if="hoursLoading" indeterminate color="primary" />

          <v-list v-if="hours.length && !hoursLoading" density="compact">
            <template v-for="(hour, i) in hours" :key="hour.id">
              <v-divider v-if="i > 0" />

              <v-list-item>
                <v-list-item-title>
                  {{ userName(hour.user_id) }}
                  <span class="ml-2 text-medium-emphasis">{{ hour.hours }} ч</span>
                </v-list-item-title>
                <v-list-item-subtitle>id: {{ hour.id }}</v-list-item-subtitle>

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

          <v-card-text v-else-if="!hoursLoading">
            <v-empty-state
              icon="mdi-clock-outline"
              text="Рабочих часов по этому документу пока нет."
            />
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <!-- Подтверждение удаления записи часов -->
    <v-dialog v-model="deleteDialog" max-width="420">
      <v-card>
        <v-card-title class="text-h6">Удалить запись?</v-card-title>
        <v-card-text>
          Удалить <strong>«{{ deletingHour?.hours }} ч ({{ userName(deletingHour?.user_id) }})»</strong>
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
