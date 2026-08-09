import { db } from "@/db";
import { sql } from "drizzle-orm";

let ensured = false;
let ensuring: Promise<void> | null = null;

export async function ensureAppSchema() {
  if (ensured) return;
  if (ensuring) return ensuring;

  ensuring = (async () => {
    await db.execute(sql`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email varchar(320) NOT NULL UNIQUE,
        name varchar(200) NOT NULL,
        avatar text,
        provider varchar(20) NOT NULL DEFAULT 'email',
        password_hash text,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS chats (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title varchar(500) NOT NULL DEFAULT 'New chat',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS messages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        chat_id uuid NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
        role varchar(20) NOT NULL,
        content text NOT NULL,
        image_url text,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    ensured = true;
  })();

  return ensuring;
}
