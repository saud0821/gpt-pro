import { db } from "@/db";
import { messages } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { ensureAppSchema } from "@/lib/ensure-schema";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    await ensureAppSchema();
    const msgs = await db.select().from(messages).where(eq(messages.chatId, id)).orderBy(asc(messages.createdAt));
    return Response.json({ messages: msgs });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Failed" }, { status: 500 });
  }
}
