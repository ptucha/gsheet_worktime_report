// Модуль для работы с API инструментов (server/tools.ts)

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

// Список сотрудников из Google-таблицы выбранного документа.
// id из BIGSERIAL-колонки приходит из API строкой, поэтому приводим к числу:
// сервер принимает только целое положительное число.
export async function showUsers(documentId) {
  return request('/tool/show_users', {
    method: 'POST',
    body: JSON.stringify({ id: Number(documentId) }),
  })
}

// Обновить/создать сотрудника в таблице users по данным из Google-таблицы
export async function updateUserFromGSheet(user) {
  return request('/gsheet/update', {
    method: 'POST',
    body: JSON.stringify({ name: user.name, position: user.position }),
  })
}
