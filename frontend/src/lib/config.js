// Vite exposes VITE_ variables in the browser bundle. Use public URLs only.
const configuredApiUrl = import.meta.env.VITE_API_BASE_URL?.trim()

export const API_BASE_URL = (configuredApiUrl || '/api').replace(/\/+$/, '')
