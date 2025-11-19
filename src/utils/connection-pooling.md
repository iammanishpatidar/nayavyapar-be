# Using Supabase Connection Pooling

If direct connection (port 5432) doesn't work, try connection pooling (port 6543).

## How to Get Connection Pooling URL

1. Go to Supabase Dashboard → Your Project
2. Project Settings → Database
3. Scroll to "Connection pooling" section
4. Copy the "Session mode" connection string
5. It will look like:
   ```
   postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres
   ```

## Update .env File

Replace your DATABASE_URL with the connection pooling URL.

## Benefits of Connection Pooling

- More reliable connections
- Better for serverless environments
- Handles connection limits better
- Often works when direct connection fails

