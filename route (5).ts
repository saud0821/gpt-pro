import { db } from "@/db";
import { chats, messages } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { ensureAppSchema } from "@/lib/ensure-schema";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureAppSchema();
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId");
  if (!userId) return Response.json({ error: "Missing userId" }, { status: 400 });
  try {
    const userChats = await db.select().from(chats).where(eq(chats.userId, userId)).orderBy(desc(chats.updatedAt));
    return Response.json({ chats: userChats });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Failed" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { userId, title } = await req.json();
    if (!userId) return Response.json({ error: "Missing userId" }, { status: 400 });
    const [newChat] = await db.insert(chats).values({
      userId,
      title: title || "New chat",
    }).returning();
    return Response.json({ chat: newChat });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Failed" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  await ensureAppSchema();
  const { searchParams } = new URL(req.url);
  const chatId = searchParams.get("chatId");
  if (!chatId) return Response.json({ error: "Missing chatId" }, { status: 400 });
  try {
    await db.delete(messages).where(eq(messages.chatId, chatId));
    await db.delete(chats).where(eq(chats.id, chatId));
    return Response.json({ ok: true });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Failed" }, { status: 500 });
  }
}
