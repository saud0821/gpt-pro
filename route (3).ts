import { db } from "@/db";
import { chats, messages } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ensureAppSchema } from "@/lib/ensure-schema";

export const dynamic = "force-dynamic";

function isImageRequest(text: string) {
  const lower = text.toLowerCase();
  return (
    lower.includes("create image") ||
    lower.includes("generate image") ||
    lower.includes("make an image") ||
    lower.includes("draw ") ||
    lower.includes("create a picture") ||
    lower.includes("generate a picture") ||
    lower.includes("create an image") ||
    lower.includes("imagine ") ||
    lower.includes("/image") ||
    lower.includes("painting of") ||
    lower.includes("photo of") ||
    lower.includes("illustration of")
  );
}

function extractImagePrompt(text: string) {
  // clean up common prefixes
  let prompt = text
    .replace(/^(create|generate|make|draw|imagine)\s+(an?\s+)?(image|picture|photo|illustration|painting)\s+(of\s+)?/i, "")
    .replace(/^(create|generate)\s+image\s*/i, "")
    .trim();
  if (prompt.length < 5) prompt = text;
  return prompt.slice(0, 200);
}

function generateTextResponse(prompt: string, hasImage: boolean): string {
  const lower = prompt.toLowerCase();
  
  if (hasImage) {
    return `Absolutely! I've created an image based on your prompt: "${extractImagePrompt(prompt)}"\n\nSaudGPT can generate high-quality images in various styles - photorealistic, artistic, anime, 3D renders, and more. Let me know if you'd like any adjustments to the style, colors, or composition!`;
  }

  if (lower.includes("who are you") || lower.includes("what are you")) {
    return "I'm **SaudGPT** — your AI assistant built by Saud. I'm here to help you with writing, coding, brainstorming, learning, and of course, creating amazing images! I can understand context, remember our conversations, and generate visuals from your ideas.\n\nWhat would you like to do today?";
  }
  if (lower.includes("hello") || lower.includes("hi") || lower.includes("salam")) {
    return "Hello! 👋 I'm SaudGPT. Great to see you!\n\nI can help you with:\n• 💬 Answering questions and having conversations\n• 🎨 **Creating images** from your descriptions\n• 💻 Writing and debugging code\n• ✍️ Crafting emails, stories, and content\n• 🧠 Explaining complex topics\n\nWhat would you like to do?";
  }
  if (lower.includes("code") || lower.includes("program") || lower.includes("javascript") || lower.includes("python")) {
    return `I'd love to help with coding! Here's what I can do:\n\n\`\`\`javascript\n// Example: SaudGPT coding assistant\nfunction saudGPT() {\n  return {\n    name: "SaudGPT",\n    capabilities: ["chat", "image generation", "code"],\n    greet: () => "How can I help you code today?"\n  };\n}\n\`\`\`\n\nSend me your code, error message, or describe what you want to build - I'll provide clean, working solutions with explanations!`;
  }
  if (lower.includes("image") && !hasImage) {
    return "Yes! I can create images 🎨 Just say something like:\n\n• \"Create an image of a futuristic city at sunset\"\n• \"Generate a picture of a cute cat astronaut\"\n• \"Draw a minimalist logo for a coffee shop\"\n\nTry asking me to create any image you imagine!";
  }

  const responses = [
    `That's an interesting question about "${prompt.slice(0, 80)}"!\n\nAs SaudGPT, I'm designed to be helpful, creative, and accurate. Let me break this down for you:\n\n**Key Points:**\n• I can provide detailed explanations tailored to your level\n• I remember our conversation context within this chat\n• I can also generate images if you need visuals to go with it\n\nCould you tell me more about what specific aspect you'd like to explore?`,
    `Great question! 🚀\n\nHere's how I think about "${prompt.slice(0, 60)}":\n\nThis is something I can help you dive deep into. Whether you need a quick answer, a step-by-step guide, or even a visual representation (I can generate images too!), I've got you covered.\n\nWhat would you like to focus on next?`,
    `I love that you're asking about this! As SaudGPT, my goal is to make complex ideas simple.\n\nFor "${prompt.slice(0, 50)}...", here's my take:\n\nThe best approach is to start with the fundamentals and build up. I can also create diagrams or illustrations if that would help visualize the concept - just let me know!\n\nWould you like me to elaborate, give examples, or generate an image related to this?`
  ];
  return responses[Math.floor(Math.random() * responses.length)];
}

export async function POST(req: Request) {
  try {
    await ensureAppSchema();
    const { chatId, message, userId } = await req.json();
    if (!chatId || !message || !userId) {
      return Response.json({ error: "Missing fields" }, { status: 400 });
    }

    // Save user message
    const [userMsg] = await db.insert(messages).values({
      chatId,
      role: "user",
      content: message,
    }).returning();

    // Determine if image request
    const wantsImage = isImageRequest(message);
    let assistantContent = "";
    let imageUrl: string | null = null;

    if (wantsImage) {
      const imagePrompt = extractImagePrompt(message);
      const seed = Math.floor(Math.random() * 1000000);
      // Use Pollinations API for real image generation
      imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(imagePrompt)}?width=1024&height=1024&seed=${seed}&nologo=true&enhance=true`;
      assistantContent = generateTextResponse(message, true);
    } else {
      assistantContent = generateTextResponse(message, false);
    }

    // Save assistant message
    const [assistantMsg] = await db.insert(messages).values({
      chatId,
      role: "assistant",
      content: assistantContent,
      imageUrl: imageUrl,
    }).returning();

    // Update chat title if first message and updatedAt
    const existingMessages = await db.select().from(messages).where(eq(messages.chatId, chatId));
    if (existingMessages.length <= 2) {
      const title = message.slice(0, 50) + (message.length > 50 ? "..." : "");
      await db.update(chats).set({ title, updatedAt: new Date() }).where(eq(chats.id, chatId));
    } else {
      await db.update(chats).set({ updatedAt: new Date() }).where(eq(chats.id, chatId));
    }

    return Response.json({ userMessage: userMsg, assistantMessage: assistantMsg });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Failed to process chat" }, { status: 500 });
  }
}
