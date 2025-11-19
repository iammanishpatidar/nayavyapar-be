import { PrismaClient, Prisma } from "@prisma/client";

// PrismaClient is attached to the `global` object in development to prevent
// exhausting your database connection limit.
const globalForPrisma = global as unknown as { prisma: PrismaClient };

function buildDatabaseUrlFromParts(): string | undefined {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }

  const {
    DB_CONNECTION,
    DB_HOST,
    DB_PORT,
    DB_USER,
    DB_PASSWORD,
    DB_DATABASE,
    DB_SSL,
  } = process.env;

  if (
    DB_CONNECTION &&
    DB_HOST &&
    DB_PORT &&
    DB_USER &&
    DB_PASSWORD &&
    DB_DATABASE
  ) {
    const protocol = DB_CONNECTION.startsWith("postgres")
      ? DB_CONNECTION
      : `postgresql`;
    const username = encodeURIComponent(DB_USER);
    const password = encodeURIComponent(DB_PASSWORD);
    const sslQuery =
      DB_SSL && DB_SSL.toLowerCase() === "true" ? "?sslmode=require" : "";

    const url = `${protocol}://${username}:${password}@${DB_HOST}:${DB_PORT}/${DB_DATABASE}${sslQuery}`;
    process.env.DATABASE_URL = url;
    return url;
  }

  return undefined;
}

const resolvedDatabaseUrl = buildDatabaseUrlFromParts();

// Connection configuration
const connectionConfig: Prisma.PrismaClientOptions = {
  log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  datasources: resolvedDatabaseUrl
    ? {
        db: {
          url: resolvedDatabaseUrl,
        },
      }
    : undefined,
};

export const prisma =
  globalForPrisma.prisma || new PrismaClient(connectionConfig);

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

// Test database connection with retry logic
export async function testDatabaseConnection(
  retries = 3,
  delay = 2000
): Promise<boolean> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      // eslint-disable-next-line no-console
      console.log(`🔄 Attempting to connect to database... (Attempt ${attempt}/${retries})`);
      
      // Try to connect with timeout
      await Promise.race([
        prisma.$connect(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Connection timeout")), 10000)
        ),
      ]);

      // Test with a simple query
      await prisma.$queryRaw`SELECT 1`;
      
      // eslint-disable-next-line no-console
      console.log("✅ Database connection successful!");
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      if (attempt < retries) {
        // eslint-disable-next-line no-console
        console.warn(`⚠️  Connection attempt ${attempt} failed, retrying in ${delay}ms...`);
        // eslint-disable-next-line no-console
        console.warn(`   Error: ${errorMessage}`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      } else {
        // eslint-disable-next-line no-console
        console.error("❌ Database connection failed after all retries!");
        // eslint-disable-next-line no-console
        console.error("Error details:", errorMessage);
        
        // Provide specific guidance based on error
        if (errorMessage.includes("Can't reach database server") || errorMessage.includes("P1001")) {
          // eslint-disable-next-line no-console
          console.error("\n💡 Troubleshooting steps:");
          // eslint-disable-next-line no-console
          console.error("  1. Check Supabase dashboard - Is database paused? Resume it if needed");
          // eslint-disable-next-line no-console
          console.error("  2. Verify DATABASE_URL in .env file is correct");
          // eslint-disable-next-line no-console
          console.error("  3. Try using connection pooling (port 6543) instead of direct (5432)");
          // eslint-disable-next-line no-console
          console.error("  4. Check network/firewall settings");
          // eslint-disable-next-line no-console
          console.error("\n📖 See FIX_DATABASE_CONNECTION.md for detailed instructions");
        } else if (errorMessage.includes("authentication") || errorMessage.includes("password")) {
          // eslint-disable-next-line no-console
          console.error("\n💡 Password/authentication issue:");
          // eslint-disable-next-line no-console
          console.error("  1. Verify password in Supabase dashboard");
          // eslint-disable-next-line no-console
          console.error("  2. Ensure special characters are URL-encoded in DATABASE_URL");
          // eslint-disable-next-line no-console
          console.error("  3. Get fresh connection string from Supabase dashboard");
        }
        
        return false;
      }
    }
  }
  return false;
}

// Graceful shutdown
export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}

