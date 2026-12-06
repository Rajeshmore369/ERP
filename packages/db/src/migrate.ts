import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ownerPool, closePools } from './connection.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runMigrations(): Promise<string[]> {
  const client = await ownerPool.connect();
  const applied: string[] = [];

  try {
    // Create migrations tracking table
    await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id SERIAL PRIMARY KEY,
        name TEXT UNIQUE NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // Determine migrations folder path
    let migrationsDir = path.resolve(__dirname, '../migrations');
    if (!fs.existsSync(migrationsDir)) {
      migrationsDir = path.resolve(process.cwd(), 'packages/db/migrations');
    }
    if (!fs.existsSync(migrationsDir)) {
      migrationsDir = path.resolve(process.cwd(), 'migrations');
    }

    const files = fs.readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const existingRes = await client.query('SELECT name FROM _migrations');
    const existing = new Set(existingRes.rows.map((r: { name: string }) => r.name));

    for (const file of files) {
      if (existing.has(file)) {
        continue;
      }

      console.log(`Applying migration: ${file}...`);
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO _migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        applied.push(file);
        console.log(`Successfully applied: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`Migration ${file} failed:`, err);
        throw err;
      }
    }

    return applied;
  } finally {
    client.release();
  }
}

// CLI execution
if (process.argv[1] === __filename) {
  runMigrations()
    .then((applied) => {
      console.log(`Migration complete. Applied ${applied.length} migration(s).`);
      return closePools();
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
