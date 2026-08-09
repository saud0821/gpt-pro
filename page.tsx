"use client";

import { useEffect, useState, useRef } from "react";

type User = {
  id: string;
  email: string;
  name: string;
  avatar?: string | null;
  provider: string;
};

type Chat = {
  id: string;
  title: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
};

type Message = {
  id: string;
  chatId: string;
  role: "user" | "assistant";
  content: string;
  imageUrl?: string | null;
  createdAt: string;
};

export default function SaudGPT() {
  const [user, setUser] = useState<User | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup" | "google">("signin");
  const [authForm, setAuthForm] = useState({ email: "", password: "", name: "" });
  const [googleForm, setGoogleForm] = useState({ email: "", name: "" });
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load user from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("saudgpt_user");
    if (saved) {
      try {
        setUser(JSON.parse(saved));
      } catch {}
    }
  }, []);

  // Fetch chats when user changes
  useEffect(() => {
    if (!user) {
      setChats([]);
      setActiveChatId(null);
      setMessages([]);
      return;
    }
    fetchChats();
  }, [user]);

  // Fetch messages when active chat changes
  useEffect(() => {
    if (!activeChatId) {
      setMessages([]);
      return;
    }
    fetchMessages(activeChatId);
  }, [activeChatId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isGenerating]);

  const fetchChats = async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/chats?userId=${user.id}`);
      const data = await res.json();
      if (data.chats) setChats(data.chats);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchMessages = async (chatId: string) => {
    try {
      const res = await fetch(`/api/chats/${chatId}/messages`);
      const data = await res.json();
      if (data.messages) setMessages(data.messages);
    } catch (e) {
      console.error(e);
    }
  };

  const createNewChat = async () => {
    if (!user) {
      setShowAuth(true);
      return;
    }
    try {
      const res = await fetch("/api/chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, title: "New chat" }),
      });
      const data = await res.json();
      if (data.chat) {
        setChats((prev) => [data.chat, ...prev]);
        setActiveChatId(data.chat.id);
        setMessages([]);
        inputRef.current?.focus();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleSelectChat = (id: string) => {
    setActiveChatId(id);
    if (window.innerWidth < 768) setSidebarOpen(false);
  };

  const handleDeleteChat = async (e: React.MouseEvent, chatId: string) => {
    e.stopPropagation();
    try {
      await fetch(`/api/chats?chatId=${chatId}`, { method: "DELETE" });
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      if (activeChatId === chatId) {
        setActiveChatId(null);
        setMessages([]);
      }
    } catch {}
  };

  const handleSend = async () => {
    if (!input.trim() || isGenerating) return;
    if (!user) {
      setShowAuth(true);
      return;
    }

    let chatId = activeChatId;
    if (!chatId) {
      // create chat first
      try {
        const res = await fetch("/api/chats", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: user.id, title: input.slice(0, 50) }),
        });
        const data = await res.json();
        if (data.chat) {
          chatId = data.chat.id;
          setActiveChatId(chatId);
          setChats((prev) => [data.chat, ...prev]);
        }
      } catch {}
    }
    if (!chatId) return;

    const userMsgContent = input;
    setInput("");
    setIsGenerating(true);

    // Optimistic user message
    const tempUserMsg: Message = {
      id: "temp-" + Date.now(),
      chatId,
      role: "user",
      content: userMsgContent,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId, message: userMsgContent, userId: user.id }),
      });
      const data = await res.json();
      if (data.assistantMessage) {
        setMessages((prev) => [...prev.filter((m) => !m.id.startsWith("temp-")), data.userMessage, data.assistantMessage]);
        fetchChats(); // refresh titles
      } else {
        setMessages((prev) => prev.filter((m) => !m.id.startsWith("temp-")));
      }
    } catch (e) {
      console.error(e);
      setMessages((prev) => prev.filter((m) => !m.id.startsWith("temp-")));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = authMode === "signup" ? "/api/auth/signup" : "/api/auth/signin";
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(authForm),
      });
      const data = await res.json();
      if (data.error) {
        alert(data.error);
        return;
      }
      if (data.user) {
        localStorage.setItem("saudgpt_user", JSON.stringify(data.user));
        setUser(data.user);
        setShowAuth(false);
        setAuthForm({ email: "", password: "", name: "" });
      }
    } catch {}
  };

  const handleGoogleAuth = async (e: React.FormEvent) => {
    e.preventDefault();

    const fallbackUser: User = {
      id: crypto.randomUUID(),
      email: googleForm.email.toLowerCase().trim(),
      name: googleForm.name.trim(),
      avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(googleForm.name.trim())}`,
      provider: "google",
    };

    try {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fallbackUser.email, name: fallbackUser.name, avatar: fallbackUser.avatar }),
      });
      const data = await res.json().catch(() => ({}));
      const signedInUser = res.ok && data.user ? data.user : fallbackUser;
      localStorage.setItem("saudgpt_user", JSON.stringify(signedInUser));
      setUser(signedInUser);
      setShowAuth(false);
      setGoogleForm({ email: "", name: "" });
    } catch {
      localStorage.setItem("saudgpt_user", JSON.stringify(fallbackUser));
      setUser(fallbackUser);
      setShowAuth(false);
      setGoogleForm({ email: "", name: "" });
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("saudgpt_user");
    setUser(null);
    setChats([]);
    setActiveChatId(null);
    setMessages([]);
  };

  const filteredChats = chats.filter((c) => c.title.toLowerCase().includes(searchQuery.toLowerCase()));

  const groupChats = () => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 7);

    const groups: Record<string, Chat[]> = {
      Today: [],
      Yesterday: [],
      "Previous 7 Days": [],
      Older: [],
    };

    filteredChats.forEach((chat) => {
      const d = new Date(chat.updatedAt);
      if (d >= today) groups.Today.push(chat);
      else if (d >= yesterday) groups.Yesterday.push(chat);
      else if (d >= lastWeek) groups["Previous 7 Days"].push(chat);
      else groups.Older.push(chat);
    });

    return groups;
  };

  const grouped = groupChats();

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#212121] text-white">
      {/* Sidebar */}
      <div
        className={`${
          sidebarOpen ? "w-[260px]" : "w-0"
        } transition-all duration-300 flex-shrink-0 bg-[#171717] border-r border-white/10 flex flex-col overflow-hidden`}
      >
        <div className="flex flex-col h-full">
          {/* Top header like screenshot */}
          <div className="flex items-center justify-between p-3 gap-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded hover:bg-white/10 transition"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <path d="M9 3v18" />
                </svg>
              </button>
              <div className="w-6 h-6 bg-white rounded-full flex items-center justify-center">
                <span className="text-black font-bold text-[11px]">S</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button className="p-1.5 rounded hover:bg-white/10 transition text-white/60 hover:text-white">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="6"/><path d="m21 21-4.3-4.3"/></svg>
              </button>
              <button
                onClick={createNewChat}
                className="p-1.5 rounded hover:bg-white/10 transition text-white/60 hover:text-white"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>
              </button>
            </div>
          </div>

          {/* New chat button */}
          <div className="px-3 pb-3">
            <button
              onClick={createNewChat}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[10px] bg-[#202020] hover:bg-[#2a2a2a] border border-white/5 transition text-[14px] font-medium"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14"/></svg>
              New chat
            </button>
          </div>

          {/* Menu Items like screenshot */}
          <div className="px-3 py-1 space-y-1">
            {[
              { icon: "◐", label: "Images", count: null },
              { icon: "☰", label: "Library", count: null },
              { icon: "◍", label: "Plugins", count: null },
              { icon: "☐", label: "Projects", count: null },
              { icon: "⚙", label: "Codex", count: null },
              { icon: "⋯", label: "More", count: null },
            ].map((item) => (
              <button
                key={item.label}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-[8px] hover:bg-white/10 text-[14px] text-white/80 hover:text-white transition text-left"
              >
                <span className="w-5 h-5 flex items-center justify-center text-[14px] opacity-70">{item.icon}</span>
                {item.label}
              </button>
            ))}
          </div>

          {/* Chats list */}
          <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6 scrollbar-thin">
            {filteredChats.length === 0 && user ? (
              <div className="text-[13px] text-white/40 px-3 py-6 text-center">No chats yet</div>
            ) : (
              Object.entries(grouped).map(
                ([group, groupChats]) =>
                  groupChats.length > 0 && (
                    <div key={group} className="space-y-1">
                      <div className="px-3 py-1 text-[12px] font-medium text-white/40 uppercase tracking-wider">{group}</div>
                      {groupChats.map((chat) => (
                        <div
                          key={chat.id}
                          onClick={() => handleSelectChat(chat.id)}
                          className={`group flex items-center justify-between px-3 py-2 rounded-[8px] cursor-pointer transition text-[14px] ${
                            activeChatId === chat.id ? "bg-[#2f2f2f] text-white" : "hover:bg-white/10 text-white/70 hover:text-white"
                          }`}
                        >
                          <span className="truncate pr-2">{chat.title || "New chat"}</span>
                          <button
                            onClick={(e) => handleDeleteChat(e, chat.id)}
                            className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-white/10 transition"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M8 6V4h8v2M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )
              )
            )}
          </div>

          {/* User profile / Sign in */}
          <div className="p-3 border-t border-white/10">
            {user ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <img
                    src={user.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name)}`}
                    alt={user.name}
                    className="w-8 h-8 rounded-full bg-white/10"
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="text-[13px] font-medium truncate">{user.name}</span>
                    <span className="text-[11px] text-white/50 truncate">{user.email}</span>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1.5 rounded hover:bg-white/10 text-white/50 hover:text-white transition"
                  title="Sign out"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setAuthMode("signin");
                  setShowAuth(true);
                }}
                className="w-full py-2.5 rounded-full bg-white text-black text-[14px] font-medium hover:bg-white/90 transition"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#212121] relative">
        {/* Top bar */}
        <div className="h-[56px] flex items-center justify-between px-4 border-b border-white/[0.05] flex-shrink-0">
          <div className="flex items-center gap-3">
            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-2 rounded-lg hover:bg-white/10 transition mr-1"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <path d="M9 3v18" />
                </svg>
              </button>
            )}
            <div className="flex items-center gap-2">
              <h1 className="text-[18px] font-medium tracking-tight flex items-center gap-1.5">
                SaudGPT
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-white/40"><path d="m6 9 6 6 6-6"/></svg>
              </h1>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-white/60 border border-white/10">v1.5</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!user && (
              <button
                onClick={() => setShowAuth(true)}
                className="hidden sm:flex items-center gap-2 px-4 py-1.5 rounded-full bg-white text-black text-[13px] font-medium hover:bg-white/90 transition"
              >
                Sign in
              </button>
            )}
            <button className="w-8 h-8 rounded-full bg-[#2f2f2f] flex items-center justify-center hover:bg-[#3a3a3a] transition">
              <span className="text-[13px]">⋯</span>
            </button>
          </div>
        </div>

        {/* Chat area */}
        <div className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center px-4">
              <div className="w-full max-w-[768px] flex flex-col items-center">
                <h2 className="text-[28px] sm:text-[32px] font-normal text-white mb-10 tracking-tight text-center">
                  What would you like to do?
                </h2>

                {/* Suggestion pills */}
                <div className="flex flex-wrap justify-center gap-2 mb-12 max-w-[640px]">
                  {[
                    "Create an image of a futuristic mosque at night",
                    "Write a story about Saudi desert",
                    "Help me code a website",
                    "Explain quantum computing simply",
                  ].map((s, i) => (
                    <button
                      key={i}
                      onClick={() => setInput(s)}
                      className="px-4 py-2 rounded-full bg-[#2f2f2f] hover:bg-[#3a3a3a] border border-white/5 text-[13px] text-white/80 hover:text-white transition"
                    >
                      {s}
                    </button>
                  ))}
                </div>

                {/* Capabilities */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-[640px] mb-8">
                  <div className="bg-[#2f2f2f]/60 border border-white/[0.06] rounded-2xl p-4 flex flex-col gap-2">
                    <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">💬</div>
                    <div className="text-[13px] font-medium">Chat naturally</div>
                    <div className="text-[12px] text-white/50">Ask anything, SaudGPT remembers context</div>
                  </div>
                  <div className="bg-[#2f2f2f]/60 border border-white/[0.06] rounded-2xl p-4 flex flex-col gap-2">
                    <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">🎨</div>
                    <div className="text-[13px] font-medium">Create images</div>
                    <div className="text-[12px] text-white/50">Describe anything and watch it appear</div>
                  </div>
                  <div className="bg-[#2f2f2f]/60 border border-white/[0.06] rounded-2xl p-4 flex flex-col gap-2">
                    <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">⚡</div>
                    <div className="text-[13px] font-medium">Super fast</div>
                    <div className="text-[12px] text-white/50">Instant responses, no waiting</div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-[768px] mx-auto px-4 py-8 space-y-8">
              {messages.map((m) => (
                <div key={m.id} className="group">
                  <div className="flex gap-4">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-[12px] font-medium mt-0.5 ${m.role === "user" ? "bg-white text-black" : "bg-[#19c37d] text-white"}`}>
                      {m.role === "user" ? (user?.name?.[0]?.toUpperCase() || "U") : "S"}
                    </div>
                    <div className="flex-1 min-w-0 space-y-3">
                      <div className="text-[11px] font-medium text-white/50 uppercase tracking-wider">
                        {m.role === "user" ? user?.name || "You" : "SaudGPT"}
                      </div>
                      <div className="text-[15px] leading-[1.6] text-white/90 whitespace-pre-wrap break-words">
                        {m.content}
                      </div>
                      {m.imageUrl && (
                        <div className="mt-3 rounded-2xl overflow-hidden border border-white/10 bg-[#2f2f2f] max-w-[512px]">
                          <img
                            src={m.imageUrl}
                            alt="Generated"
                            className="w-full h-auto"
                            onError={(e) => {
                              // fallback
                              (e.target as HTMLImageElement).src = `https://picsum.photos/seed/${Math.random()}/512/512`;
                            }}
                          />
                          <div className="flex items-center justify-between p-3 bg-[#2f2f2f]">
                            <span className="text-[12px] text-white/50">Generated by SaudGPT • 1024×1024</span>
                            <div className="flex gap-2">
                              <a
                                href={m.imageUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition"
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                              </a>
                              <button
                                onClick={() => {
                                  navigator.clipboard.writeText(m.imageUrl!);
                                  alert("Image URL copied!");
                                }}
                                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition"
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v3"/></svg>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {isGenerating && (
                <div className="flex gap-4">
                  <div className="w-7 h-7 rounded-full bg-[#19c37d] flex items-center justify-center text-[12px] font-medium">S</div>
                  <div className="flex items-center gap-1 py-2">
                    <span className="w-2 h-2 bg-white/60 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></span>
                    <span className="w-2 h-2 bg-white/60 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></span>
                    <span className="w-2 h-2 bg-white/60 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input area */}
        <div className="w-full bg-gradient-to-t from-[#212121] via-[#212121] to-transparent pt-2 pb-4 sm:pb-6">
          <div className="w-full max-w-[768px] mx-auto px-4">
            <div className="relative flex items-center bg-[#2f2f2f] rounded-[26px] border border-white/[0.06] shadow-[0_2px_16px_rgba(0,0,0,0.2)] focus-within:border-white/15 focus-within:bg-[#323232] transition-all">
              <button className="ml-2 w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition flex-shrink-0">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 5v14M5 12h14"/></svg>
              </button>
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Ask anything"
                className="flex-1 bg-transparent border-0 outline-none text-[16px] placeholder:text-white/40 py-[14px] px-3"
              />
              <div className="flex items-center gap-1 pr-2">
                <button className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="8" y1="22" x2="16" y2="22"/></svg>
                </button>
                <button
                  onClick={handleSend}
                  disabled={!input.trim() || isGenerating}
                  className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center hover:bg-white/90 disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  {isGenerating ? (
                    <div className="w-3 h-3 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                      <path d="M12 5c-1.5 0-2 1-2 2s.5 2 2 2 2-1 2-2-.5-2-2-2Z M12 11c-1.5 0-2 1-2 2s.5 2 2 2 2-1 2-2-.5-2-2-2Z M12 17c-1.5 0-2 1-2 2s.5 2 2 2 2-1 2-2-.5-2-2-2Z" fill="black" />
                      <rect x="3" y="10" width="18" height="4" rx="2" fill="black" opacity="0" />
                      <path d="M7 11.5c0 0 3.5-1.5 5-1.5 1.5 0 5 1.5 5 1.5v1s-3.5 1.5-5 1.5-5-1.5-5-1.5v-1Z" fill="black" className="hidden" />
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 5a1 1 0 0 1 1 1v1h1a1 1 0 0 1 0 2h-1v1a1 1 0 0 1-2 0v-1H10a1 1 0 0 1 0-2h1V6a1 1 0 0 1 1-1Z M4 12a4 4 0 0 1 4-4h1a1 1 0 0 1 0 2H8a2 2 0 0 0-2 2v1a1 1 0 0 1-2 0v-1Z M16 8h1a4 4 0 0 1 4 4v1a1 1 0 0 1-2 0v-1a2 2 0 0 0-2-2h-1a1 1 0 0 1 0-2Z"/>
                      </svg>
                      <span className="text-[14px] font-bold -ml-[2px]">↑</span>
                    </svg>
                  )}
                </button>
              </div>
            </div>
            <div className="text-center mt-3">
              <p className="text-[11px] text-white/30">
                SaudGPT can make mistakes. Consider checking important information. • <span className="underline cursor-pointer">Image generation enabled</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Auth Modal */}
      {showAuth && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-[400px] bg-[#202020] border border-white/10 rounded-2xl p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-black font-bold text-[14px]">S</div>
                <span className="font-medium">SaudGPT</span>
              </div>
              <button
                onClick={() => setShowAuth(false)}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
              >
                ✕
              </button>
            </div>

            {authMode === "google" ? (
              <>
                <h2 className="text-[20px] font-semibold mb-1">Continue with Google</h2>
                <p className="text-[13px] text-white/50 mb-6">Enter your Google account details (simulated)</p>
                <form onSubmit={handleGoogleAuth} className="space-y-4">
                  <div>
                    <label className="text-[13px] text-white/70 mb-1.5 block">Full Name</label>
                    <input
                      type="text"
                      required
                      value={googleForm.name}
                      onChange={(e) => setGoogleForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Saud Ahmed"
                      className="w-full px-4 py-3 rounded-xl bg-[#2f2f2f] border border-white/10 outline-none focus:border-white/20 text-[14px]"
                    />
                  </div>
                  <div>
                    <label className="text-[13px] text-white/70 mb-1.5 block">Google Email</label>
                    <input
                      type="email"
                      required
                      value={googleForm.email}
                      onChange={(e) => setGoogleForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="saud@gmail.com"
                      className="w-full px-4 py-3 rounded-xl bg-[#2f2f2f] border border-white/10 outline-none focus:border-white/20 text-[14px]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-white text-black font-medium text-[14px] hover:bg-white/90 transition flex items-center justify-center gap-2"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
                    Continue with Google
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode("signin")}
                    className="w-full text-[13px] text-white/50 hover:text-white/80 transition text-center mt-2"
                  >
                    ← Back to sign in options
                  </button>
                </form>
              </>
            ) : (
              <>
                <h2 className="text-[22px] font-semibold mb-6 text-center">Welcome to SaudGPT</h2>
                
                <button
                  onClick={() => setAuthMode("google")}
                  className="w-full py-3 rounded-full bg-white text-black font-medium text-[14px] hover:bg-white/90 transition flex items-center justify-center gap-2 mb-3 border border-white/10"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
                  Continue with Google
                </button>

                <div className="flex items-center gap-3 my-5">
                  <div className="h-px flex-1 bg-white/10" />
                  <span className="text-[12px] text-white/30 uppercase tracking-wider">OR</span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>

                <form onSubmit={handleAuthSubmit} className="space-y-3">
                  {authMode === "signup" && (
                    <input
                      type="text"
                      required
                      value={authForm.name}
                      onChange={(e) => setAuthForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Full name"
                      className="w-full px-4 py-3 rounded-full bg-[#2f2f2f] border border-white/10 outline-none focus:border-white/20 text-[14px] placeholder:text-white/30"
                    />
                  )}
                  <input
                    type="email"
                    required
                    value={authForm.email}
                    onChange={(e) => setAuthForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="Email address"
                    className="w-full px-4 py-3 rounded-full bg-[#2f2f2f] border border-white/10 outline-none focus:border-white/20 text-[14px] placeholder:text-white/30"
                  />
                  <input
                    type="password"
                    required
                    value={authForm.password}
                    onChange={(e) => setAuthForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="Password"
                    className="w-full px-4 py-3 rounded-full bg-[#2f2f2f] border border-white/10 outline-none focus:border-white/20 text-[14px] placeholder:text-white/30"
                  />
                  <button
                    type="submit"
                    className="w-full py-3 rounded-full bg-white text-black font-medium text-[14px] hover:bg-white/90 transition mt-2"
                  >
                    {authMode === "signin" ? "Continue" : "Create account"}
                  </button>
                </form>

                <div className="text-center mt-5">
                  <button
                    onClick={() => setAuthMode(authMode === "signin" ? "signup" : "signin")}
                    className="text-[13px] text-white/60 hover:text-white transition"
                  >
                    {authMode === "signin" ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
                  </button>
                </div>

                <p className="text-[11px] text-white/30 text-center mt-6 leading-relaxed">
                  By continuing, you agree to SaudGPT's Terms and Privacy Policy. Image generation uses Pollinations AI.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      <style jsx global>{`
        ::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        ::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,0.15);
          border-radius: 999px;
        }
        ::-webkit-scrollbar-track {
          background: transparent;
        }
      `}</style>
    </div>
  );
}
