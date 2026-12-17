<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { POSITIONS, fetchUser, createUser, updateUser } from '../api/users'

const route = useRoute()
const router = useRouter()

// Режим: редактирование, если в маршруте указан числовой id (не "new")
const editingId = ref(null)

const form = reactive({
  name: '',
  position: POSITIONS[POSITIONS.length - 1],
  enabled: true,
})

const loading = ref(false)
const saving = ref(false)
const error = ref(null)

onMounted(async () => {
  const idParam = route.params.id
  if (idParam !== undefined) {
    const id = Number(idParam)
    if (!Number.isInteger(id) || id <= 0) {
      // Маршрут /user/new — добавление нового пользователя
      return
    }
    editingId.value = id
    loading.value = true
    try {
      const user = await fetchUser(id)
      form.name = user.name
      form.position = user.position
      form.enabled = user.enabled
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
    error.value = 'Укажите имя пользователя'
    return
  }

  saving.value = true
  try {
    const payload = {
      name: form.name.trim(),
      position: form.position,
      enabled: form.enabled,
    }
    if (editingId.value !== null) {
      await updateUser(editingId.value, payload)
    } else {
      await createUser(payload)
    }
    router.push({ name: 'user-list' })
  } catch (e) {
    error.value = e.message
  } finally {
    saving.value = false
  }
}

function cancel() {
  router.push({ name: 'user-list' })
}
</script>

<template>
  <v-container>
    <h1 class="text-h4 mb-4">
      {{ editingId !== null ? 'Редактирование пользователя' : 'Новый пользователь' }}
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
                label="Имя пользователя"
                required
                class="mb-2"
              />

              <v-select
                v-model="form.position"
                :items="POSITIONS"
                label="Должность"
                class="mb-2"
              />

              <v-switch
                v-model="form.enabled"
                label="Активен"
                color="primary"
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
