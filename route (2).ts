import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { createHash } from "crypto";
import { ensureAppSchema } from "@/lib/ensure-schema";

export const dynamic = "force-dynamic";

function hashPassword(p: string) {
  return createHash("sha256").update(p).digest("hex");
}

export async function POST(req: Request) {
  try {
    await ensureAppSchema();
    const { email, password, name } = await req.json();
    if (!email || !password || !name) {
      return Response.json({ error: "Missing fields" }, { status: 400 });
    }
    const existingCheck = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
    if (existingCheck.length > 0) {
      return Response.json({ error: "User already exists" }, { status: 400 });
    }

    const [newUser] = await db.insert(users).values({
      email: email.toLowerCase(),
      name,
      passwordHash: hashPassword(password),
      provider: "email",
    }).returning();

    return Response.json({ user: newUser });
  } catch (e: any) {
    console.error(e);
    return Response.json({ error: "Failed to signup" }, { status: 500 });
  }
}
