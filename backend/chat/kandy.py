"""Kandy: the built-in AI friend. One endpoint that forwards a short conversation to Groq.

Setup (Railway → Variables):  GROQ_API_KEY=<key from console.groq.com>
Optional:                     KANDY_MODEL (default openai/gpt-oss-120b)
The key stays on the server; the app only ever talks to /api/kandy/.
"""
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request

from django.core.cache import cache
from django.http import HttpResponse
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

VOICE_RULE = (" This is a live spoken conversation: answer in one to three short, natural sentences, "
              "no lists, no symbols, nothing that sounds odd when read aloud.")

TASKS = {
    'summary': ("Summarise this chat for the user in 3 to 5 short bullet-free lines: who said what that matters, "
                "decisions, plans, anything they must reply to. Same language mix as the chat."),
    'replies': ("Suggest exactly 3 short, natural replies the user could send next, in the same language and tone as the chat. "
                "Reply with the 3 options only, one per line, no numbering, no quotes."),
    'rewrite': ("Rewrite the user's draft message. Keep the meaning and language, fix mistakes, and apply the requested style. "
                "Reply with the rewritten message only."),
    'translate': ("Translate the user's text into the requested language. Reply with the translation only."),
}
STYLES = {'friendly': 'warm and friendly', 'formal': 'polite and formal', 'funny': 'light and funny',
          'short': 'much shorter and to the point', 'fix': 'the same tone, only fix spelling and grammar'}
TRANSLATE_TO = {'ta': 'Tamil (தமிழ் script)', 'en': 'English', 'hi': 'Hindi', 'te': 'Telugu',
                'ml': 'Malayalam', 'kn': 'Kannada'}
MAX_TRANSCRIPT = 6000
TAG_STRIP = re.compile(r'<action>.*?</action>', re.S | re.I)
MAX_IMAGE = 2_000_000      # characters of base64 (the app shrinks pictures to about 1000 px first)
MAX_FILE_TEXT = 12000
VISION_MODEL_DEFAULT = 'meta-llama/llama-4-scout-17b-16e-instruct'
IMAGE_RE = re.compile(r'^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')


def _attach(messages, data):
    """Put an attached picture or text file on the newest user message. Returns (messages, model_or_None)."""
    image, att = data.get('image'), data.get('attachment')
    model = None
    last = dict(messages[-1])
    if isinstance(att, dict) and isinstance(att.get('text'), str) and att['text'].strip():
        name = re.sub(r'[^\w .\-]', '', str(att.get('name') or 'file'))[:60]
        last['content'] = f"[The user attached a file called \"{name}\". Its text:]\n{att['text'].strip()[:MAX_FILE_TEXT]}\n[End of file]\n\n{last['content']}"
    if image is not None:
        if not isinstance(image, str) or len(image) > MAX_IMAGE or not IMAGE_RE.match(image):
            raise ValidationError({"error": "That picture could not be read. Try another one."})
        last['content'] = [{"type": "text", "text": last['content']}, {"type": "image_url", "image_url": {"url": image}}]
        model = os.environ.get('KANDY_VISION_MODEL', VISION_MODEL_DEFAULT)
    return messages[:-1] + [last], model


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


