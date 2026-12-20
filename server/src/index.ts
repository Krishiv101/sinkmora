import { createApp } from './app';

const app = await createApp();
const port = await app.listen();
console.log(`[sinkmora] server on http://localhost:${port}  (storage: ${app.store.kind})`);

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    console.log(`[sinkmora] ${sig}, saving and shutting down`);
    await app.close();
    process.exit(0);
  });
}
