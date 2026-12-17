<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { fetchUsers, deleteUser } from '../api/users'

const router = useRouter()
const users = ref([])
const loading = ref(false)
const error = ref(null)

// Диалог подтверждения удаления
const deleteDialog = ref(false)
const deletingUser = ref(null)
const deleting = ref(false)

// Сортировка по убыванию id
async function load() {
  loading.value = true
  error.value = null
  try {
    const rows = await fetchUsers()
    users.value = [...rows].sort((a, b) => b.id - a.id)
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

onMounted(load)

function askDelete(user) {
  deletingUser.value = user
  deleteDialog.value = true
}

async function confirmDelete() {
  if (!deletingUser.value) return
  deleting.value = true
  try {
    await deleteUser(deletingUser.value.id)
    deleteDialog.value = false
    deletingUser.value = null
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
    <h1 class="text-h4 mb-4">Пользователи</h1>

    <v-alert v-if="error" type="error" closable class="mb-4" @click:close="error = null">
      {{ error }}
    </v-alert>

    <!-- Кнопка «Добавить» над списком -->
    <div class="mb-4">
      <v-btn color="primary" prepend-icon="mdi-plus" :to="{ name: 'user-form' }">
        Добавить
      </v-btn>
    </div>

    <!-- Список пользователей -->
    <v-row justify="center">
      <v-col cols="12" md="10" lg="8">
        <v-card>
          <v-progress-linear v-if="loading" indeterminate color="primary" />

          <v-list v-if="users.length && !loading">
            <template v-for="(user, i) in users" :key="user.id">
              <v-divider v-if="i > 0" />

              <v-list-item>
                <v-list-item-title>
                  <span class="text-subtitle-1 font-weight-medium">{{ user.name }}</span>
                </v-list-item-title>
                <v-list-item-subtitle>
                  id: {{ user.id }} · {{ user.position }}
                </v-list-item-subtitle>

                <template #append>
                  <v-chip
                    :color="user.enabled ? 'green' : 'grey'"
                    size="small"
                    class="mr-2"
                  >
                    {{ user.enabled ? 'Активен' : 'Отключён' }}
                  </v-chip>

                  <!-- Редактировать -->
                  <v-btn
                    icon="mdi-pencil"
                    color="primary"
                    variant="text"
                    density="comfortable"
                    title="Редактировать"
                    :to="{ name: 'user-form', params: { id: user.id } }"
                  />

                  <!-- Удалить -->
                  <v-btn
                    icon="mdi-delete"
                    color="red"
                    variant="text"
                    density="comfortable"
                    title="Удалить"
                    @click="askDelete(user)"
                  />
                </template>
              </v-list-item>
            </template>
          </v-list>

          <v-card-text v-else-if="!loading">
            <v-empty-state
              icon="mdi-account-outline"
              text="Пользователей пока нет. Добавьте первого."
            />
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <!-- Подтверждение удаления -->
    <v-dialog v-model="deleteDialog" max-width="420">
      <v-card>
        <v-card-title class="text-h6">Удалить пользователя?</v-card-title>
        <v-card-text>
          Вы действительно хотите удалить пользователя
          <strong>«{{ deletingUser?.name }}»</strong> (id: {{ deletingUser?.id }})?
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
