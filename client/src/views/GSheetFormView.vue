<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { STATUSES, fetchGSheet, createGSheet, updateGSheet, statusLabel } from '../api/gsheets'

const route = useRoute()
const router = useRouter()

// Режим: редактирование, если в маршруте указан числовой id (не "new")
const editingId = ref(null)

const form = reactive({
  name: '',
  url: '',
  status: 'created',
})

const loading = ref(false)
const saving = ref(false)
const error = ref(null)

const statusItems = computed(() =>
  STATUSES.map((s) => ({ value: s, title: statusLabel(s) })),
)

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
    } catch (e) {
      error.value = e.message
    } finally {
      loading.value = false
    }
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

  saving.value = true
  try {
    const payload = {
      name: form.name.trim(),
      url: form.url.trim(),
      status: form.status,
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
