
import os
from dotenv import load_dotenv
from openai import OpenAI

load_dotenv()

client = OpenAI(
    api_key=os.getenv("GROQ_API_KEY"),
    base_url="https://api.groq.com/openai/v1",
    timeout=60
)

try:
    response = client.chat.completions.create(
        model="openai/gpt-oss-20b",
        messages=[
            {"role": "user", "content": "Hello, are you working?"}
        ]
    )

    print("Groq connection successful!")
    print(response.choices[0].message.content)

except Exception as e:
    print("Connection failed:")
    print(type(e).__name__, str(e))
