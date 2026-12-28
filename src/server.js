import { createApp } from "./app.js";
import { connectToDatabase } from "./config/db.js";
import { env } from "./config/env.js";

const app = createApp();

async function startServer() {
  try {
    if (env.mongodbUri) {
      await connectToDatabase();
    } else {
      console.warn(
        "Warning: MONGODB_URI is empty. Configure app/.env before handling database requests."
      );
    }

    app.listen(env.port, () => {
      console.log(`Bechedaw.com API listening on port ${env.port}`);
    });
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

startServer();

export default app;
