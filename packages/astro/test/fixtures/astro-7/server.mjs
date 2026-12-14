import { createApp } from 'astro/app/entrypoint';

export { default as options } from 'virtual:c15t/options';

// Render the built page and its separate island request without a server.
export const app = createApp();
