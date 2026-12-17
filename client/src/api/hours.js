// Модуль для работы с API рабочих часов (server/hours.ts)

async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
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

export async function fetchHours() {
  return request('/hours')
}

export async function fetchHour(id) {
  return request(`/hour/${id}`)
}

// Часы выбранного документа (отсортированы по убыванию month документа)
export async function fetchHoursByDocument(documentId) {
  return request(`/hours/document/${documentId}`)
}

// Часы выбранного пользователя (отсортированы по убыванию month документа)
export async function fetchHoursByUser(userId) {
  return request(`/hours/user/${userId}`)
}

export async function createHour(hour) {
  return request('/hour', {
    method: 'POST',
    body: JSON.stringify(hour),
  })
}

export async function updateHour(id, hour) {
  return request(`/hour/${id}`, {
    method: 'POST',
    body: JSON.stringify(hour),
  })
}

export async function deleteHour(id) {
  return request(`/hour/${id}`, {
    method: 'DELETE',
  })
}