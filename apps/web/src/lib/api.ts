import { createApiClient, localStorageTokenStore } from '@neuroncrm/api-client';

// In dev the Vite proxy forwards /api/* to http://localhost:4000, so the
// client uses a relative baseUrl. In production we'd point at the public
// API origin via VITE_API_URL.
const baseUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api';

export const api = createApiClient({ baseUrl, tokens: localStorageTokenStore });
