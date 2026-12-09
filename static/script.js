// AITM Campus Assistant - frontend logic
const chatEl = document.getElementById("chat");
const emptyEl = document.getElementById("empty");
const form = document.getElementById("composer");
const input = document.getElementById("input");
const sendBtn = document.getElementById("sendBtn");
const micBtn = document.getElementById("micBtn");
const langSel = document.getElementById("language");

const STORE_KEY = "campus-chat-history";
const LANG_KEY = "campus-chat-lang";
let messages = [];   // [{role: "user"|"assistant", content: "..."}]

// ---------- Chat history (saved in the browser) ----------
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(messages)); } catch (e) {}
}
function load() {
  try {
    messages = JSON.parse(localStorage.getItem(STORE_KEY)) || [];
    langSel.value = localStorage.getItem(LANG_KEY) || "en";
  } catch (e) { messages = []; }
  messages.forEach(m => addBubble(m.role, m.content));
}

function addBubble(role, text) {
  emptyEl.style.display = "none";
  const div = document.createElement("div");
  div.className = `msg ${role}`;

  if (role === "assistant" && window.marked && window.DOMPurify) {
    // Render Markdown, then sanitize the generated HTML before inserting it.
    const rendered = window.marked.parse(String(text), {
      breaks: true,
      gfm: true
    });
    const content = document.createElement("div");
    content.className = "markdown-body";
    content.innerHTML = window.DOMPurify.sanitize(rendered);
    div.appendChild(content);
  } else {
    // User messages, typing indicators, and errors remain plain text.
    div.textContent = text;
  }

  chatEl.appendChild(div);
  chatEl.scrollTop = chatEl.scrollHeight;
  return div;
}

// ---------- Sending a message ----------
async function send(text) {
  text = text.trim();
  if (!text || sendBtn.disabled) return;
  input.value = ""; autoGrow();
  messages.push({ role: "user", content: text });
  addBubble("user", text);
  save();

  sendBtn.disabled = true;
  const typing = addBubble("assistant typing", "Thinking…");
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages, language: langSel.value }),
    });
    const data = await res.json();
    typing.remove();
    if (!res.ok) throw new Error(data.error || "Request failed.");
    messages.push({ role: "assistant", content: data.reply });
    addBubble("assistant", data.reply);
    save();
  } catch (err) {
    typing.remove();
    messages.pop(); save();         // drop the unanswered question from history
    addBubble("error", err.message + " Your message wasn't answered; try again.");
  } finally {
    sendBtn.disabled = false;
    input.focus();
  }
}

form.addEventListener("submit", e => { e.preventDefault(); send(input.value); });
input.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input.value); }
});
function autoGrow() { input.style.height = "auto"; input.style.height = input.scrollHeight + "px"; }
input.addEventListener("input", autoGrow);
document.querySelectorAll(".chip").forEach(c => c.addEventListener("click", () => send(c.textContent)));
langSel.addEventListener("change", () => { try { localStorage.setItem(LANG_KEY, langSel.value); } catch (e) {} });

// ---------- Clear conversation ----------
document.getElementById("clearBtn").addEventListener("click", () => {
  if (!messages.length) return;
  if (!confirm("Clear this conversation?")) return;
  messages = []; save();
  chatEl.querySelectorAll(".msg").forEach(m => m.remove());
  emptyEl.style.display = "";
});

// ---------- Download conversation ----------
document.getElementById("downloadBtn").addEventListener("click", () => {
  if (!messages.length) { alert("Nothing to download yet."); return; }
  const lines = messages.map(m => `${m.role === "user" ? "You" : "Assistant"}: ${m.content}`);
  const text = `AITM Campus Assistant - chat transcript\n${new Date().toLocaleString()}\n\n` + lines.join("\n\n");
  const blob = new Blob([text], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `chat-${Date.now()}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
});

// ---------- Voice input (Web Speech API: Chrome / Edge) ----------
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const speechLang = { en: "en-IN", kn: "kn-IN", hi: "hi-IN", mr: "mr-IN", te: "te-IN", ta: "ta-IN" };
if (!SpeechRec) {
  micBtn.title = "Voice input needs Chrome or Edge";
  micBtn.disabled = true; micBtn.style.opacity = .4;
} else {
  const rec = new SpeechRec();
  rec.interimResults = true;
  let listening = false;
  rec.onresult = e => {
    input.value = Array.from(e.results).map(r => r[0].transcript).join("");
    autoGrow();
  };
  rec.onend = () => { listening = false; micBtn.classList.remove("listening"); };
  rec.onerror = e => addBubble("error", `Voice input stopped (${e.error}). Allow microphone access and try again.`);
  micBtn.addEventListener("click", () => {
    if (listening) { rec.stop(); return; }
    rec.lang = speechLang[langSel.value] || "en-IN";
    rec.start(); listening = true; micBtn.classList.add("listening");
  });
}

load();
