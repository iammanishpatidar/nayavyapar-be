/**
 * Wraps a database operation with error handling
 */
export async function withDbErrorHandling<T>(
  operation: () => Promise<T>,
  errorMessage = "Database operation failed"
): Promise<T> {
  try {
    return await operation();
  } catch (error: unknown) {
    if (error instanceof Error) {
      // Check if it's a connection error
      if (
        error.message.includes("Can't reach database server") ||
        error.message.includes("P1001") ||
        error.message.includes("connection")
      ) {
        throw new Error(
          "Database connection failed. Please check:\n" +
            "1. Your DATABASE_URL in .env file\n" +
            "2. Network connectivity to the database server\n" +
            "3. Database server status\n" +
            `Original error: ${error.message}`
        );
      }
      throw new Error(`${errorMessage}: ${error.message}`);
    }
    throw new Error(`${errorMessage}: Unknown error`);
  }
}

