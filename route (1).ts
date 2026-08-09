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
    const { email, password } = await req.json();
    if (!email || !password) {
      return Response.json({ error: "Missing fields" }, { status: 400 });
    }
    const found = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
    if (found.length === 0) {
      return Response.json({ error: "User not found" }, { status: 404 });
    }
    const user = found[0];
    if (user.provider !== "email") {
      return Response.json({ error: "Please sign in with Google" }, { status: 400 });
    }
    if (user.passwordHash !== hashPassword(password)) {
      return Response.json({ error: "Invalid password" }, { status: 401 });
    }
    return Response.json({ user });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Failed" }, { status: 500 });
  }
}