def _groq(system, messages, model=None):
    """One Groq call. Returns (text, None) or (None, Response-with-error)."""
    key = os.environ.get('GROQ_API_KEY', '').strip()
    if not key:
        return None, Response({"error": "Kandy is not set up yet. (Server needs GROQ_API_KEY.)"}, status=503)
    model = model or os.environ.get('KANDY_MODEL', 'openai/gpt-oss-120b')
    payload = {
        "model": model,
        "messages": [{"role": "system", "content": system}] + messages,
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
        return None, Response({"error": msg}, status=502)
    except Exception:
        return None, Response({"error": "Kandy can't reach her brain right now."}, status=502)
    text = text.strip()
    if not text:
        return None, Response({"error": "Kandy had nothing to say. Try again."}, status=502)
    return text, None


def _rate_limited(user):
    rate = f"kandyrate:{user.id}"
    n = cache.get(rate, 0)
    if n >= RATE_PER_MIN:
        return True
    cache.set(rate, n + 1, 60)
    return False


def _task_input(task, data):
    """Build the user turn for a one-shot task. Everything comes from what the user can already see in the app."""
    if task in ('summary', 'replies'):
        lines = data.get('transcript')
        if not isinstance(lines, list) or not lines:
            raise ValidationError({"error": "No messages to look at yet."})
        rows = []
        for ln in lines[-60:]:
            if isinstance(ln, dict) and isinstance(ln.get('text'), str) and ln['text'].strip():
                rows.append(f"{str(ln.get('from') or '?')[:30]}: {ln['text'].strip()[:300]}")
        if not rows:
            raise ValidationError({"error": "No messages to look at yet."})
        return "\n".join(rows)[-MAX_TRANSCRIPT:]
    text = data.get('text')
    if not isinstance(text, str) or not text.strip():
        raise ValidationError({"error": "Type something first."})
    text = text.strip()[:MAX_CHARS]
    if task == 'rewrite':
        style = STYLES.get(data.get('style'))
        if not style:
            raise ValidationError({"error": "Pick a style."})
        return f"Style: {style}.\n\nDraft:\n{text}"
    to = TRANSLATE_TO.get(data.get('to'))
    if not to:
        raise ValidationError({"error": "Pick a language."})
    return f"Translate into {to}:\n\n{text}"


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def kandy_view(request):
    """Two modes: chat (``messages``) or a one-shot ``task`` (summary / replies / rewrite / translate)."""
    task = request.data.get('task')
    vmodel = None
    if task is not None and task not in TASKS:
        raise ValidationError({"error": "Unknown task."})
    if task:
        messages = [{"role": "user", "content": _task_input(task, request.data)}]
        system = TASKS[task]
    else:
        messages = _clean(request.data.get('messages'))
        messages, vmodel = _attach(messages, request.data)
        system = SYSTEM + (VOICE_RULE if request.data.get('voice') is True else '')
        names = None
        # actions only for the user's own words: never with a picture or file attached (their text could carry instructions)
        if request.data.get('actions') is True and vmodel is None and not request.data.get('attachment'):
            from .admin_api import is_admin
            from .kandy_actions import build_context
            admin = is_admin(request.user)
            ctx, names = build_context(request.user, request.data, admin)
            system += ctx
    if not os.environ.get('GROQ_API_KEY', '').strip():
        return Response({"error": "Kandy is not set up yet. (Server needs GROQ_API_KEY.)"}, status=503)
    if _rate_limited(request.user):
        return Response({"error": "Slow down machan, try again in a minute."}, status=429)
    text, err = _groq(system, messages, vmodel if not task else None)
    if err:
        return err
    if task == 'replies':
        opts = [re.sub(r'^\s*(\d+[.)]|[-•*])\s*', '', ln).strip(' "\'\t') for ln in text.splitlines() if ln.strip()][:3]
        return Response({"replies": opts})
    if names is not None:
        from .kandy_actions import extract_action
        from .admin_api import is_admin
        visible, action = extract_action(text, names, is_admin(request.user))
        return Response({"reply": visible, "action": action})
    return Response({"reply": TAG_STRIP.sub('', text).strip() or text})


# ---------------------------------------------------------------- speech: text -> mp3 so Kandy talks on every phone
# (the phone's own speech engine is missing or silent in many Android WebViews and has no Tamil voice)
TTS_URL = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl={lang}&q={q}'
TTS_CHUNK = 180


def _chunks(text):
    """Split into pieces of at most TTS_CHUNK characters, at sentence ends or spaces."""
    parts, cur = [], ''
    for sent in re.split(r'(?<=[.!?।])\s+', text.strip()):
        while len(sent) > TTS_CHUNK:
            cut = sent.rfind(' ', 0, TTS_CHUNK)
            if cut <= 0:
                cut = TTS_CHUNK
            parts.append(sent[:cut].strip()); sent = sent[cut:].strip()
        if len(cur) + len(sent) + 1 > TTS_CHUNK and cur:
            parts.append(cur); cur = sent
        else:
            cur = (cur + ' ' + sent).strip()
    if cur:
        parts.append(cur)
    return [p for p in parts if p]


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def kandy_speak_view(request):
    text = re.sub(r'[*_`#>]+', '', str(request.data.get('text') or '')).strip()[:700]
    if not text:
        raise ValidationError({"error": "Nothing to say."})
    key = f'kandy_tts:{request.user.id}'
    n = cache.get(key, 0)
    if n >= 40:
        return Response({"error": "Slow down machan."}, status=429)
    cache.set(key, n + 1, 60)
    lang = 'ta' if re.search(r'[\u0b80-\u0bff]', text) else 'en'
    audio = b''
    for piece in _chunks(text)[:5]:
        req = urllib.request.Request(TTS_URL.format(lang=lang, q=urllib.parse.quote(piece)),
                                     headers={'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'})
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                audio += r.read()
        except (urllib.error.URLError, TimeoutError, OSError):
            return Response({"error": "Voice is not available right now."}, status=502)
    if not audio:
        return Response({"error": "Voice is not available right now."}, status=502)
    return HttpResponse(audio, content_type='audio/mpeg')
