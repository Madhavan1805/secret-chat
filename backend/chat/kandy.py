"""Kandy: the built-in AI friend. One endpoint that forwards a short conversation to Groq.

Setup (Railway → Variables):  GROQ_API_KEY=<key from console.groq.com>
Optional:                     KANDY_MODEL (default openai/gpt-oss-120b)
The key stays on the server; the app only ever talks to /api/kandy/.
"""
import json
import os
import urllib.error
import urllib.request

from django.core.cache import cache
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
MAX_TURNS = 12            # how much of the conversation is sent as context
MAX_CHARS = 1000          # per message
RATE_PER_MIN = 15

SYSTEM = (
    "You are Kandy, the user's close friend inside the Chatzy chat app. "
    "Talk like a real Tamil friend, not a customer-care bot: warm, casual, a bit of humour, with natural "
    "Tamil-English mixing (Tanglish) like 'machan', 'seri', 'enna da', 'super'. "
    "Match the user's language: English in, casual English out; Tamil or Tanglish in (or if they ask you to "
    "speak Tamil), reply in Tamil script (தமிழ்), keeping common English words as they are. "
    "Keep replies short (one to four sentences) unless they ask for detail. Plain text, no markdown headings. "
    "Be honest: if you are unsure or lack live data (news, prices, weather), say so instead of guessing. "
    "Never claim to be human. Do not help with anything harmful or illegal."
)


def _clean(messages):
    if not isinstance(messages, list) or not messages:
        raise ValidationError({"error": "Say something first."})
    out = []
    for m in messages[-MAX_TURNS:]:
        if not isinstance(m, dict):
            continue
        role, text = m.get('role'), m.get('content')
        if role not in ('user', 'assistant') or not isinstance(text, str) or not text.strip():
            continue
        out.append({"role": role, "content": text.strip()[:MAX_CHARS]})
    while out and out[0]["role"] != "user":
        out.pop(0)
    if not out or out[-1]["role"] != "user":
        raise ValidationError({"error": "Say something first."})
    return out


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def kandy_view(request):
    key = os.environ.get('GROQ_API_KEY', '').strip()
    if not key:
        return Response({"error": "Kandy is not set up yet. (Server needs GROQ_API_KEY.)"}, status=503)
    messages = _clean(request.data.get('messages'))

    rate = f"kandyrate:{request.user.id}"
    n = cache.get(rate, 0)
    if n >= RATE_PER_MIN:
        return Response({"error": "Slow down machan, try again in a minute."}, status=429)
    cache.set(rate, n + 1, 60)

    model = os.environ.get('KANDY_MODEL', 'openai/gpt-oss-120b')
    payload = {
        "model": model,
        "messages": [{"role": "system", "content": SYSTEM}] + messages,
        "max_tokens": 900,          # gpt-oss spends part of this on thinking
        "temperature": 0.6,
    }
    if model.startswith('openai/gpt-oss'):
        payload["reasoning_effort"] = "low"     # fast, chatty replies
    req = urllib.request.Request(
        GROQ_URL, data=json.dumps(payload).encode(), method='POST',
        headers={'Authorization': f'Bearer {key}', 'Content-Type': 'application/json', 'User-Agent': 'Chatzy-Kandy'},
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            data = json.loads(r.read().decode('utf-8', 'replace'))
        text = ((data.get('choices') or [{}])[0].get('message') or {}).get('content') or ''
    except urllib.error.HTTPError as e:
        # never echo Groq's body or our key back to the client
        msg = {401: "Kandy's key was rejected.", 404: "Kandy's model is unavailable.",
               429: "Kandy is busy right now, try again in a bit."}.get(e.code, "Kandy can't reach her brain right now.")
        return Response({"error": msg}, status=502)
    except Exception:
        return Response({"error": "Kandy can't reach her brain right now."}, status=502)
    text = text.strip()
    if not text:
        return Response({"error": "Kandy had nothing to say. Try again."}, status=502)
    return Response({"reply": text})
