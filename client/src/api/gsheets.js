// Модуль для работы с API GSheet-документов (server/gsheets.ts)

export const STATUSES = ['created', 'inprogress', 'done']

const STATUS_LABELS = {
  created: 'Создан',
  inprogress: 'В работе',
  done: 'Завершён',
}

export function statusLabel(status) {
  return STATUS_LABELS[status] ?? status
}

export function statusColor(status) {
  switch (status) {
    case 'created':
      return 'grey'
    case 'inprogress':
      return 'blue'
    case 'done':
      return 'green'
    default:
      return 'grey'
  }
}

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

export async function fetchGSheets() {
  return request('/gsheets')
}

export async function fetchGSheet(id) {
  return request(`/gsheet/${id}`)
}

export async function createGSheet(doc) {
  return request('/gsheet', {
    method: 'POST',
    body: JSON.stringify(doc),
  })
}

export async function updateGSheet(id, doc) {
  return request(`/gsheet/${id}`, {
    method: 'POST',
    body: JSON.stringify(doc),
  })
}

export async function deleteGSheet(id) {
  return request(`/gsheet/${id}`, {
    method: 'DELETE',
  })
}

// Создать копию Google-таблицы документа.
// name необязателен: без него сервер назовёт копию «Отчет <месяц> <год>»
export async function copyGSheet(id, name) {
  return request(`/gsheet/${id}/copy`, {
    method: 'POST',
    body: JSON.stringify(name ? { name } : {}),
  })
}
