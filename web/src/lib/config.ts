/** Server-side base URL of the DeskFlow API. */
export const API_URL = (process.env.API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
