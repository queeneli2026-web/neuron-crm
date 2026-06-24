import { buildServer } from './app';

const { config } = await import('./config');

const app = buildServer();

const start = async (): Promise<void> => {
  try {
    await app.listen({ host: config.API_HOST, port: config.API_PORT });
    app.log.info(
      `NeuronCRM API listening on http://${config.API_HOST}:${config.API_PORT} (env=${config.NODE_ENV})`,
    );
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();

// Graceful shutdown
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    app.log.info(`Received ${sig}, shutting down…`);
    try {
      await app.close();
      process.exit(0);
    } catch (err) {
      app.log.error(err);
      process.exit(1);
    }
  });
}
