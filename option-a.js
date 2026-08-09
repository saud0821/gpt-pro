const state = {
  user: null,
  chats: [],
  activeChatId: null,
  search: "",
};

const els = {
  sidebar: document.getElementById("sidebar"),
  collapseBtn: document.getElementById("collapseBtn"),
  openSidebarBtn: document.getElementById("openSidebarBtn"),
  newChatBtn: document.getElementById("newChatBtn"),
  searchBtn: document.getElementById("searchBtn"),
  chatSearchWrap: document.getElementById("chatSearchWrap"),
  chatSearch: document.getElementById("chatSearch"),
  chatHistory: document.getElementById("chatHistory"),
  messages: document.getElementById("messages"),
  welcomeScreen: document.getElementById("welcomeScreen"),
  messageInput: document.getElementById("messageInput"),
  sendBtn: document.getElementById("sendBtn"),
  openAuthBtn: document.getElementById("openAuthBtn"),
  openAuthTopBtn: document.getElementById("openAuthTopBtn"),
  authModal: document.getElementById("authModal"),
  closeAuthBtn: document.getElementById("closeAuthBtn"),
  googleSignInBtn: document.getElementById("googleSignInBtn"),
  emailAuthForm: document.getElementById("emailAuthForm"),
  authName: document.getElementById("authName"),
  authEmail: document.getElementById("authEmail"),
  authPassword: document.getElementById("authPassword"),
  profileCard: document.getElementById("profileCard"),
};

function save() {
  localStorage.setItem("saudgpt_option_a_state", JSON.stringify({
    user: state.user,
    chats: state.chats,
    activeChatId: state.activeChatId,
  }));
}

function load() {
  const saved = localStorage.getItem("saudgpt_option_a_state");
  if (!saved) return;
  try {
    const parsed = JSON.parse(saved);
    state.user = parsed.user || null;
    state.chats = parsed.chats || [];
    state.activeChatId = parsed.activeChatId || null;
  } catch (error) {
    console.warn("Could not load SaudGPT data", error);
  }
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function activeChat() {
  return state.chats.find((chat) => chat.id === state.activeChatId) || null;
}

function openAuth() {
  els.authModal.classList.add("open");
  els.authModal.setAttribute("aria-hidden", "false");
  setTimeout(() => els.authEmail.focus(), 50);
}

function closeAuth() {
  els.authModal.classList.remove("open");
  els.authModal.setAttribute("aria-hidden", "true");
}

function setUser(user) {
  state.user = user;
  save();
  renderProfile();
}

function signOut() {
  state.user = null;
  save();
  renderProfile();
}

function renderProfile() {
  if (!state.user) {
    els.profileCard.innerHTML = `<button class="signin-sidebar" id="openAuthBtn2">Sign in</button>`;
    document.getElementById("openAuthBtn2").addEventListener("click", openAuth);
    els.openAuthTopBtn.style.display = "inline-block";
    return;
  }

  const initial = escapeHtml((state.user.name || state.user.email || "S").slice(0, 1).toUpperCase());
  els.profileCard.innerHTML = `
    <div class="user-card">
      <div class="user-info">
        <div class="avatar">${initial}</div>
        <div>
          <strong>${escapeHtml(state.user.name)}</strong>
          <small>${escapeHtml(state.user.email)}</small>
        </div>
      </div>
      <button class="logout-button" id="logoutBtn" title="Sign out">↪</button>
    </div>
  `;
  document.getElementById("logoutBtn").addEventListener("click", signOut);
  els.openAuthTopBtn.style.display = "none";
}

function createChat(title = "New chat") {
  if (!state.user) {
    openAuth();
    return null;
  }

  const chat = {
    id: uid(),
    title,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messages: [],
  };
  state.chats.unshift(chat);
  state.activeChatId = chat.id;
  save();
  renderHistory();
  renderMessages();
  return chat;
}

function selectChat(id) {
  state.activeChatId = id;
  save();
  renderHistory();
  renderMessages();
  if (window.innerWidth < 760) closeSidebar();
}

function deleteChat(id, event) {
  event.stopPropagation();
  state.chats = state.chats.filter((chat) => chat.id !== id);
  if (state.activeChatId === id) state.activeChatId = state.chats[0]?.id || null;
  save();
  renderHistory();
  renderMessages();
}

function renderHistory() {
  const query = state.search.toLowerCase();
  const filtered = state.chats.filter((chat) => chat.title.toLowerCase().includes(query));

  if (!state.user) {
    els.chatHistory.innerHTML = `<p class="empty-history">Sign in to see your last chats.</p>`;
    return;
  }

  if (!filtered.length) {
    els.chatHistory.innerHTML = `<p class="empty-history">No last chats yet.</p>`;
    return;
  }

  els.chatHistory.innerHTML = filtered.map((chat) => `
    <button class="history-chat ${chat.id === state.activeChatId ? "active" : ""}" data-chat-id="${chat.id}" title="${escapeHtml(chat.title)}">
      ${escapeHtml(chat.title)}
    </button>
  `).join("");

  els.chatHistory.querySelectorAll(".history-chat").forEach((button) => {
    button.addEventListener("click", () => selectChat(button.dataset.chatId));
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      if (confirm("Delete this chat?")) deleteChat(button.dataset.chatId, event);
    });
  });
}

