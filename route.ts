import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ensureAppSchema } from "@/lib/ensure-schema";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await ensureAppSchema();
    const { email, name, avatar } = await req.json();
    if (!email || !name) {
      return Response.json({ error: "Missing fields" }, { status: 400 });
    }
    const found = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
    if (found.length > 0) {
      return Response.json({ user: found[0] });
    }
    const [newUser] = await db.insert(users).values({
      email: email.toLowerCase(),
      name,
      avatar: avatar || null,
      provider: "google",
    }).returning();
    return Response.json({ user: newUser });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Failed" }, { status: 500 });
  }
}
