import "reflect-metadata";
import "dotenv/config";
import { createApp } from "./server";
import { testDatabaseConnection } from "./lib/prisma";

const port = Number(process.env.PORT ?? 4001);
const app = createApp();

// Test database connection on startup
testDatabaseConnection()
  .then((connected) => {
    if (connected) {
      // eslint-disable-next-line no-console
      console.log("📊 Database is ready to use");
    } else {
      // eslint-disable-next-line no-console
      console.log("⚠️  Server will start but database operations may fail");
    }
  })
  .catch((error) => {
    // eslint-disable-next-line no-console
    console.error("❌ Failed to test database connection:", error);
  });

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`NaYaVyapar API listening on http://localhost:${port}`);
  // eslint-disable-next-line no-console
  console.log(`📚 Swagger Documentation: http://localhost:${port}/api/docs`);
  // eslint-disable-next-line no-console
  console.log(`Health check: http://localhost:${port}/health`);
  // eslint-disable-next-line no-console
  console.log(`Auth endpoints: http://localhost:${port}/api/auth`);
}).on("error", (error: NodeJS.ErrnoException) => {
  // eslint-disable-next-line no-console
  console.error("Failed to start server:", error);
  if (error.code === "EADDRINUSE") {
    // eslint-disable-next-line no-console
    console.error(`Port ${port} is already in use. Please use a different port.`);
  }
  process.exit(1);
});