function isImagePrompt(text) {
  const lower = text.toLowerCase();
  return ["create image", "generate image", "make an image", "draw", "photo of", "picture of", "illustration of", "painting of"].some((phrase) => lower.includes(phrase));
}

function cleanImagePrompt(text) {
  return text
    .replace(/^(create|generate|make|draw)\s+(an?\s+)?(image|picture|photo|illustration|painting)\s*(of)?\s*/i, "")
    .trim() || text;
}

function getAssistantReply(text, imageUrl) {
  if (imageUrl) {
    return `Absolutely — I created this image for you based on: "${cleanImagePrompt(text)}".\n\nYou can open it, download it, or ask me to create a new style.`;
  }

  const lower = text.toLowerCase();
  if (lower.includes("hello") || lower.includes("hi") || lower.includes("salam")) {
    return "Hello! I’m SaudGPT. I can chat with you, help you write, code, learn, and create images. What would you like to do?";
  }
  if (lower.includes("image")) {
    return "Yes, I can create images. Try typing: Create image of a sports car in Riyadh at night.";
  }
  if (lower.includes("code") || lower.includes("website")) {
    return "I can help you build websites, fix code, and explain programming step by step. Tell me what you want to create.";
  }
  return `I understand. Here is a helpful response about “${text.slice(0, 90)}”.\n\nSaudGPT can help you explore this idea, turn it into a plan, write content, create images, or build code from it. Tell me what direction you want next.`;
}

function renderMessages() {
  const chat = activeChat();
  const welcome = document.getElementById("welcomeScreen");

  if (!chat || !chat.messages.length) {
    els.messages.innerHTML = welcome ? welcome.outerHTML : getWelcomeMarkup();
    bindSuggestionButtons();
    return;
  }

  els.messages.innerHTML = chat.messages.map((msg) => `
    <article class="message-row ${msg.role}">
      <div class="message-avatar">${msg.role === "user" ? escapeHtml((state.user?.name || "U").slice(0, 1).toUpperCase()) : "S"}</div>
      <div class="message-content">
        <strong>${msg.role === "user" ? escapeHtml(state.user?.name || "You") : "SaudGPT"}</strong>
        ${escapeHtml(msg.content)}
        ${msg.imageUrl ? `<a href="${msg.imageUrl}" target="_blank" rel="noreferrer"><img class="generated-image" src="${msg.imageUrl}" alt="Generated image by SaudGPT" /></a>` : ""}
      </div>
    </article>
  `).join("");
  els.messages.scrollTop = els.messages.scrollHeight;
}

function getWelcomeMarkup() {
  return `
    <div class="welcome" id="welcomeScreen">
      <h2>What would you like to do?</h2>
      <div class="suggestions">
        <button data-prompt="Create an image of a futuristic mosque at night">Create an image</button>
        <button data-prompt="Help me write a professional email">Write an email</button>
        <button data-prompt="Help me code a modern website">Code a website</button>
        <button data-prompt="Explain artificial intelligence simply">Learn something</button>
      </div>
      <div class="feature-grid">
        <article><span>💬</span><h3>Chat with SaudGPT</h3><p>Ask questions and save last chats.</p></article>
        <article><span>🎨</span><h3>Create images</h3><p>Describe anything and get an image.</p></article>
        <article><span>🔐</span><h3>Sign in</h3><p>Use Google-style or email sign in.</p></article>
      </div>
    </div>
  `;
}

