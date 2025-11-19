import { PrismaClient } from "@prisma/client";

/**
 * Test database connection with detailed error information
 */
async function testConnection() {
  const dbUrl = process.env.DATABASE_URL;

  // eslint-disable-next-line no-console
  console.log("\n=== Database Connection Test ===\n");

  if (!dbUrl) {
    // eslint-disable-next-line no-console
    console.error("❌ DATABASE_URL is not set in .env file");
    return;
  }

  // eslint-disable-next-line no-console
  console.log("📋 Connection String Analysis:");
  
  // Parse the connection string
  try {
    const url = new URL(dbUrl);
    // eslint-disable-next-line no-console
    console.log(`  Protocol: ${url.protocol}`);
    // eslint-disable-next-line no-console
    console.log(`  Host: ${url.hostname}`);
    // eslint-disable-next-line no-console
    console.log(`  Port: ${url.port || "5432 (default)"}`);
    // eslint-disable-next-line no-console
    console.log(`  Database: ${url.pathname.substring(1)}`);
    // eslint-disable-next-line no-console
    console.log(`  Username: ${url.username}`);
    // eslint-disable-next-line no-console
    console.log(`  Password: ${url.password ? "***" + url.password.slice(-4) : "NOT SET"}`);
    
    // Check for special characters in password
    const password = url.password;
    if (password) {
      const hasSpecialChars = /[@#$%&*()!]/.test(password);
      // eslint-disable-next-line no-console
      console.log(`  Password has special chars: ${hasSpecialChars}`);
      if (hasSpecialChars) {
        // eslint-disable-next-line no-console
        console.log("  ⚠️  Special characters in password should be URL-encoded");
      }
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("  ❌ Invalid URL format:", error instanceof Error ? error.message : error);
  }

  // eslint-disable-next-line no-console
  console.log("\n🔄 Attempting connection...\n");

  const prisma = new PrismaClient({
    log: ["error"],
  });

  try {
    await prisma.$connect();
    // eslint-disable-next-line no-console
    console.log("✅ Connection successful!");
    await prisma.$disconnect();
  } catch (error: unknown) {
    // eslint-disable-next-line no-console
    console.error("❌ Connection failed!\n");
    
    if (error instanceof Error) {
      // eslint-disable-next-line no-console
      console.error("Error message:", error.message);
      
      // Check for specific error types
      if (error.message.includes("Can't reach database server")) {
        // eslint-disable-next-line no-console
        console.error("\n💡 Possible issues:");
        // eslint-disable-next-line no-console
        console.error("  1. Database server is not running or paused (check Supabase dashboard)");
        // eslint-disable-next-line no-console
        console.error("  2. Network/firewall blocking connection");
        // eslint-disable-next-line no-console
        console.error("  3. Incorrect hostname or port");
      } else if (error.message.includes("authentication failed") || error.message.includes("password")) {
        // eslint-disable-next-line no-console
        console.error("\n💡 Possible issues:");
        // eslint-disable-next-line no-console
        console.error("  1. Incorrect password");
        // eslint-disable-next-line no-console
        console.error("  2. Password not properly URL-encoded");
        // eslint-disable-next-line no-console
        console.error("  3. Username is incorrect");
      } else if (error.message.includes("does not exist")) {
        // eslint-disable-next-line no-console
        console.error("\n💡 Possible issues:");
        // eslint-disable-next-line no-console
        console.error("  1. Database name is incorrect");
        // eslint-disable-next-line no-console
        console.error("  2. Database has not been created");
      }
    }
    
    await prisma.$disconnect();
  }
}

// Run if called directly
if (require.main === module) {
  testConnection()
    .then(() => process.exit(0))
    .catch((error) => {
      // eslint-disable-next-line no-console
      console.error("Unexpected error:", error);
      process.exit(1);
    });
}

export { testConnection };

