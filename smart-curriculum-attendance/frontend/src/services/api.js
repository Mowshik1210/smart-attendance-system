import axios from 'axios'

const TOKEN_KEY = 'scaa_token'

// Empty base URL => same-origin requests, proxied to the backend by Vite in dev.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
})

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

let onUnauthorized = null
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler
}

api.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    // An expired/invalid token anywhere in the app forces a clean sign-out,
    // except on the login request itself where the message must be shown.
    if (status === 401 && !error.config?.url?.includes('/api/auth/login')) {
      tokenStore.clear()
      if (onUnauthorized) onUnauthorized()
    }
    return Promise.reject(error)
  },
)

/** Turn any axios failure into a friendly, user-readable sentence. */
export function readError(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.code === 'ECONNABORTED') {
    return 'The request timed out. Please check your connection and try again.'
  }
  if (!error?.response) {
    return 'Unable to reach the server. Please check your connection and try again.'
  }
  const { status, data } = error.response
  if (data?.errors?.length) {
    return data.errors.map((item) => `${item.field}: ${item.message}`).join(', ')
  }
  if (typeof data?.detail === 'string') return data.detail
  if (Array.isArray(data?.detail) && data.detail[0]?.msg) return data.detail[0].msg
  if (status === 403) return 'You do not have permission to perform this action.'
  if (status === 404) return 'The requested record was not found.'
  if (status === 409) return 'This conflicts with an existing record.'
  if (status >= 500) return 'The server had a problem completing this request.'
  return fallback
}

/** Download a file from an authenticated endpoint (CSV/PDF exports). */
export async function downloadFile(url, fallbackName) {
  // UI demo mode: create a small presentation CSV locally instead of calling FastAPI.
  if (localStorage.getItem('scaa_demo_role')) {
    const csv = [
      ['Attendance Report'],
      ['Mode', 'UI Demo'],
      [],
      ['Roll Number', 'Student Name', 'Total', 'Present', 'Absent', 'Late', 'Percentage', 'Status'],
      ['717825E111', 'Bhuvaneswari L', '30', '26', '3', '1', '90.0', 'SAFE'],
      ['717825E112', 'Hariharan C', '30', '25', '4', '1', '86.67', 'SAFE'],
      ['717825E113', 'Pradeepa S', '30', '24', '5', '1', '83.33', 'SAFE'],
    ].map((row) => row.join(',')).join('\n')
    const blobUrl = window.URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = blobUrl
    link.download = fallbackName || 'Attendance_Report.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(blobUrl)
    return link.download
  }

  const response = await api.get(url, { responseType: 'blob' })
  const disposition = response.headers['content-disposition'] || ''
  const match = disposition.match(/filename="?([^"]+)"?/)
  const filename = match ? match[1] : fallbackName

  const blobUrl = window.URL.createObjectURL(new Blob([response.data]))
  const link = document.createElement('a')
  link.href = blobUrl
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(blobUrl)
  return filename
}

export default api