function showTyping() {
  const typing = document.createElement("article");
  typing.className = "message-row assistant";
  typing.id = "typingRow";
  typing.innerHTML = `
    <div class="message-avatar">S</div>
    <div class="message-content"><strong>SaudGPT</strong><div class="typing"><span></span><span></span><span></span></div></div>
  `;
  els.messages.appendChild(typing);
  els.messages.scrollTop = els.messages.scrollHeight;
}

function hideTyping() {
  document.getElementById("typingRow")?.remove();
}

function sendMessage() {
  const text = els.messageInput.value.trim();
  if (!text) return;
  if (!state.user) {
    openAuth();
    return;
  }

  let chat = activeChat();
  if (!chat) chat = createChat(text.slice(0, 44));
  if (!chat) return;

  if (chat.title === "New chat") chat.title = text.slice(0, 44) || "New chat";
  chat.updatedAt = new Date().toISOString();
  chat.messages.push({ id: uid(), role: "user", content: text, createdAt: new Date().toISOString() });
  els.messageInput.value = "";
  save();
  renderHistory();
  renderMessages();
  showTyping();

  setTimeout(() => {
    const imageUrl = isImagePrompt(text)
      ? `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanImagePrompt(text))}?width=1024&height=1024&nologo=true&enhance=true&seed=${Math.floor(Math.random() * 999999)}`
      : null;

    chat.messages.push({
      id: uid(),
      role: "assistant",
      content: getAssistantReply(text, imageUrl),
      imageUrl,
      createdAt: new Date().toISOString(),
    });
    hideTyping();
    save();
    renderMessages();
  }, isImagePrompt(text) ? 1200 : 650);
}

function bindSuggestionButtons() {
  document.querySelectorAll("[data-prompt]").forEach((button) => {
    button.addEventListener("click", () => {
      els.messageInput.value = button.dataset.prompt;
      els.messageInput.focus();
    });
  });
}

function closeSidebar() {
  els.sidebar.classList.add("collapsed");
  els.openSidebarBtn.classList.remove("hidden");
  document.body.classList.add("sidebar-closed");
}

function openSidebar() {
  els.sidebar.classList.remove("collapsed");
  els.openSidebarBtn.classList.add("hidden");
  document.body.classList.remove("sidebar-closed");
}

els.collapseBtn.addEventListener("click", closeSidebar);
els.openSidebarBtn.addEventListener("click", openSidebar);
els.newChatBtn.addEventListener("click", () => createChat());
els.sendBtn.addEventListener("click", sendMessage);
els.messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") sendMessage();
});
els.searchBtn.addEventListener("click", () => {
  els.chatSearchWrap.classList.toggle("visible");
  els.chatSearch.focus();
});
els.chatSearch.addEventListener("input", () => {
  state.search = els.chatSearch.value;
  renderHistory();
});
els.openAuthBtn.addEventListener("click", openAuth);
els.openAuthTopBtn.addEventListener("click", openAuth);
els.closeAuthBtn.addEventListener("click", closeAuth);
els.authModal.addEventListener("click", (event) => {
  if (event.target === els.authModal) closeAuth();
});
els.googleSignInBtn.addEventListener("click", () => {
  const name = prompt("Google sign in name:", "Saud User") || "Saud User";
  const email = prompt("Google email:", "saud@gmail.com") || "saud@gmail.com";
  setUser({ name, email, provider: "google" });
  closeAuth();
});
els.emailAuthForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = els.authName.value.trim() || els.authEmail.value.split("@")[0] || "Saud User";
  const email = els.authEmail.value.trim();
  if (!email) return;
  setUser({ name, email, provider: "email" });
  els.emailAuthForm.reset();
  closeAuth();
});

load();
renderProfile();
renderHistory();
renderMessages();
bindSuggestionButtons();
