import axios from 'axios'

/** Turns anything thrown (Axios error, Error, string) into a short message for the UI. */
export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    if (err.code === 'ERR_NETWORK') return 'Нема врска со серверот. Проверете дали работи и дали е достапен.'
    const data = err.response?.data as { detail?: unknown; message?: unknown } | undefined
    const detail = data?.detail ?? data?.message
    if (typeof detail === 'string') return detail
    if (err.response) return `Грешка на серверот (${err.response.status})`
    return err.message
  }
  if (err instanceof Error) return err.message
  return String(err)
}
