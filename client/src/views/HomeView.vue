<script setup>
import { onMounted, ref } from 'vue'
import { fetchGSheets } from '../api/gsheets'
import { showUsers, updateUserFromGSheet } from '../api/tools'
import { fetchGoogleAuthStatus, googleAuthUrl } from '../api/auth'

// Статус авторизации Google: null — ещё не загружен
const googleAuthorized = ref(null)
const loadingGoogleStatus = ref(false)

async function loadGoogleStatus() {
  loadingGoogleStatus.value = true
  try {
    const { authorized } = await fetchGoogleAuthStatus()
    googleAuthorized.value = authorized
  } catch {
    googleAuthorized.value = false
  } finally {
    loadingGoogleStatus.value = false
  }
}

// Переход на страницу согласия Google (редирект вернёт обратно)
function loginWithGoogle() {
  window.location.href = googleAuthUrl
}

const documents = ref([])
const selectedDocument = ref(null)
const employees = ref([])
const loadingDocuments = ref(false)
const loadingEmployees = ref(false)
const error = ref(null)
// Индекс сотрудника, для которого сейчас идёт обновление (null — никто)
const updatingIndex = ref(null)

// Список документов для выбора: отсортирован по убыванию month
async function loadDocuments() {
  loadingDocuments.value = true
  error.value = null
  try {
    const docs = await fetchGSheets()
    documents.value = [...docs].sort((a, b) => {
      // документы без month — в конец
      if (!a.month) return 1
      if (!b.month) return -1
      return b.month.localeCompare(a.month)
    })
  } catch (e) {
    error.value = e.message
  } finally {
    loadingDocuments.value = false
  }
}

onMounted(() => {
  loadDocuments()
  loadGoogleStatus()
})

// Загрузка сотрудников выбранного документа
async function loadEmployees() {
  if (selectedDocument.value == null) return
  loadingEmployees.value = true
  error.value = null
  try {
    employees.value = await showUsers(selectedDocument.value)
  } catch (e) {
    error.value = e.message
    employees.value = []
  } finally {
    loadingEmployees.value = false
  }
}

// Обновить сотрудника в таблице users и перечитать список
async function updateUser(user, index) {
  updatingIndex.value = index
  error.value = null
  try {
    await updateUserFromGSheet(user)
    await loadEmployees()
  } catch (e) {
    error.value = e.message
  } finally {
    updatingIndex.value = null
  }
}
</script>

<template>
  <v-container>
    <h1 class="text-h4 mb-4">Главная</h1>

    <!-- Авторизация Google -->
    <v-card class="mb-4" variant="outlined">
      <v-card-text class="d-flex flex-wrap align-center ga-3">
        <v-icon :color="googleAuthorized ? 'green' : 'grey'" size="28">mdi-google</v-icon>
        <div class="flex-grow-1">
          <div class="text-subtitle-1">Google-аккаунт</div>
          <div class="text-body-2 text-medium-emphasis">
            <template v-if="googleAuthorized === null">Проверяем статус…</template>
            <template v-else-if="googleAuthorized">Подключён — таблицы доступны</template>
            <template v-else>Не авторизован — войдите, чтобы работать с Google Sheets</template>
          </div>
        </div>
        <v-btn
          color="primary"
          prepend-icon="mdi-google"
          :loading="loadingGoogleStatus"
          @click="loginWithGoogle"
        >
          {{ googleAuthorized ? 'Переподключить Google' : 'Авторизоваться в Google' }}
        </v-btn>
      </v-card-text>
    </v-card>

    <v-alert v-if="error" type="error" closable class="mb-4" @click:close="error = null">
      {{ error }}
    </v-alert>

    <!-- Выбор документа и кнопка «Сотрудники» -->
    <div class="mb-4 d-flex flex-wrap ga-3 align-center">
      <v-select
        v-model="selectedDocument"
        :items="documents"
        item-title="name"
        item-value="id"
        label="Документ"
        style="max-width: 320px"
        :loading="loadingDocuments"
        clearable
        @update:model-value="employees = []"
      />

      <v-btn
        color="primary"
        prepend-icon="mdi-account-group"
        :disabled="selectedDocument == null"
        :loading="loadingEmployees"
        @click="loadEmployees"
      >
        Сотрудники
      </v-btn>
    </div>

    <!-- Список сотрудников -->
    <v-row v-if="selectedDocument != null">
      <v-col cols="12" lg="10" xl="8">
        <v-card>
          <v-progress-linear v-if="loadingEmployees" indeterminate color="primary" />

          <v-list v-if="employees.length && !loadingEmployees">
            <template v-for="(user, i) in employees" :key="`${user.name}-${user.position ?? ''}-${i}`">
              <v-divider v-if="i > 0" />

              <v-list-item>
                <v-list-item-title>
                  <span class="text-subtitle-1 font-weight-medium">{{ user.name }}</span>
                </v-list-item-title>
                <v-list-item-subtitle>
                  {{ user.position ?? '—' }}
                </v-list-item-subtitle>

                <template #append>
                  <v-chip
                    :color="user.should_be_updated ? 'orange' : 'green'"
                    size="small"
                    class="mr-2"
                  >
                    {{ user.should_be_updated ? 'Требует обновления' : 'Актуален' }}
                  </v-chip>

                  <!-- Обновить -->
                  <v-btn
                    v-if="user.should_be_updated"
                    color="primary"
                    variant="tonal"
                    size="small"
                    prepend-icon="mdi-refresh"
                    :loading="updatingIndex === i"
                    :disabled="updatingIndex !== null && updatingIndex !== i"
                    @click="updateUser(user, i)"
                  >
                    Обновить
                  </v-btn>
                </template>
              </v-list-item>
            </template>
          </v-list>

          <v-card-text v-else-if="!loadingEmployees">
            <v-empty-state
              icon="mdi-account-outline"
              text="Нажмите «Сотрудники», чтобы загрузить список."
            />
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>
