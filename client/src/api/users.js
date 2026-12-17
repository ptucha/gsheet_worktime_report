// Модуль для работы с API пользователей (server/users.ts)
// Пути на сервере уже содержат префикс /api, поэтому здесь он прописан целиком

export const POSITIONS = [
  'Ведущий инженер-программист',
  'Инженер-программист I категории',
  'Инженер-программист',
]

async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    let message = `Ошибка ${res.status}`
    try {
      const body = await res.json()
      if (body.error) message = body.error
    } catch {
      // тело ответа не JSON — оставляем стандартное сообщение
    }
    throw new Error(message)
  }
  if (res.status === 204) return null
  return res.json()
}

export async function fetchUsers() {
  return request('/api/users')
}

export async function fetchUser(id) {
  return request(`/api/user/${id}`)
}

export async function createUser(user) {
  return request('/api/user', {
    method: 'POST',
    body: JSON.stringify(user),
  })
}

export async function updateUser(id, user) {
  return request(`/api/user/${id}`, {
    method: 'POST',
    body: JSON.stringify(user),
  })
}

export async function deleteUser(id) {
  return request(`/api/user/${id}`, {
    method: 'DELETE',
  })
}
