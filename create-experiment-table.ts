import { Client } from 'pg';

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required');
  }
  const client = new Client({
    connectionString,
  });
  await client.connect();
  
  await client.query(`
    CREATE TABLE IF NOT EXISTS "experiment" (
      "id" text PRIMARY KEY,
      "landingPageId" text NOT NULL REFERENCES "landing_page"("id") ON DELETE CASCADE,
      "name" text NOT NULL,
      "status" text NOT NULL DEFAULT 'Running',
      "variants" jsonb NOT NULL,
      "startDate" timestamp NOT NULL DEFAULT NOW(),
      "highlighted" text,
      "createdAt" timestamp NOT NULL DEFAULT NOW(),
      "updatedAt" timestamp NOT NULL DEFAULT NOW()
    );
  `);
  
  console.log("Table created successfully");
  await client.end();
}

main().catch(console.error);
