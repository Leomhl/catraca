import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { pool } from "./db.ts";

const server = createApp().listen(config.port, (error) => {
  if (error) throw error;
  console.log(`Catraca ouvindo na porta ${config.port}`);
});

process.on("SIGTERM", () => {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  server.closeIdleConnections();
});
