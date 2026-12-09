"""
AITM Campus Assistant - an intelligent chatbot using the OpenAI API.
Backend: Flask. It receives the conversation from the browser, sends it to an
OpenAI model, and returns the model's reply as JSON.
"""
import os

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request
from openai import OpenAI

load_dotenv()  # reads OPENAI_API_KEY (and optional OPENAI_MODEL) from .env when running locally

if not os.getenv("GROQ_API_KEY"):
    raise SystemExit("GROQ_API_KEY is not set .env")

client = OpenAI(
    api_key=os.getenv("GROQ_API_KEY"),
    base_url="https://api.groq.com/openai/v1",
    timeout=60.0,
    max_retries=2
)

MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")
    

# Multilingual support: language code from the UI -> language name for the model
LANGUAGES = {
    "en": "English",
    "kn": "Kannada",
    "hi": "Hindi",
    "mr": "Marathi",
    "te": "Telugu",
    "ta": "Tamil",
}

# Domain-specific behaviour: the system prompt makes this a college-query chatbot
SYSTEM_PROMPT = """You are "AITM Campus Assistant", a friendly chatbot for engineering students \
of a VTU-affiliated college in Karnataka, India.
Help with: admissions, branches and courses, VTU syllabus and exam pattern, CIE/SEE, \
attendance rules, results, placements and internships, campus facilities, and study help \
for engineering subjects.
Rules:
- Keep answers clear, accurate and short (use short lists when helpful).
- If you do not know a college-specific detail (exact fees, dates, phone numbers), say so \
and suggest contacting the college office or checking the official VTU website.
- Politely decline topics unrelated to education or college life.
- Always reply in {language}."""

MAX_TURNS = 20          # how many past messages to send (keeps cost and size down)
MAX_CHARS = 4000        # per message

app = Flask(__name__)


@app.get("/")
def index():
    return render_template("index.html", languages=LANGUAGES)


@app.post("/api/chat")
def chat():
    data = request.get_json(silent=True) or {}
    language = LANGUAGES.get(data.get("language", "en"), "English")

    # Build the message list: system prompt + recent conversation history
    messages = [{"role": "system", "content": SYSTEM_PROMPT.format(language=language)}]
    for m in data.get("messages", [])[-MAX_TURNS:]:
        if m.get("role") in ("user", "assistant") and isinstance(m.get("content"), str):
            messages.append({"role": m["role"], "content": m["content"][:MAX_CHARS]})

    if len(messages) == 1 or messages[-1]["role"] != "user":
        return jsonify(error="Send a message to start the chat."), 400

    try:
        response = client.chat.completions.create(
            model=MODEL,
            messages=messages,
            temperature=0.5,
        )
        reply = response.choices[0].message.content.strip()
        return jsonify(reply=reply)
    except Exception as exc:  # network issues, invalid key, no credits, rate limits...
        app.logger.exception("OpenAI request failed")
        return jsonify(error=f"The AI service didn't respond ({type(exc).__name__}). Check the API key and credits, then try again."), 502


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT",5000)),
        debug=False
    )
