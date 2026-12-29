import asyncio
import base64
import json
import math
import os
import re
import subprocess
import threading
import time
import urllib.request
import urllib.parse
import uuid
import wave
from pathlib import Path

import edge_tts
import imageio_ffmpeg
from flask import Flask, jsonify, render_template, request, send_from_directory
from PIL import Image, ImageDraw, ImageFont, ImageFilter

BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "output"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR = OUTPUT_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
VIDEO_URL_PREFIX = os.environ.get("VIDEO_URL_PREFIX", "/videos").rstrip("/") or "/videos"
BRAND_NAME = os.environ.get("BRAND_NAME", "CENTRAL DARK")
BRAND_FOOTER = os.environ.get("BRAND_FOOTER", "Central Dark · Dinheiro & Trabalho")
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
VOICE_RATE = os.environ.get("VOICE_RATE", "+6%")
AMBIENT_MUSIC = os.environ.get("AMBIENT_MUSIC", "true").lower() != "false"

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 32 * 1024 * 1024
jobs = {}
jobs_lock = threading.Lock()
JOBS_FILE = BASE_DIR / "output" / "jobs.json"

# Estado de jobs em ficheiro (journalização best-effort) — se o Flask reiniciar,
# os jobs ativos ficam marcados como falhos em vez de ficarem «a carregar» para sempre.
def _jobs_save():
    try:
        with jobs_lock:
            JOBS_FILE.write_text(json.dumps(jobs), encoding="utf-8")
    except Exception:
        pass

def _jobs_load():
    try:
        raw = JOBS_FILE.read_text(encoding="utf-8")
        data = json.loads(raw)
        if isinstance(data, dict):
            for jid, job in data.items():
                if not isinstance(job, dict):
                    continue
                st = str(job.get("status") or "")
                # jobs que morreram a meio (servidor reiniciou) — marcar falhou
                if st and not st.startswith(("Pronto", "Erro", "Falhou", "Falha", "Conclu")):
                    job = dict(job)
                    job["status"] = "Falha (reinício do servidor)"
                    job["progress"] = 0
                    job["error"] = job.get("error") or "Reinício do servidor durante a geração."
                jobs[jid] = job
    except Exception:
        pass

_jobs_load()

ALLOWED_IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp"}
ALLOWED_AUDIO_EXT = {".mp3", ".wav", ".m4a"}
ALLOWED_VIDEO_EXT = {".mp4", ".webm", ".mkv", ".mov", ".ogv", ".m4v"}
UPLOAD_NAME_RE = re.compile(r"^[a-f0-9]{12}\.(png|jpg|jpeg|webp|mp3|wav|m4a|mp4|webm|mkv|mov|ogv|m4v)$")
ALLOWED_VOICES = {
    "antonio": "pt-BR-AntonioNeural",
    "francisca": "pt-BR-FranciscaNeural",
    "thalita": "pt-BR-ThalitaMultilingualNeural",
    "duarte": "pt-PT-DuarteNeural",
    "raquel": "pt-PT-RaquelNeural",
    "ava": "en-US-AvaMultilingualNeural",
    "andrew": "en-US-AndrewMultilingualNeural",
    "jenny": "en-US-JennyNeural",
    "aria": "en-US-AriaNeural",
    "elvira": "es-ES-ElviraNeural",
    "alvaro": "es-ES-AlvaroNeural",
}

VOICES = ALLOWED_VOICES

DEFAULT_SCRIPT = """Você acha que precisa de muito dinheiro para começar? Não precisa. O primeiro passo é escolher um problema que as pessoas já têm e oferecer uma solução simples.

Em vez de comprar estoque, você pode vender um serviço: edição de vídeo, locução, design ou ajuda nas redes sociais.

Escolha uma habilidade, assista a tutoriais gratuitos e pratique todos os dias. Crie três exemplos para mostrar o que você sabe fazer.

Divulgue seu trabalho no WhatsApp, Instagram e TikTok. Fale com possíveis clientes e escute o que eles precisam.

No início, não precisa de um escritório ou de uma equipe. Comece com o celular e organize seus horários.

Depois do primeiro lucro, reinvista uma parte nos estudos e em equipamentos. Não gaste tudo de uma vez.

Lembre-se: resultados não são garantidos. Teste, aprenda e melhore a cada semana.

Seu próximo passo pode ser pequeno, mas constante. Escolha uma habilidade hoje e pratique por trinta minutos.

Siga este canal para mais conteúdos em português sobre dinheiro e trabalho."""

# (cor de fundo superior-esquerda, cor de fundo inferior-direita, brilho A, brilho B)
PALETTE = [
    ((7, 16, 37), (59, 32, 112), (34, 211, 238), (139, 92, 246)),
    ((13, 27, 62), (92, 26, 71), (96, 165, 250), (244, 114, 182)),
    ((6, 42, 40), (13, 84, 96), (45, 212, 191), (56, 189, 248)),
    ((34, 8, 18), (92, 24, 32), (251, 146, 60), (248, 113, 113)),
    ((12, 24, 58), (30, 58, 138), (129, 140, 248), (34, 211, 238)),
    ((30, 16, 56), (76, 29, 149), (196, 181, 253), (244, 114, 182)),
]


def update_job(job_id, status, progress, **extra):
    with jobs_lock:
        jobs[job_id].update({"status": status, "progress": progress})
        jobs[job_id].update(extra)
    _jobs_save()


def run_command(command):
    result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if result.returncode != 0:
        tail = (result.stderr or "Falha no ffmpeg")[-3000:]
        code = result.returncode
        if code < 0:
            raise RuntimeError(f"ffmpeg killed by signal {-code}\n{tail}")
        raise RuntimeError(f"ffmpeg exit {code}\n{tail}")


ASPECTS = {
    "vertical": (1080, 1920, 260),
    "horizontal": (1280, 720, 180),
    "square": (1080, 1080, 200),
}


def clamp_int(value, low, high, default):
    try:
        return max(low, min(high, int(value)))
    except (TypeError, ValueError):
        return default


def split_scenes(script, max_chars):
    blocks = re.split(r"\n\s*\n|-{3,}", script.strip())
    scenes = []
    for block in blocks:
        block = " ".join(line.strip() for line in block.splitlines() if line.strip())
        if not block:
            continue
        sentences = re.split(r"(?<=[.!?])\s+", block)
        current = ""
        for sentence in sentences:
            candidate = (current + " " + sentence).strip()
            if current and len(candidate) > max_chars:
                scenes.append(current)
                current = sentence
            else:
                current = candidate
            while len(current) > max_chars:
                cut = current.rfind(" ", 0, max_chars)
                if cut < 1:
                    cut = max_chars
                scenes.append(current[:cut].strip())
                current = current[cut:].strip()
        if current:
            scenes.append(current)
    return scenes or [script.strip()]


FONT_DIRS = [
    Path("/usr/share/fonts/truetype/liberation"),
    Path("/usr/share/fonts/truetype/dejavu"),
    Path("/usr/share/fonts/truetype/freefont"),
]
FONT_FILES = {
    ("bold", False): ["LiberationSans-Bold.ttf", "DejaVuSans-Bold.ttf", "FreeSansBold.ttf"],
    ("regular", False): ["LiberationSans-Regular.ttf", "DejaVuSans.ttf", "FreeSans.ttf"],
}


def font_path(bold=False):
    names = FONT_FILES[("bold" if bold else "regular", False)]
    for folder in FONT_DIRS:
        for name in names:
            candidate = folder / name
            if candidate.exists():
                return str(candidate)
    return None


_font_cache = {}


def get_font(size, bold=False):
    key = (int(size), bool(bold))
    if key in _font_cache:
        return _font_cache[key]
    path = font_path(bold)
    font = ImageFont.truetype(path, int(size)) if path else ImageFont.load_default()
    _font_cache[key] = font
    return font


def wrap_text(draw, text, font, max_width):
    lines = []
    current = ""
    for word in text.split():
        candidate = (current + " " + word).strip()
        if not current or draw.textlength(candidate, font=font) <= max_width:
            current = candidate
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def diagonal_gradient(width, height, top_left, bottom_right):
    """Gradiente diagonal suave (renderizado pequeno e ampliado)."""
    small = Image.new("RGB", (320, 180))
    px = small.load()
    for y in range(180):
        ratio_y = y / 179
        row_base = ratio_y * 0.55
        for x in range(0, 320, 2):
            ratio_x = x / 319
            t = min(1.0, row_base + ratio_x * 0.45)
            color = tuple(int(top_left[i] * (1 - t) + bottom_right[i] * t) for i in range(3))
            px[x, y] = color
            if x + 1 < 320:
                px[x + 1, y] = color
    return small.resize((width, height), Image.LANCZOS)


def add_radial_glow(image, center, radius, color, strength=90):
    glow = Image.new("L", image.size, 0)
    d = ImageDraw.Draw(glow)
    d.ellipse((center[0] - radius, center[1] - radius, center[0] + radius, center[1] + radius), fill=strength)
    glow = glow.filter(ImageFilter.GaussianBlur(radius // 2))
    tint = Image.new("RGB", image.size, color)
    return Image.composite(tint, image, glow.point(lambda v: v))


def add_vignette(image, strength=110):
    width, height = image.size
    vig = Image.radial_gradient("L").resize((width, height), Image.LANCZOS)
    dark = Image.new("RGB", (width, height), (0, 0, 0))
    return Image.composite(dark, image, vig.point(lambda v: int(v / 255 * strength)))


def draw_dot_grid(draw, width, height, spacing, alpha):
    for x in range(spacing // 2, width, spacing):
        for y in range(spacing // 2, height, spacing):
            draw.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(255, 255, 255, alpha))


def draw_letterspaced(draw, xy, text, font, fill, spacing=6):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += draw.textlength(ch, font=font) + spacing


def cover_crop(image, width, height):
    """Recorta (centrado) a imagem para preencher width×height."""
    src_w, src_h = image.size
    target = width / height
    source = src_w / src_h
    if source > target:  # mais larga que o alvo
        new_h = height
        new_w = int(src_w * (height / src_h))
        scaled = image.resize((new_w, new_h), Image.LANCZOS)
        left = (new_w - width) // 2
        return scaled.crop((left, 0, left + width, height))
    new_w = width
    new_h = int(src_h * (width / src_w))
    scaled = image.resize((new_w, new_h), Image.LANCZOS)
    top = (new_h - height) // 2
    return scaled.crop((0, top, width, top + height))


def make_slide(scene, index, total, title, aspect, path, reference_image=None, watermark=True, caption_zone="bottom"):
    width, height, _ = ASPECTS.get(aspect, ASPECTS["vertical"])
    vertical = height > width
    square = width == height
    top, bottom, glow_a, glow_b = PALETTE[index % len(PALETTE)]

    if reference_image:
        try:
            base = Image.open(reference_image).convert("RGB")
            image = cover_crop(base, width, height)
            darken = Image.new("RGB", (width, height), (2, 6, 23))
            image = Image.blend(image, darken, 0.62)
        except Exception:
            reference_image = None

    if not reference_image:
        image = diagonal_gradient(width, height, top, bottom).convert("RGB")
        image = add_radial_glow(image, (int(width * 0.92), int(height * 0.06)), int(width * 0.55), glow_a, 80)
        image = add_radial_glow(image, (int(width * 0.06), int(height * 0.94)), int(width * 0.6), glow_b, 70)

    overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw_dot_grid(ImageDraw.Draw(overlay), width, height, 52 if vertical else 40, 12)
    image = Image.alpha_composite(image.convert("RGBA"), overlay).convert("RGB")

    # Número gigante da cena como marca d'água
    wm_size = 400 if vertical else (300 if square else 260)
    watermark_font = get_font(wm_size, bold=True)
    wm_img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    wd = ImageDraw.Draw(wm_img)
    wm_w = wd.textlength(str(index + 1), font=watermark_font)
    wd.text((width - wm_w - int(0.05 * width), (height // 2) - int(wm_size * 0.42)),
            str(index + 1), font=watermark_font, fill=(255, 255, 255, 16))
    image = Image.alpha_composite(image.convert("RGBA"), wm_img).convert("RGB")
    image = add_vignette(image, 120)

    draw = ImageDraw.Draw(image, "RGBA")
    margin = int(width * 0.078)
    max_width = width - 2 * margin
    small = 23 if vertical else (30 if square else 17)
    body_size = 55 if vertical else (46 if square else 32)
    line_height = int(body_size * 1.28)

    # Zona segura para o zoom da câmara (Ken Burns nunca corta a marca nem o rodapé)
    brand_y = int(height * 0.082)

    # Barra superior: marca + contador
    brand_font = get_font(small, bold=True)
    draw.ellipse((margin, brand_y + 4, margin + 12, brand_y + 16), fill=(34, 211, 238, 255))
    draw_letterspaced(draw, (margin + 24, brand_y), BRAND_NAME, brand_font, (226, 232, 240, 235), spacing=7)
    counter = f"{index + 1:02d} / {total:02d}"
    counter_font = get_font(small, bold=True)
    draw.text((width - margin - draw.textlength(counter, font=counter_font), brand_y),
              counter, font=counter_font, fill=(148, 163, 184, 255))

    # Linha divisória fina
    div_y = brand_y + (52 if vertical else (44 if square else 36))
    draw.line((margin, div_y, width - margin, div_y), fill=(255, 255, 255, 36), width=2)

    # Kicker: título do vídeo em ciano
    kicker = " ".join(EMOJI_RE.sub("", (title or "")).split()).upper()[:60]
    kicker_h = int(34 if vertical else (28 if square else 26)) if kicker else 0

    body_font = get_font(body_size, bold=True)
    body_lines = wrap_text(draw, scene, body_font, max_width)
    bar_offset = int(46 if vertical else (38 if square else 30))
    content_h = kicker_h + bar_offset + len(body_lines) * line_height

    # Centrar verticalmente o bloco, reservando a zona das legendas
    bar_y = height - int(height * 0.125)
    top_limit = div_y + 10
    bottom_limit = bar_y - int(height * 0.035)
    if caption_zone == "center":
        bottom_limit = int(height * 0.34)          # texto na faixa superior; legenda ao centro
    elif caption_zone == "top":
        top_limit = int(height * 0.30)             # legenda no topo (sob a marca); texto em baixo
    y = max(top_limit, top_limit + (bottom_limit - top_limit - content_h) // 2)

    if kicker:
        kicker_font = get_font(24 if vertical else (20 if square else 17), bold=True)
        draw_letterspaced(draw, (margin, y), kicker, kicker_font, (34, 211, 238, 255), spacing=4)
        y += kicker_h

    # Barra de acento gradiente
    bar_w = int(width * 0.26)
    for i in range(bar_w):
        t = i / bar_w
        color = (int(139 + (34 - 139) * t), int(92 + (211 - 92) * t), int(246 + (238 - 246) * t))
        draw.line((margin + i, y, margin + i, y + (7 if vertical else (6 if square else 5))), fill=color)
    y += bar_offset

    shadow_offset = 3 if vertical else 2
    for line in body_lines:
        draw.text((margin + shadow_offset, y + shadow_offset), line, font=body_font, fill=(0, 0, 0, 160))
        draw.text((margin, y), line, font=body_font, fill=(248, 250, 252, 255))
        y += line_height

    if watermark:
        # Rodapé: barra de progresso + marca
        track_w = width - 2 * margin
        draw.rounded_rectangle((margin, bar_y, margin + track_w, bar_y + 6), radius=3, fill=(255, 255, 255, 40))
        fill_w = int(track_w * (index + 1) / total)
        for i in range(max(1, fill_w)):
            t = i / max(1, fill_w)
            color = (int(139 + (34 - 139) * t), int(92 + (211 - 92) * t), int(246 + (238 - 246) * t))
            draw.line((margin + i, bar_y, margin + i, bar_y + 6), fill=color)
        footer_font = get_font(21 if vertical else (26 if square else 15))
        draw.text((margin, bar_y + 20), BRAND_FOOTER, font=footer_font, fill=(148, 163, 184, 220))
        cta = "@centraldark"
        draw.text((width - margin - draw.textlength(cta, font=footer_font), bar_y + 20),
                  cta, font=footer_font, fill=(148, 163, 184, 220))

    image.save(path, "PNG")


def format_ts_ass(seconds):
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = seconds % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def format_ts_srt(seconds):
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    ms = int(round((seconds - int(seconds)) * 1000))
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


EMOJI_RE = re.compile(
    "[\U0001F000-\U0001FAFF"   # emoticons / símbolos / pictogramas suplementares
    "\u2600-\u27BF"            # símbolos diversos + dingbats
    "\u2B00-\u2BFF"            # símbolos e setas adicionais
    "\uFE00-\uFE0F"            # seletores de variação
    "\u200D"                   # zero-width joiner (emoji compostos)
    "\u20E3"                   # keycap
    "\u00A9\u00AE\u2122\u2139]" # © ® ™ ℹ
)


def strip_and_anchor_emojis(text):
    """Separa emojis do texto que vai para o TTS (a voz não pronuncia emojis).

    Devolve (texto_sem_emojis, anchors) — anchors = lista de (índice_do_token_limpo_ou_-1, emojis),
    pela ordem original. Usado para devolver os emojis às legendas depois do TTS.
    """
    tokens = text.split()
    cleaned, anchors = [], []
    last_ci = -1
    for tok in tokens:
        em = "".join(EMOJI_RE.findall(tok))
        core = EMOJI_RE.sub("", tok).strip()
        if core:
            cleaned.append(core)
            last_ci = len(cleaned) - 1
        if em:
            target = (len(cleaned) - 1) if core else last_ci
            anchors.append((target, em))
    return " ".join(cleaned), anchors


def attach_emojis_to_words(words, anchors):
    """Cola cada emoji de volta na palavra anterior nos tempos do TTS.

    Legendas (ASS/SRT) passam a mostrar o emoji; o áudio fica limpo (sem pronúncia
    de nomes de emoji em inglês). Nunca falha: emojis extra são ignorados.
    """
    if not anchors:
        return words
    out = [dict(w) for w in words]
    if not out:
        return out
    for idx, emo in anchors:
        if idx < 0:
            out[0]["text"] = (emo + " " + out[0]["text"]).strip()
        else:
            j = min(idx, len(out) - 1)
            out[j]["text"] = (out[j]["text"] + " " + emo).strip()
    return out


def group_words(words, max_words=5, max_chars=34):
    """Agrupa palavras em linhas curtas para leitura no mobile.

    Regras de boas práticas (fontes em docs/CENTRAL_DARK.md):
      - 2 linhas no máximo; 3–6 palavras por grupo
      - teto de caracteres por linha (~35 em vertical, ~40 em horizontal)
      - quebra em pontuação forte, nunca no meio de uma frase longa
    """
    groups = []
    current = []
    cur_len = 0
    for word in words:
        token = word["text"].strip()
        extra = len(token) + (1 if current else 0)
        if current and (len(current) >= max_words or cur_len + extra > max_chars):
            groups.append(current)
            current, cur_len = [], 0
            extra = len(token)
        current.append(word)
        cur_len += extra
        ends_punct = bool(re.search(r"[.!?;:]$", token))
        if ends_punct:
            groups.append(current)
            current, cur_len = [], 0
    if current:
        groups.append(current)
    return groups


def escape_ass(text):
    return text.replace("\\", "\\\\").replace("{", "(").replace("}", ")")


CAPTION_COLORS = {
    "yellow": "&H0000FFFF",
    "cyan": "&H00FFFF00",
    "white": "&H00FFFFFF",
    "green": "&H0000FF00",
    "pink": "&H00FF00FF",
}
CAPTION_SIZE = {"P": 0.8, "M": 1.0, "G": 1.3}
CAPTION_STYLES = ("destaque", "pop", "caixa", "neon", "minimo", "chave")

NUMBER_RE = re.compile(r"\d")


def keyword_indices(group):
    """Palavras-chave para o estilo 'chave': números, percentagens, valores e anos.

    Ênfase seletiva (1 destaque por frase, no máximo 2) — nunca em cada palavra.
    Se não houver palavra-chave clara, não destacamos nada (regra: na dúvida, não destacar).
    """
    hits = []
    for j, word in enumerate(group):
        t = word["text"].strip()
        if NUMBER_RE.search(t) or "%" in t or "R$" in t:
            hits.append(j)
        if len(hits) >= 2:
            break
    return set(hits)


def build_ass(words, cfg):
    aspect = cfg.get("aspect", "vertical")
    width, height, _ = ASPECTS.get(aspect, ASPECTS["vertical"])
    vertical = height > width
    square = width == height
    base_font = 66 if vertical else (54 if square else 40)
    style = cfg.get("style", "destaque")
    if style not in CAPTION_STYLES:
        style = "destaque"
    font_size = int(base_font * CAPTION_SIZE.get(cfg.get("size"), 1.0))
    outline = 5 if vertical else 4
    position = cfg.get("position", "bottom")
    if position == "top":
        alignment, margin_v = 8, int(height * 0.085)
    elif position == "center":
        alignment, margin_v = 5, 20
    else:
        alignment, margin_v = 2, int(height * (0.135 if vertical else (0.13 if square else 0.11)))
    highlight = CAPTION_COLORS.get(cfg.get("color", "yellow"), CAPTION_COLORS["yellow"])
    base = "&H00FFFFFF"

    # Estilo "caixa": BorderStyle=3 desenha uma caixa opaca atrás do texto
    if style == "caixa":
        border_style, box_alpha, box_outline = 3, "&H82000000", 5
    else:
        border_style, box_alpha, box_outline = 1, "&H64000000", outline
    if style == "minimo":
        box_outline = 3

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {width}
PlayResY: {height}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,Liberation Sans,{font_size},{base},{highlight},&H00000000,{box_alpha},-1,0,0,0,100,100,0,0,{border_style},{box_outline},1,{alignment},60,60,{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, Effect, Text
"""

    def token_for(j, i, word_text, keywords=()):
        token = escape_ass(word_text)
        is_active = j == i
        if style == "chave":
            # Ênfase silenciosa: frase em branco, palavras-chave em cor de acento
            if j in keywords:
                return f"{{\\c{highlight}&\\fscx112\\fscy112}}{token}{{\\c{base}&\\fscx100\\fscy100}}"
            return token
        if style == "destaque" or style == "caixa":
            if is_active:
                return f"{{\\c{highlight}&}}{token}{{\\c{base}&}}"
            return token
        if style == "pop":
            if is_active:
                return (
                    f"{{\\c{highlight}&\\fscx78\\fscy78"
                    f"\\t(0,120,\\fscx132\\fscy132)"
                    f"\\t(120,250,\\fscx100\\fscy100)}}{token}"
                    f"{{\\c{base}&\\fscx100\\fscy100}}"
                )
            return f"{{\\fscx100\\fscy100}}{token}"
        if style == "neon":
            if is_active:
                return f"{{\\bord4\\blur7\\c{highlight}&}}{token}{{\\c{base}&\\blur0\\bord{outline}}}"
            return token
        # minimo: sem destaque, branco puro
        return token

    events = []
    max_chars = 34 if vertical else (38 if square else 44)
    groups = group_words(words, max_words=5, max_chars=max_chars)
    for gi, group in enumerate(groups):
        following = groups[gi + 1][0]["start"] if gi + 1 < len(groups) else None
        group_start = group[0]["start"]
        group_end = group[-1]["end"] + 0.25
        if following is not None:
            # tempo mínimo de leitura por linha: ~1 s; nunca sobrepor a próxima linha
            group_end = min(max(group_end, group_start + 1.0), following)
        else:
            group_end = max(group_end, group_start + 1.0)
        keywords = keyword_indices(group) if style == "chave" else set()
        for i, word in enumerate(group):
            start = max(group_start, word["start"])
            end = group[i + 1]["start"] if i + 1 < len(group) else group_end
            parts = [token_for(j, i, w["text"], keywords) for j, w in enumerate(group)]
            events.append(
                f"Dialogue: 0,{format_ts_ass(start)},{format_ts_ass(end)},Caption,,0,0,0,{' '.join(parts)}"
            )
    return header + "\n".join(events) + "\n"


async def collect_tts(text, voice_id, mp3_path, rate="+6%", pitch="+0Hz", volume="+0%"):
    """Gera narração + tempos de cada palavra (offset/duração em unidades de 100 ns)."""
    communicate = edge_tts.Communicate(text, voice_id, rate=rate, pitch=pitch, volume=volume, boundary="WordBoundary")
    audio = bytearray()
    words = []
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio":
            audio += chunk["data"]
        elif chunk.get("type") == "WordBoundary":
            words.append({
                "text": chunk.get("text", ""),
                "start": chunk["offset"] / 1e7,
                "end": (chunk["offset"] + chunk["duration"]) / 1e7,
            })
    Path(mp3_path).write_bytes(bytes(audio))
    return words


def zoompan_filter(index, width, height, frames, fps=30, motion="cinematic"):
    """Movimento de câmara sincronizado: cada cena arranca e termina com a
    moldura em z=1.0, o que mantém a marca/rodapé alinhados nos cortes e
    deixa qualquer transição (xfade) limpa.

    Modos:
      - cinematic: respiração de zoom suave (+/-8%) alternando com pan lateral
      - dynamic: respiração forte de zoom (+/-16%) alternando com pan lateral
      - none: sem movimento
    """
    if motion == "none":
        return f"scale={width}:{height}:flags=lanczos,format=yuv420p"
    if motion == "dynamic":
        amplitude, pan_z = "0.16", "1.17"
    else:  # cinematic
        amplitude, pan_z = "0.09", "1.10"

    if index % 2 == 0:
        # respiração: z = 1 + A*sin(pi * on/frames) — começa e termina em 1.0
        z = f"1.0001+{amplitude}*sin(3.14159*on/{frames})"
        x = "iw/2-(iw/zoom/2)"
        y = "ih/2-(ih/zoom/2)"
    else:
        # pan de ida e volta com zoom constante: x = 0..max..0
        z = pan_z
        x = f"(iw-iw/zoom)*(0.5-0.5*cos(6.28318*on/{frames}))"
        y = "ih/2-(ih/zoom/2)"
    return (
        f"scale={width * 2}:{height * 2}:flags=lanczos,"
        f"zoompan=z='{z}':x='{x}':y='{y}':d=1:s={width}x{height}:fps={fps},"
        f"format=yuv420p"
    )


AMBIENT_SETS = [
    (73.416, 110.0, 146.832),   # D2 · A2 · D3
    (61.735, 92.499, 138.591),  # B1 · F#2 · C#3
]


def music_chain(command, music, music_file_path, scene_index, duration):
    """Anexa os inputs de música/voz a `command` e devolve (filtro, label da fonte).

    Convenção: a narração é sempre o input [1:a]; a música entra a partir do input 2.
    """
    audio_filter = "[1:a]aformat=sample_rates=24000:channel_layouts=mono[vox]"
    if music == "file" and music_file_path:
        command += ["-stream_loop", "-1", "-i", str(music_file_path)]
        audio_filter += (
            ";[2:a]volume=0.16,lowpass=f=14000[amb]"
            ";[vox][amb]amix=inputs=2:duration=first:normalize=0[aout]"
        )
        return audio_filter, "[aout]"
    if music == "ambient" and AMBIENT_MUSIC:
        f1, f2, f3 = AMBIENT_SETS[scene_index % len(AMBIENT_SETS)]
        command += [
            "-f", "lavfi", "-i", f"sine=frequency={f1:.3f}:duration={duration:.3f}:sample_rate=24000",
            "-f", "lavfi", "-i", f"sine=frequency={f2:.3f}:duration={duration:.3f}:sample_rate=24000",
            "-f", "lavfi", "-i", f"sine=frequency={f3:.3f}:duration={duration:.3f}:sample_rate=24000",
        ]
        audio_filter += (
            ";[2:a]volume=0.045,lowpass=f=520[a1]"
            ";[3:a]volume=0.030,lowpass=f=520[a2]"
            ";[4:a]volume=0.018,lowpass=f=520[a3]"
            ";[a1][a2][a3]amix=inputs=3:normalize=0[amb]"
            ";[vox][amb]amix=inputs=2:duration=first:normalize=0[aout]"
        )
        return audio_filter, "[aout]"
    return audio_filter, "[vox]"


def build_segment_command(slide_path, wav_path, segment_path, scene_index, width, height, duration,
                           ass_path=None, music="ambient", music_file_path=None, motion="cinematic", cut="fade"):
    fps = 30
    frames = max(1, int(duration * fps))
    vf = zoompan_filter(scene_index, width, height, frames, fps, motion)
    if cut == "fade":
        vf += f",fade=t=in:st=0:d=0.35,fade=t=out:st={max(0.0, duration - 0.35):.2f}:d=0.35"
    if ass_path:
        vf += f",ass='{ass_path}'"

    command = [
        FFMPEG, "-y",
        "-loop", "1", "-framerate", str(fps), "-i", str(slide_path),
        "-i", str(wav_path),
    ]
    audio_filter, audio_out = music_chain(command, music, music_file_path, scene_index, duration)
    audio_filter += f";{audio_out}loudnorm=I=-16:TP=-1.5:LRA=11[af]"
    audio_out = "[af]"

    command += [
        "-filter_complex", f"{audio_filter}",
        "-map", "0:v", "-map", audio_out,
        "-vf", vf,
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
        "-c:a", "aac", "-b:a", "192k",
        "-pix_fmt", "yuv420p", "-r", str(fps),
        "-t", f"{duration:.3f}",
        str(segment_path),
    ]
    return command


def build_broll_segment_command(clip_path, wav_path, segment_path, scene_index, total_scenes, width, height, duration,
                                ass_path=None, music="ambient", music_file_path=None, cut="fade", watermark=True):
    """Fundo em vídeo real (B-roll): o clip cobre o frame (cover, centrado) e é
    escurecido para as legendas respirarem; loop até à duração da narração.
    Sem slide: marca própria desenhada diretamente no vf (drawtext/drawbox)."""
    fps = 30
    vf = (
        f"scale={width}:{height}:force_original_aspect_ratio=increase,"
        f"crop={width}:{height},setsar=1,eq=brightness=-0.14"
    )
    if cut == "fade":
        vf += f",fade=t=in:st=0:d=0.35,fade=t=out:st={max(0.0, duration - 0.35):.2f}:d=0.35"
    if watermark:
        side = int(width * 0.078)
        small = int(height * 0.0165)
        tiny = int(height * 0.012)
        bar_h = max(4, int(height * 0.0032))
        track_y = int(height * 0.946)
        track_w = width - 2 * side
        fill_w = max(bar_h, int(track_w * (scene_index + 1) / max(1, total_scenes)))
        font = "Liberation Sans"
        vf += (
            f",drawtext=text='CENTRAL DARK':x={side}:y={int(height * 0.052)}:fontsize={small}:"
            f"fontcolor=white@0.9:font='{font}':borderw=2:bordercolor=black@0.55,"
            f"drawtext=text='{scene_index + 1:02d} / {total_scenes:02d}':x=w-tw-{side}:y={int(height * 0.052)}:"
            f"fontsize={small}:fontcolor=white@0.9:font='{font}':borderw=2:bordercolor=black@0.55,"
            f"drawtext=text='@centraldark':x=w-tw-{side}:y={int(height * 0.905)}:fontsize={tiny}:"
            f"fontcolor=white@0.75:font='{font}':borderw=1:bordercolor=black@0.5,"
            f"drawbox=x={side}:y={track_y}:w={track_w}:h={bar_h}:color=0xFFFFFF@0.13:t=fill,"
            f"drawbox=x={side}:y={track_y}:w={fill_w}:h={bar_h}:color=0x38BDF8@0.95:t=fill"
        )
    if ass_path:
        vf += f",ass='{ass_path}'"

    command = [
        FFMPEG, "-y",
        "-stream_loop", "-1", "-i", str(clip_path),
        "-i", str(wav_path),
    ]
    audio_filter, audio_out = music_chain(command, music, music_file_path, scene_index, duration)
    audio_filter += f";{audio_out}loudnorm=I=-16:TP=-1.5:LRA=11[af]"
    audio_out = "[af]"

    command += [
        "-filter_complex", f"{audio_filter}",
        "-map", "0:v", "-map", audio_out,
        "-vf", vf,
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
        "-c:a", "aac", "-b:a", "192k",
        "-pix_fmt", "yuv420p", "-r", str(fps),
        "-t", f"{duration:.3f}",
        str(segment_path),
    ]
    return command


XFADE_TRANSITIONS = ("fade", "fadeblack", "slideleft", "circleopen", "wipeleft")
XFADE_DURATION = 0.45


def build_xfade_command(segments, durations, final_path, transition):
    """Encadeia as cenas com transições xfade (vídeo) + acrossfade (áudio)."""
    if transition not in XFADE_TRANSITIONS:
        transition = "fade"
    t = XFADE_DURATION
    inputs = []
    for seg in segments:
        inputs += ["-i", str(seg)]

    filters = []
    n = len(segments)
    prev_v = "[0:v]"
    prev_a = "[0:a]"
    elapsed = durations[0]
    for i in range(1, n):
        out_v = f"[v{i}]"
        out_a = f"[a{i}]"
        offset = max(0.0, elapsed - t)
        filters.append(
            f"{prev_v}[{i}:v]xfade=transition={transition}:duration={t}:offset={offset:.3f}{out_v}"
        )
        filters.append(
            f"{prev_a}[{i}:a]acrossfade=d={t}:c1=tri:c2=tri{out_a}"
        )
        prev_v, prev_a = out_v, out_a
        elapsed += durations[i] - t

    command = [
        FFMPEG, "-y", *inputs,
        "-filter_complex", ";".join(filters),
        "-map", prev_v, "-map", prev_a,
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
        "-c:a", "aac", "-b:a", "192k",
        "-pix_fmt", "yuv420p", "-r", "30",
        str(final_path),
    ]
    return command


async def process_job(job_id, title, script, voice_key, aspect, options):
    width, height, max_chars = ASPECTS.get(aspect, ASPECTS["vertical"])
    scenes = split_scenes(script, max_chars)
    voice_id = VOICES.get(voice_key, VOICES["antonio"])
    job_dir = OUTPUT_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    total = len(scenes)
    segments = []
    segment_durations = []
    srt_entries = []
    cursor = 0.0
    vertical = height > width
    reference_image = options.get("reference_image_path")
    music = options.get("music", "ambient")
    music_file_path = options.get("music_file_path")
    watermark = options.get("watermark", True)
    captions_on = options.get("captions", True)
    motion = options.get("motion", "cinematic")
    transition = options.get("transition", "none")
    ass_cfg = {
        "aspect": aspect,
        "color": options.get("caption_color", "yellow"),
        "size": options.get("caption_size", "M"),
        "position": options.get("caption_position", "bottom"),
        "style": options.get("caption_style", "destaque"),
    }

    for index, scene in enumerate(scenes):
        update_job(job_id, f"Gerando narração da cena {index + 1} de {total}", int(5 + 40 * index / total))
        mp3_path = job_dir / f"cena_{index:03d}.mp3"
        wav_path = job_dir / f"cena_{index:03d}.wav"
        tts_scene, emoji_anchors = strip_and_anchor_emojis(scene)
        words = await collect_tts(tts_scene, voice_id, mp3_path,
                                  options.get("rate", "+6%"),
                                  options.get("pitch", "+0Hz"),
                                  options.get("volume", "+0%"))
        words = attach_emojis_to_words(words, emoji_anchors)
        scene_groups = group_words(words, max_chars=34 if vertical else 44)
        for gi, group in enumerate(scene_groups):
            following = scene_groups[gi + 1][0]["start"] if gi + 1 < len(scene_groups) else None
            group_end = group[-1]["end"] + 0.25
            if following is not None:
                group_end = min(group_end, following)
            srt_entries.append((group[0]["start"] + cursor, group_end + cursor,
                                " ".join(w["text"] for w in group)))
        ass_path = None
        if captions_on:
            ass_path = job_dir / f"legenda_{index:03d}.ass"
            ass_path.write_text(build_ass(words, ass_cfg), encoding="utf-8")
        run_command([FFMPEG, "-y", "-i", str(mp3_path), "-ac", "1", "-ar", "24000", str(wav_path)])
        with wave.open(str(wav_path), "rb") as wav_file:
            duration = max(1.2, wav_file.getnframes() / wav_file.getframerate())
        cursor += duration

        update_job(job_id, f"Criando a cena {index + 1} de {total}", int(45 + 45 * index / total))
        caption_zone = ass_cfg["position"] if captions_on else "bottom"
        video_ref = bool(reference_image) and Path(reference_image).suffix.lower() in ALLOWED_VIDEO_EXT

        segment_path = job_dir / f"segmento_{index:03d}.mp4"
        cut = "fade" if transition == "none" else "cut"
        if video_ref:
            run_command(build_broll_segment_command(reference_image, wav_path, segment_path, index, total,
                                                      width, height, duration, ass_path, music, music_file_path,
                                                      cut=cut, watermark=watermark))
        else:
            slide_path = job_dir / f"cena_{index:03d}.png"
            make_slide(EMOJI_RE.sub("", scene).strip(), index, total, title, aspect, slide_path,
                       reference_image=reference_image, watermark=watermark, caption_zone=caption_zone)
            run_command(build_segment_command(slide_path, wav_path, segment_path, index, width, height,
                                              duration, ass_path, music, music_file_path, motion, cut))
        segments.append(segment_path)
        segment_durations.append(duration)
        mp3_path.unlink(missing_ok=True)

    update_job(job_id, "Juntando todas as cenas...", 96)
    final_path = OUTPUT_DIR / f"{job_id}.mp4"
    if transition == "none" or len(segments) < 2:
        concat_path = job_dir / "concat.txt"
        concat_path.write_text("".join(f"file '{segment}'\n" for segment in segments), encoding="utf-8")
        run_command([
            FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(concat_path),
            "-c", "copy", str(final_path),
        ])
    else:
        try:
            run_command(build_xfade_command(segments, segment_durations, final_path, transition))
        except Exception as exc:
            print(f"[{job_id}] xfade assembly failed, falling back to concat: {exc}")
            concat_path = job_dir / "concat.txt"
            concat_path.write_text("".join(f"file '{segment}'\n" for segment in segments), encoding="utf-8")
            run_command([
                FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(concat_path),
                "-c", "copy", str(final_path),
            ])
    srt_path = OUTPUT_DIR / f"{job_id}.srt"
    srt_path.write_text(
        "".join(
            f"{index}\n{format_ts_srt(start)} --> {format_ts_srt(end)}\n{text}\n\n"
            for index, (start, end, text) in enumerate(srt_entries, start=1)
        ),
        encoding="utf-8",
    )
    update_job(
        job_id, "Pronto", 100,
        video_url=f"{VIDEO_URL_PREFIX}/{job_id}.mp4",
        srt_url=f"{VIDEO_URL_PREFIX}/{job_id}.srt",
    )


def worker(job_id, title, script, voice_key, aspect, options):
    try:
        asyncio.run(process_job(job_id, title, script, voice_key, aspect, options))
    except Exception as exc:
        update_job(job_id, "Erro ao gerar o vídeo", -1, error=str(exc))


@app.route("/health")
def health():
    # Reporta o combo de provedores de imagem configurados — booleans apenas,
    # sem nenhum segredo. Honestidade: mostra o que está «a funcionar de facto» vs só declarado.
    gpu = bool(os.environ.get("GPU_WORKER_URL"))
    cf = bool(os.environ.get("CLOUDFLARE_ACCOUNT_ID")) and bool(os.environ.get("CLOUDFLARE_API_TOKEN"))
    poll = True
    priority = "northflank-gpu" if gpu else ("cloudflare-workers-ai" if cf else "pollinations.ai")
    return jsonify({
        "status": "ok",
        "service": "central-dark-video",
        "ambient_music": AMBIENT_MUSIC,
        "image_provider_priority": [p for p in ["northflank-gpu", "cloudflare-workers-ai", "pollinations.ai"] if (
            (p == "northflank-gpu" and gpu) or (p == "cloudflare-workers-ai" and cf) or p == "pollinations.ai"
        )],
        "image_providers": {
            "northflank-gpu": gpu,
            "cloudflare-workers-ai": cf,
            "pollinations.ai": poll,
        },
        "image_provider_active": priority,
    })


@app.route("/")
def index():
    return render_template("index.html", default_script=DEFAULT_SCRIPT)


@app.route("/generate", methods=["POST"])
def generate():
    data = request.get_json(silent=True) or {}
    script = (data.get("script") or "").strip()
    title = (data.get("title") or "Central Dark").strip()[:90]
    voice_key = data.get("voice") if data.get("voice") in VOICES else "antonio"
    aspect = data.get("aspect") if data.get("aspect") in ASPECTS else "vertical"
    if not script:
        return jsonify({"error": "Escreva um roteiro antes de gerar."}), 400
    if len(script) > 8000:
        return jsonify({"error": "O roteiro pode ter no máximo 8.000 caracteres."}), 400

    rate_val = clamp_int(data.get("voice_rate"), -30, 30, 6)
    pitch_val = clamp_int(data.get("voice_pitch"), -40, 40, 0)
    volume_val = clamp_int(data.get("voice_volume"), -40, 20, 0)

    def valid_upload(name, kinds):
        if not name:
            return None
        if not UPLOAD_NAME_RE.match(name):
            return None
        ext = Path(name).suffix.lower()
        allowed = {"image": ALLOWED_IMAGE_EXT, "audio": ALLOWED_AUDIO_EXT, "video": ALLOWED_VIDEO_EXT}.get(kinds, ALLOWED_IMAGE_EXT)
        if ext not in allowed:
            return None
        candidate = UPLOAD_DIR / name
        return str(candidate) if candidate.exists() else None

    reference_name = data.get("reference_image")
    music_file_name = data.get("music_file")
    background = "image" if data.get("background") == "image" else "gradient"
    music = data.get("music") if data.get("music") in ("ambient", "none", "file") else "ambient"

    options = {
        "rate": f"{rate_val:+d}%",
        "pitch": f"{pitch_val:+d}Hz",
        "volume": f"{volume_val:+d}%",
        "captions": bool(data.get("captions", True)),
        "caption_color": data.get("caption_color") if data.get("caption_color") in CAPTION_COLORS else "yellow",
        "caption_size": data.get("caption_size") if data.get("caption_size") in CAPTION_SIZE else "M",
        "caption_position": data.get("caption_position") if data.get("caption_position") in ("bottom", "center", "top") else "bottom",
        "caption_style": data.get("caption_style") if data.get("caption_style") in CAPTION_STYLES else "destaque",
        "motion": data.get("motion") if data.get("motion") in ("cinematic", "dynamic", "none") else "cinematic",
        "transition": data.get("transition") if data.get("transition") in ("none",) + XFADE_TRANSITIONS else "none",
        "reference_image_path": (valid_upload(reference_name, "image") or valid_upload(reference_name, "video")) if background == "image" else None,
        "music": music,
        "music_file_path": valid_upload(music_file_name, "audio") if music == "file" else None,
        "watermark": bool(data.get("watermark", True)),
    }
    if background == "image" and not options["reference_image_path"]:
        options["reference_image_path"] = None
        options["background"] = "gradient"
    if music == "file" and not options["music_file_path"]:
        options["music"] = "ambient"

    job_id = uuid.uuid4().hex[:12]
    with jobs_lock:
        jobs[job_id] = {"status": "Na fila", "progress": 0}
    _jobs_save()
    threading.Thread(target=worker, args=(job_id, title, script, voice_key, aspect, options), daemon=True).start()
    return jsonify({"job_id": job_id})


@app.route("/upload", methods=["POST"])
def upload():
    file = request.files.get("file")
    if not file or not file.filename:
        return jsonify({"error": "Nenhum ficheiro enviado."}), 400
    suffix = Path(file.filename).suffix.lower()
    kind = None
    if suffix in ALLOWED_IMAGE_EXT:
        kind = "image"
    elif suffix in ALLOWED_AUDIO_EXT:
        kind = "audio"
    elif suffix in ALLOWED_VIDEO_EXT:
        kind = "video"
    else:
        return jsonify({"error": "Formato não suportado (imagem: png/jpg/webp; áudio: mp3/wav/m4a; vídeo: mp4/webm/mkv/mov/ogv/m4v)."}), 400

    name = f"{uuid.uuid4().hex[:12]}{suffix}"
    target = UPLOAD_DIR / name
    file.save(target)
    return jsonify({"file": name, "kind": kind, "size": target.stat().st_size})


@app.route("/voice-preview", methods=["POST"])
def voice_preview():
    data = request.get_json(silent=True) or {}
    voice_key = data.get("voice") if data.get("voice") in VOICES else "antonio"
    rate_val = clamp_int(data.get("voice_rate"), -30, 30, 6)
    pitch_val = clamp_int(data.get("voice_pitch"), -40, 40, 0)
    volume_val = clamp_int(data.get("voice_volume"), -40, 20, 0)
    text = "Esta é uma prévia da sua voz no Central Dark."

    async def _make():
        out = OUTPUT_DIR / f"preview_{uuid.uuid4().hex[:12]}.mp3"
        communicate = edge_tts.Communicate(
            text,
            VOICES[voice_key],
            rate=f"{rate_val:+d}%",
            pitch=f"{pitch_val:+d}Hz",
            volume=f"{volume_val:+d}%",
        )
        await communicate.save(str(out))
        return out

    out = asyncio.run(_make())
    return jsonify({"preview_url": f"{VIDEO_URL_PREFIX}/{out.name}"})


# ===== Imagem por IA (pollinations.ai — plano gratuito, ~1 imagem/45s) =====
POLLINATIONS_URL = "https://image.pollinations.ai/prompt/"
AI_IMAGE_STYLES = {
    "cinematic": "epic cinematic photograph, film still, dramatic lighting, 35mm, high detail",
    "anime": "anime style, vibrant colors, cel shading, dynamic action pose, high quality anime illustration",
    "cartoon": "flat cartoon illustration, bold colors, clean lines, vector art style",
    "3d": "3d render, octane render, subsurface scattering, ultra detailed",
    "painting": "oil painting, dramatic brushstrokes, chiaroscuro lighting, artstation",
    "neon": "neon noir, cyberpunk, glowing neon lights, dark rainy atmosphere",
}
AI_IMAGE_SIZES = {"vertical": (576, 1024), "square": (768, 768), "horizontal": (1024, 576)}


def fetch_gpu_worker(final_prompt, width, height, seed):
    """Worker GPU próprio na Northflank (GPU_WORKER_URL + GPU_WORKER_KEY).

    Devolve (bytes, mime). Levanta exceção em qualquer falha — o chamador faz
    fallback automático para o plano gratuito do Pollinations.
    """
    url = os.environ.get("GPU_WORKER_URL", "").rstrip("/")
    if not url:
        raise RuntimeError("GPU_WORKER_URL não configurado")
    key = os.environ.get("GPU_WORKER_KEY", "")
    payload = json.dumps({
        "prompt": final_prompt, "width": width, "height": height, "seed": int(seed),
    }).encode("utf-8")
    req = urllib.request.Request(
        url + "/image", data=payload, method="POST",
        headers={"Content-Type": "application/json", "X-Worker-Key": key},
    )
    with urllib.request.urlopen(req, timeout=600) as resp:
        body = resp.read()
        mime = resp.headers.get_content_type() or ""
    if len(body) > 16 * 1024 * 1024:
        raise RuntimeError("imagem do worker excede 16 MB")
    if body[:8] == b"\x89PNG\r\n\x1a\n":
        return body, "image/png"
    return body, mime if mime.startswith("image/") else "image/jpeg"


def fetch_cloudflare_image(final_prompt, seed, steps=4):
    """FLUX.1 schnell via Cloudflare Workers AI — grátis: 10.000 neurónios/dia por conta
    (FLUX schnell: ~57 neurónios por imagem 1024×1024 com 4 passos ⇒ ~170 imagens/dia).
    Sem cartão, sem GPU, saída sempre ~1024×1024. Reseta a 00:00 UTC.

    Nota honesta: o endpoint FLUX.1 schnell NÃO aceita o parâmetro `seed`
    (rejeita com 400 «Additional or unevaluated properties '/seed'») — por isso
    `seed` é aceito só para compatibilidade de assinatura e ignorado aqui; o
    resultado é aleatório (reseed servidor por pedido). A imagem volta em ~1024×1024.

    Devolve (bytes, mime). Levanta exceção em qualquer falha — o chamador faz
    fallback automático para o Pollinations (gratuito, com marca d'água).
    """
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
    token = os.environ.get("CLOUDFLARE_API_TOKEN", "")
    if not account or not token:
        raise RuntimeError("CLOUDFLARE_ACCOUNT_ID/CLOUDFLARE_API_TOKEN não configurados")
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/@cf/black-forest-labs/flux-1-schnell"
    # NOTA (verificado 2026-12-29): o endpoint FLUX.1 schnell rejeita qualquer
    # chave extra (seed, negative_prompt, …) com 400. Só aceita prompt + steps.
    payload = json.dumps({
        "prompt": final_prompt[:2000],
        "steps": clamp_int(steps, 1, 8, 4),
    }).encode("utf-8")
    req = urllib.request.Request(
        url, data=payload, method="POST",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "User-Agent": WM_UA},
    )
    with urllib.request.urlopen(req, timeout=180) as resp:
        data = json.loads(resp.read().decode("utf-8", errors="ignore"))
    if not data.get("success", False):
        raise RuntimeError(f"Cloudflare Workers AI recusou: {str(data.get('errors'))[:200]}")
    b64 = (data.get("result") or {}).get("image") or ""
    if not b64:
        raise RuntimeError("Cloudflare Workers AI: resposta sem imagem")
    image_bytes = base64.b64decode(b64)
    if len(image_bytes) > 16 * 1024 * 1024:
        raise RuntimeError("imagem excede 16 MB")
    if image_bytes[:8] == b"\x89PNG\r\n\x1a\n":
        return image_bytes, "image/png"
    return image_bytes, "image/jpeg"


def _multipart_form(fields, files):
    """Monta um corpo multipart/form-data com fields (dict) e files (dict name->content).
    Devolve (bytes, content_type) — o content_type traz o boundary certo."""
    boundary = uuid.uuid4().hex
    parts = []
    for k, v in fields.items():
        if v is None:
            continue
        parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode("utf-8"))
    for k, (data, mime) in files.items():
        header = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"; filename=\"image.jpg\"\r\n"
                  f"Content-Type: {mime}\r\n\r\n").encode("utf-8")
        parts.append(header + data + b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def fetch_cloudflare_flux2_reference(prompt, ref_images, width, height, seed=None):
    """FLUX.2 klein 4B via Cloudflare Workers AI — até 4 referências de imagem (<512×512).

    Grátis: 10.000 neurónios/dia por conta (~125 neurónios/imagem em 1024px com 4 refs
    ⇒ ~80 imagens/dia). Sem cartão, sem GPU. Recebe uma lista de (bytes, mime) por referência.

    Devolve (bytes, mime, width, height). Levanta exceção em qualquer falha — o chamador
    faz o fallback honestamente.
    """
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
    token = os.environ.get("CLOUDFLARE_API_TOKEN", "")
    if not account or not token:
        raise RuntimeError("CLOUDFLARE_ACCOUNT_ID/CLOUDFLARE_API_TOKEN não configurados")
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/@cf/black-forest-labs/flux-2-klein-4b"

    ref_files = {}
    fields = {"prompt": prompt[:480], "width": str(int(width)), "height": str(int(height))}
    for i, (data, mime) in enumerate(ref_images):
        if i >= 4:
            break
        ref_files[f"input_image_{i}"] = (data, mime or "image/jpeg")
    if seed is not None:
        fields["seed"] = str(int(seed) % (2_000_000_000))

    body, content_type = _multipart_form(fields, ref_files)
    req = urllib.request.Request(
        url, data=body, method="POST",
        headers={"Authorization": f"Bearer {token}", "Content-Type": content_type, "User-Agent": WM_UA},
    )
    with urllib.request.urlopen(req, timeout=240) as resp:
        data = json.loads(resp.read().decode("utf-8", errors="ignore"))
    state = data.get("state") or "unknown"
    result = data.get("result") or {}
    image = result.get("image") or ""
    if not image:
        raise RuntimeError(f"FLUX.2 klein 4B: sem imagem na resposta (state={state}): {str(data.get('errors'))[:200]}")
    image_bytes = None
    if isinstance(image, str) and image.startswith("http"):
        host = urllib.parse.urlparse(image).netloc
        if host != "cloudflare.com" and not host.endswith(".cloudflare.com"):
            raise RuntimeError(f"FLUX.2 klein 4B: URL inesperada ({host})")
        with urllib.request.urlopen(image, timeout=90) as img_resp:
            img = img_resp.read()
        if len(img) > 20 * 1024 * 1024:
            raise RuntimeError("imagem do FLUX.2 excede 20 MB")
        image_bytes = img
    else:
        image_bytes = base64.b64decode(image, errors="ignore")
    if not image_bytes or len(image_bytes) < 1000:
        raise RuntimeError("FLUX.2 klein 4B: imagem devolvida não é válida")
    return image_bytes, ("image/png" if image_bytes[:8] == b"\x89PNG\r\n\x1a\n" else "image/jpeg"), int(width), int(height)


def fetch_pollinations(final_prompt, width, height, seed):
    query = urllib.parse.quote(final_prompt, safe="")
    url = f"{POLLINATIONS_URL}{query}?width={width}&height={height}&nologo=true&seed={seed}"
    headers = {"User-Agent": WM_UA}
    api_key = os.environ.get("POLLINATIONS_API_KEY")
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=120) as resp:
        content_type = (resp.headers.get("Content-Type") or "").lower()
        if not content_type.startswith("image/"):
            raise RuntimeError(f"resposta inesperada ({content_type or 'sem tipo'})")
        chunks, total = [], 0
        while True:
            chunk = resp.read(1 << 16)
            if not chunk:
                break
            total += len(chunk)
            if total > 16 * 1024 * 1024:
                raise RuntimeError("imagem excede 16 MB")
            chunks.append(chunk)
    return b"".join(chunks)


# ===== Pesquisa e download de imagens (Wikimedia Commons, licenças CC/DP) =====
WM_COMMONS_API = "https://commons.wikimedia.org/w/api.php"
WM_UPLOAD_PREFIX = "https://upload.wikimedia.org/"
WM_UA = "CentralDark/2.0 (faceless studio; contact: admin@centraldark.local)"


def wm_strip_html(text):
    clean = re.sub(r"<[^>]+>", " ", text or "")
    clean = re.sub(r"\s+", " ", clean).strip()
    # alguns registos trazem o mesmo autor repetido (ex.: "Unknown author Unknown author")
    words = clean.split(" ")
    for size in range(1, len(words) // 2 + 1):
        chunks = [" ".join(words[i:i + size]) for i in range(0, len(words), size)]
        if len(set(chunks)) == 1:
            clean = chunks[0]
            break
    return clean or "Desconhecido"


def search_commons_images(query, limit=12):
    params = {
        "action": "query",
        "generator": "search",
        "gsrsearch": query,
        "gsrnamespace": "6",          # ficheiros
        "gsrlimit": str(max(1, min(limit, 20))),
        "prop": "imageinfo",
        "iiprop": "url|size|extmetadata|mime",
        "iiurlwidth": "480",
        "format": "json",
    }
    url = WM_COMMONS_API + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": WM_UA})
    with urllib.request.urlopen(req, timeout=20) as resp:
        payload = json.load(resp)
    if isinstance(payload, dict) and payload.get("error"):
        err = payload.get("error") or {}
        code = err.get("code", "erro")
        info = str(err.get("info") or "")[:160]
        raise RuntimeError(f"upstream Wikimedia ({code}): {info}")
    results = []
    for page in (payload.get("query", {}).get("pages", {}) or {}).values():
        info_list = page.get("imageinfo") or []
        if not info_list:
            continue
        info = info_list[0]
        mime = info.get("mime", "")
        if mime not in ("image/jpeg", "image/png"):
            continue
        if int(info.get("width") or 0) < 640:
            continue
        meta = info.get("extmetadata", {}) or {}
        license_name = wm_strip_html((meta.get("LicenseShortName") or {}).get("value", ""))
        artist = wm_strip_html((meta.get("Artist") or {}).get("value", "")) or "Autor desconhecido"
        title = wm_strip_html(page.get("title", "")).replace("File:", "", 1)
        results.append({
            "title": title[:140],
            "url": info.get("url"),
            "thumb": info.get("thumburl") or info.get("url"),
            "width": info.get("width"),
            "height": info.get("height"),
            "author": artist[:120],
            "license": license_name[:60] or "Ver página",
            "license_url": (meta.get("LicenseUrl") or {}).get("value", ""),
            "descriptionurl": info.get("descriptionurl", ""),
        })
    return results


# ===== Roteiros automáticos (modelos locais, determinísticos) =====
# O fluxo automático monta um roteiro a partir de modelos PT-BR com o tema do
# utilizador — sem inventar factos nem garantias. O resultado é totalmente
# editável antes de gerar o MP4.
AUTO_STRUCTURES = ("pergunta", "gancho", "historia", "lista", "erro")


def fetch_pollinations_text(prompt):
    """Texto via Pollinations. Sem chave = plano anónimo (1 resposta / ~45 s por rede);
    com POLLINATIONS_API_KEY definida = sem essa limitação."""
    headers = {"Content-Type": "application/json", "User-Agent": WM_UA}
    api_key = os.environ.get("POLLINATIONS_API_KEY")
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    payload = json.dumps({
        "messages": [{"role": "user", "content": prompt}],
        "model": "openai",
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://text.pollinations.ai/", data=payload, method="POST",
        headers=headers,
    )
    with urllib.request.urlopen(req, timeout=75) as resp:
        return resp.read().decode("utf-8", errors="ignore")


LANG_DIRECTIVES = {
    "pt": "in Brazilian Portuguese",
    "en": "in American English",
    "es": "in Spanish from Spain",
}


def build_auto_script_ai(topic, lang):
    """Roteiro por IA (texto) — devolve {title, script, provider}. Falha => exceção."""
    lang_name = LANG_DIRECTIVES.get(lang, LANG_DIRECTIVES["pt"])
    prompt = (
        "You write scripts for faceless short-form videos. "
        "Return ONLY valid JSON — no markdown, no commentary — with exactly two keys: "
        "\"title\" (string, at most 80 characters) and \"scenes\" (a JSON array of exactly 5 strings). "
        f"All strings must be written {lang_name}. "
        "Each scene is one short narration block, at most 160 characters, written for "
        "text-to-speech: no quotation marks, hashtags, stage directions or numbering; "
        "you MAY include at most one relevant emoji per scene to add flavour to the captions "
        "(the voice never reads them aloud). "
        "Tone: bold, direct and practical — money & work content for a social channel. "
        f"Topic: \"{topic}\""
    )
    raw = fetch_pollinations_text(prompt)
    match = re.search(r"\{.*\}", raw or "", re.S)
    data = json.loads(match.group(0) if match else raw)
    title = re.sub(r"\s+", " ", str(data.get("title", ""))).strip()[:80]
    scenes = [re.sub(r"\s+", " ", str(s)).strip()[:170] for s in (data.get("scenes") or [])]
    scenes = [s for s in scenes if len(s) >= 4]
    if len(scenes) < 4:
        raise RuntimeError("IA devolveu um roteiro inválido")
    if not title:
        title = topic.strip().title()[:80]
    return {"title": title, "script": "\n\n".join(scenes[:6]), "provider": "pollinations-text"}



def build_auto_script(topic, structure):
    t = topic.strip().rstrip(".")
    t_cap = t[0].upper() + t[1:] if t else t

    banks = {
        "pergunta": {
            "title": f"Por que quase todo mundo desiste de {t}"[:90],
            "scenes": [
                f"Por que quase todo mundo desiste de {t} no primeiro mês?",
                "Porque ninguém avisa como é o meio do caminho.",
                f"No caminho de {t}, o começo anima, o meio cansa e o fim recompensa.",
                "Quem sabe disso não desiste a meio.",
                "Persistir é a habilidade mais subestimada.",
                f"Defina hoje o seu próximo passo em {t}.",
                "Siga o Central Dark para mais conteúdos em português sobre dinheiro e trabalho.",
            ],
        },
        "gancho": {
            "title": f"{t_cap}: a virada que muda tudo"[:90],
            "scenes": [
                f"Você já tentou {t} e não viu resultado? O problema não é esforço — é direção.",
                f"A verdade sobre {t} é simples: quem entende o básico primeiro, sai na frente.",
                "Veja como funciona, passo a passo, em menos de um minuto.",
                f"Primeiro: defina um objetivo claro e pequeno para {t}.",
                "Segundo: pratique um pouco todos os dias. Consistência vence intensidade.",
                "Terceiro: revise toda a semana e ajuste o que não funciona.",
                "Nenhuma fórmula é mágica. Teste, aprenda e melhore.",
                f"Se este conteúdo sobre {t} ajudou, siga o Central Dark para mais.",
            ],
        },
        "historia": {
            "title": f"A virada: uma história sobre {t}"[:90],
            "scenes": [
                f"Conheço alguém que estava quebrado e mudou de vida com uma decisão simples sobre {t}.",
                "No começo, parecia impossível. Dívidas, medo, zero experiência.",
                f"A virada veio quando ela colocou {t} em prática — não na teoria, na vida real.",
                "Começou pequeno. Errou. Ajustou. Repetiu.",
                "Hoje, seis meses depois, a realidade é outra.",
                "O segredo não foi sorte — foi constância.",
                f"A sua história com {t} pode ser a próxima. Comece hoje, nem que seja por dez minutos.",
                "Siga o Central Dark para mais conteúdos sobre dinheiro e trabalho.",
            ],
        },
        "lista": {
            "title": f"3 verdades sobre {t} que ninguém te conta"[:90],
            "scenes": [
                f"3 verdades sobre {t} que ninguém te conta no começo.",
                "Pilar 1: clareza. Sem saber onde quer chegar, qualquer caminho serve.",
                "Pilar 2: consistência. Um pouco todos os dias vence muito de vez em quando.",
                f"Pilar 3: paciência. {t_cap} é maratona, não corrida de cem metros.",
                "Anote: clareza, consistência e paciência.",
                "O resto é prática.",
                f"Quer se aprofundar em {t}? Siga o Central Dark.",
            ],
        },
        "erro": {
            "title": f"O maior erro de quem começa a {t}"[:90],
            "scenes": [
                f"O maior erro de quem começa a {t} é este: pular etapas.",
                "Todo mundo quer o resultado final sem viver o processo.",
                f"Com {t}, quem pula o básico paga caro depois.",
                "O básico não é glamouroso: organização, rotina e disciplina.",
                "Mas é o básico que sustenta resultados grandes.",
                "Comece pelo fundamento, mesmo que devagar.",
                "Devagar e sempre chega.",
                "Siga o Central Dark para mais.",
            ],
        },
    }
    chosen = banks.get(structure, banks["gancho"])
    return {
        "title": chosen["title"],
        "script": "\n\n".join(chosen["scenes"]),
        "structure": structure,
    }


@app.route("/quote", methods=["POST"])
def quote():
    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "").strip()
    if not text:
        return jsonify({"error": "Escreva o texto do cartão."}), 400
    if len(text) > 420:
        return jsonify({"error": "O cartão aceita no máximo 420 caracteres."}), 400
    kicker = (data.get("kicker") or "CENTRAL DARK").strip()[:44]
    try:
        palette_idx = int(data.get("palette", "-1"))
    except (TypeError, ValueError):
        palette_idx = -1
    palette = palette_idx % len(PALETTE) if palette_idx >= 0 else uuid.uuid4().int % len(PALETTE)
    fmt = data.get("format") if data.get("format") in ("square", "portrait", "story") else "square"
    dims = {"square": (1080, 1080), "portrait": (1080, 1350), "story": (1080, 1920)}
    width, height = dims[fmt]

    top, bottom, glow_a, glow_b = PALETTE[palette]
    image = diagonal_gradient(width, height, top, bottom).convert("RGB")
    image = add_radial_glow(image, (int(width * 0.92), int(height * 0.04)), int(width * 0.6), glow_a, 85)
    image = add_radial_glow(image, (int(width * 0.06), int(height * 0.96)), int(width * 0.62), glow_b, 75)
    image = add_vignette(image, 120)

    overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw_dot_grid(ImageDraw.Draw(overlay), width, height, 44, 12)
    image = Image.alpha_composite(image.convert("RGBA"), overlay).convert("RGB")
    draw = ImageDraw.Draw(image, "RGBA")

    margin = int(width * 0.09)
    max_width = width - 2 * margin

    brand_font = get_font(24, bold=True)
    draw.ellipse((margin, margin + 2, margin + 13, margin + 15), fill=(34, 211, 238, 255))
    draw_letterspaced(draw, (margin + 25, margin), BRAND_NAME, brand_font, (226, 232, 240, 235), spacing=7)

    # Aspas decorativas
    quote_font = get_font(int(width * 0.34), bold=True)
    draw.text((margin - int(width * 0.02), int(height * 0.10)), "\u201C", font=quote_font, fill=(255, 255, 255, 46))

    render_text = " ".join(EMOJI_RE.sub("", text).split())
    kicker_render = " ".join(EMOJI_RE.sub("", kicker).split()).upper()
    kicker_font = get_font(26, bold=True)
    ky = int(height * 0.30)
    draw_letterspaced(draw, (margin, ky), kicker_render, kicker_font, (34, 211, 238, 255), spacing=4)

    body_size = int(width * 0.066)
    body_font = get_font(body_size, bold=True)
    line_height = int(body_size * 1.24)
    body_lines = wrap_text(draw, render_text, body_font, max_width)
    ty = ky + int(body_size * 0.9)
    for line in body_lines[:10]:
        draw.text((margin + 3, ty + 3), line, font=body_font, fill=(0, 0, 0, 150))
        draw.text((margin, ty), line, font=body_font, fill=(248, 250, 252, 255))
        ty += line_height

    # Barra de acento + handle
    bar_w = int(width * 0.34)
    bar_y = int(height * 0.86)
    for i in range(bar_w):
        tt = i / bar_w
        color = (int(139 + (34 - 139) * tt), int(92 + (211 - 92) * tt), int(246 + (238 - 246) * tt))
        draw.line((margin + i, bar_y, margin + i, bar_y + 7), fill=color)
    handle_font = get_font(23)
    draw.text((margin, bar_y + 22), "@centraldark", font=handle_font, fill=(226, 232, 240, 255))
    tag_font = get_font(19)
    tag = "Dinheiro & Trabalho em português"
    draw.text((margin, bar_y + 56), tag, font=tag_font, fill=(148, 163, 184, 220))

    name = f"quote_{uuid.uuid4().hex[:12]}.png"
    image.save(OUTPUT_DIR / name, "PNG")
    return jsonify({"image_url": f"{VIDEO_URL_PREFIX}/{name}", "palette": palette})


@app.route("/auto-script", methods=["POST"])
def auto_script():
    data = request.get_json(silent=True) or {}
    topic = re.sub(r"\s+", " ", (data.get("topic") or "")).strip()[:70]
    structure = (data.get("structure") or "surpreenda").strip().lower()
    mode = (data.get("mode") or "templates").strip().lower()
    lang = (data.get("lang") or "pt").strip().lower()
    if len(topic) < 3:
        return jsonify({"error": "Escreva um tema com pelo menos 3 letras."}), 400
    if mode == "ai":
        try:
            return jsonify(build_auto_script_ai(topic, lang))
        except Exception as exc:
            app.logger.warning("auto-script ai failed: %s", exc)
            if lang == "pt":
                out = build_auto_script(topic, structure if structure in AUTO_STRUCTURES else AUTO_STRUCTURES[0])
                out["provider"] = "templates"
                out["fallback"] = True
                return jsonify(out)
            return jsonify({"error": "A IA de roteiro está indisponível agora (plano gratuito) — tenta de novo em instantes."}), 502
    if structure not in AUTO_STRUCTURES:
        # 'surpreenda' ou valor desconhecido: sorteia um dos modelos
        structure = AUTO_STRUCTURES[uuid.uuid4().int % len(AUTO_STRUCTURES)]
    out = build_auto_script(topic, structure)
    out["provider"] = "templates"
    return jsonify(out)


@app.route("/images/search")
def images_search():
    query = (request.args.get("q") or "").strip()[:80]
    if len(query) < 2:
        return jsonify({"error": "Escreva pelo menos 2 letras para pesquisar."}), 400
    try:
        results = search_commons_images(query, limit=12)
    except Exception as exc:
        app.logger.warning("image search failed: %s", exc)
        return jsonify({"error": f"Pesquisa indisponível agora. Tente novamente em instantes. ({str(exc)[:140]})"}), 502
    return jsonify({"query": query, "results": results})


@app.route("/images/download", methods=["POST"])
def images_download():
    data = request.get_json(silent=True) or {}
    url = (data.get("url") or "").strip()
    if not url.startswith(WM_UPLOAD_PREFIX):
        return jsonify({"error": "Só aceitamos imagens do Wikimedia Commons (upload.wikimedia.org)."}), 400
    suffix = Path(urllib.parse.urlparse(url).path).suffix.lower()
    if suffix not in {".jpg", ".jpeg", ".png"}:
        suffix = ".jpg"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": WM_UA})
        with urllib.request.urlopen(req, timeout=40) as resp:
            content_type = (resp.headers.get("Content-Type") or "").lower()
            if not content_type.startswith("image/"):
                return jsonify({"error": "O ficheiro remoto não é uma imagem."}), 400
            chunks, total = [], 0
            while True:
                chunk = resp.read(1 << 16)
                if not chunk:
                    break
                total += len(chunk)
                if total > 32 * 1024 * 1024:
                    return jsonify({"error": "A imagem excede 32 MB."}), 400
                chunks.append(chunk)
        name = f"{uuid.uuid4().hex[:12]}{suffix}"
        (UPLOAD_DIR / name).write_bytes(b"".join(chunks))
    except Exception as exc:
        app.logger.warning("image download failed: %s", exc)
        return jsonify({"error": "Não foi possível descarregar a imagem. Tente outra."}), 502
    attribution = {
        "author": (data.get("author") or "")[:120],
        "license": (data.get("license") or "")[:60],
        "title": (data.get("title") or "")[:140],
        "descriptionurl": (data.get("descriptionurl") or "")[:300],
    }
    return jsonify({"file": name, "kind": "image", "size": total, "attribution": attribution})


# ===== B-roll de vídeo (Pexels / Wikimedia Commons) =====
# Vídeos de stock CC/gratuitos para usar como FUNDO em movimento real — o
# salto de "slideshow" para "minidocumentário". Crédito do autor obrigatório,
# igual à Wikimedia. Chave grátis em pexels.com/api (registo instantâneo).
PEXELS_API_KEY = os.environ.get("PEXELS_API_KEY", "")
PEXELS_API = "https://api.pexels.com/v1"
PEXELS_UA = "CentralDark/2.0 (faceless studio)"
BROLL_ALLOWED_HOSTS = ("pexels.com", "wikimedia.org")
BROLL_ALLOWED_EXT = {".mp4": ".mp4", ".webm": ".webm", ".mkv": ".mkv", ".mov": ".mov", ".ogv": ".ogv", ".m4v": ".m4v"}


def pexels_search_videos(query, aspect, limit=8):
    if not PEXELS_API_KEY:
        raise RuntimeError("PEXELS_API_KEY não configurada")
    orientation = {"vertical": "portrait", "horizontal": "landscape", "square": "square"}.get(aspect, "portrait")
    target_w = {"vertical": 1080, "horizontal": 1920, "square": 1080}.get(aspect, 1080)
    params = urllib.parse.urlencode({
        "query": query[:80],
        "per_page": str(max(1, min(limit, 12))),
        "orientation": orientation,
    })
    req = urllib.request.Request(
        f"{PEXELS_API}/videos/search?{params}",
        headers={"Authorization": PEXELS_API_KEY, "User-Agent": PEXELS_UA},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    results = []
    for vid in (payload.get("videos") or []):
        files = [f for f in (vid.get("video_files") or []) if (f.get("file_type") or "").endswith("mp4")]
        if not files:
            continue
        best = min(files, key=lambda f: (abs((f.get("width") or 0) - target_w), f.get("width") or 10 ** 9))
        width = int(best.get("width") or 0)
        if not width or width > 4096:
            continue
        results.append({
            "id": vid.get("id"),
            "url": best.get("link"),
            "width": width,
            "height": int(best.get("height") or 0),
            "thumbnail": vid.get("image"),
            "duration": vid.get("duration"),
            "author": (vid.get("user") or {}).get("name") or "Pexels",
            "author_url": (vid.get("user") or {}).get("url") or "https://www.pexels.com",
            "page_url": vid.get("url"),
        })
    return results


@app.route("/broll/search")
def broll_search():
    query = (request.args.get("q") or "").strip()[:80]
    aspect = request.args.get("aspect") if request.args.get("aspect") in ASPECTS else "vertical"
    if len(query) < 2:
        return jsonify({"error": "Escreva pelo menos 2 letras para pesquisar."}), 400
    if not PEXELS_API_KEY:
        return jsonify({"error": "B-roll (Pexels) ainda não está ligado — falta configurar PEXELS_API_KEY no serviço (chave grátis em pexels.com/api)."}), 503
    try:
        results = pexels_search_videos(query, aspect, limit=8)
    except Exception as exc:
        app.logger.warning("pexels search failed: %s", exc)
        return jsonify({"error": "Pesquisa indisponível agora. Tente novamente."}), 502
    return jsonify({"query": query, "results": results})


@app.route("/broll/download", methods=["POST"])
def broll_download():
    data = request.get_json(silent=True) or {}
    url = (data.get("url") or "").strip()
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https":
        return jsonify({"error": "Só aceitamos URLs https."}), 400
    host = parsed.hostname or ""
    if not any(host == h or host.endswith("." + h) for h in BROLL_ALLOWED_HOSTS):
        return jsonify({"error": "Só aceitamos vídeos de pexels.com ou wikimedia.org."}), 400
    suffix = Path(parsed.path).suffix.lower()
    if suffix not in BROLL_ALLOWED_EXT:
        suffix = ".mp4"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": PEXELS_UA})
        with urllib.request.urlopen(req, timeout=180) as resp:
            content_type = (resp.headers.get("Content-Type") or "").lower()
            if not any(t in content_type for t in ("video", "mp4", "octet-stream", "webm", "matroska")):
                return jsonify({"error": "O ficheiro remoto não é um vídeo."}), 400
            chunks, total = [], 0
            while True:
                chunk = resp.read(1 << 16)
                if not chunk:
                    break
                total += len(chunk)
                if total > 150 * 1024 * 1024:
                    return jsonify({"error": "O vídeo excede 150 MB."}), 400
                chunks.append(chunk)
        name = f"{uuid.uuid4().hex[:12]}{suffix}"
        (UPLOAD_DIR / name).write_bytes(b"".join(chunks))
    except Exception as exc:
        app.logger.warning("broll download failed: %s", exc)
        return jsonify({"error": "Não foi possível descarregar o vídeo. Tente outro."}), 502
    attribution = {
        "author": (data.get("author") or "")[:120],
        "author_url": (data.get("author_url") or "")[:300],
        "page_url": (data.get("page_url") or url[:300])[:300],
        "provider": "pexels.com" if "pexels.com" in host else "wikimedia.org",
    }
    return jsonify({"file": name, "kind": "video", "size": total, "attribution": attribution})



@app.route("/images/generate", methods=["POST"])
def images_generate():
    data = request.get_json(silent=True) or {}
    prompt = re.sub(r"\s+", " ", (data.get("prompt") or "")).strip()[:480]
    style = data.get("style") if data.get("style") in AI_IMAGE_STYLES else "cinematic"
    aspect = data.get("aspect") if data.get("aspect") in AI_IMAGE_SIZES else "vertical"
    if len(prompt) < 4:
        return jsonify({"error": "Descreva a imagem com pelo menos 4 letras."}), 400
    try:
        seed = int(data.get("seed")) if data.get("seed") is not None else uuid.uuid4().int % 2_000_000_000
    except (TypeError, ValueError):
        seed = uuid.uuid4().int % 2_000_000_000
    width, height = AI_IMAGE_SIZES[aspect]
    final_prompt = f"{prompt}, {AI_IMAGE_STYLES[style]}"

    image_bytes = None
    image_mime = "image/jpeg"
    provider = "pollinations.ai"
    last_error = None
    if os.environ.get("GPU_WORKER_URL"):
        try:
            image_bytes, image_mime = fetch_gpu_worker(final_prompt, width, height, seed)
            provider = "northflank-gpu"
        except Exception as exc:
            app.logger.warning("gpu worker failed, falling back: %s", exc)
    if image_bytes is None and os.environ.get("CLOUDFLARE_ACCOUNT_ID") and os.environ.get("CLOUDFLARE_API_TOKEN"):
        try:
            image_bytes, image_mime = fetch_cloudflare_image(final_prompt, seed, steps=4)
            provider = "cloudflare-workers-ai"
        except Exception as exc:
            app.logger.warning("cloudflare workers ai failed, falling back to pollinations: %s", exc)
    if image_bytes is None:
        for attempt in range(2):
            try:
                image_bytes = fetch_pollinations(final_prompt, width, height, seed)
                image_mime = "image/jpeg"
                break
            except Exception as exc:  # inclui limite do plano gratuito (~1 imagem/45s — aplica-se mesmo com POLLINATIONS_API_KEY sem upgrade no tier de imagens)
                last_error = exc
                app.logger.warning("image generate attempt %d failed: %s", attempt + 1, exc)
                if attempt == 0:
                    time.sleep(48)
    if image_bytes is None:
        return jsonify({"error": f"Não foi possível gerar agora — limite do plano gratuito atingido (Pollinations: ~1 imagem/45 s; Cloudflare Workers AI: 10.000 neurónios/dia). Tente novamente em instantes. ({last_error})"}), 502

    ext = "png" if image_bytes[:8] == b"\x89PNG\r\n\x1a\n" else "jpg"
    name = f"{uuid.uuid4().hex[:12]}.{ext}"
    (UPLOAD_DIR / name).write_bytes(image_bytes)
    preview = f"data:{image_mime};base64," + base64.b64encode(image_bytes).decode("ascii")
    try:
        import io
        with Image.open(io.BytesIO(image_bytes)) as im:
            real_width, real_height = im.size
    except Exception:
        real_width, real_height = (1024, 1024) if provider == "cloudflare-workers-ai" else (width, height)
    return jsonify({
        "file": name,
        "kind": "image",
        "provider": provider,
        "seed": (seed if provider != "cloudflare-workers-ai" else None),
        "prompt": final_prompt,
        "width": real_width,
        "height": real_height,
        "size": len(image_bytes),
        "preview": preview,
    })


@app.route("/images/reference", methods=["POST"])
def images_reference():
    """Imagem com foto(s) de referência + pedido (FLUX.2 klein 4B — grátis).

    multipart/form-data: prompt (texto, ≥4), reference_0..3 (PNG/JPEG/WEBP, ≤16 MB
    cada — resized para <512×512, exigido pelo modelo), aspect (opcional: vertical/square/horizontal),
    seed (opcional). Retorna com provider=cloudflare-flux2-klein-4b. Falhas viram erro
    502 com a razão — nunca simulação.
    """
    prompt = re.sub(r"\s+", " ", (request.form.get("prompt") or "")).strip()[:480]
    if len(prompt) < 4:
        return jsonify({"error": "Descreva a imagem com pelo menos 4 letras."}), 400

    aspect = request.form.get("aspect") if request.form.get("aspect") in AI_IMAGE_SIZES else "vertical"
    width, height = AI_IMAGE_SIZES[aspect]
    try:
        seed_raw = request.form.get("seed")
        seed = int(seed_raw) if seed_raw not in (None, "") else None
    except (TypeError, ValueError):
        seed = None

    refs = []
    for i in range(4):
        f = request.files.get(f"reference_{i}")
        if f and f.filename:
            mime = f.mimetype or ""
            if not mime.startswith("image/"):
                return jsonify({"error": "Cada referência tem de ser uma imagem (PNG/JPEG/WEBP)."}), 400
            try:
                ref_bytes = f.read()
            except Exception:
                return jsonify({"error": f"Não foi possível ler a referência {i + 1}."}), 400
            if len(ref_bytes) < 100 or len(ref_bytes) > 16 * 1024 * 1024:
                return jsonify({"error": f"A referência {i + 1} tem de pesar entre 0,1 KB e 16 MB."}), 400
            # klein 4B exige input <512×512 — reescala preservando as mais
            try:
                import io as _io
                with Image.open(_io.BytesIO(ref_bytes)) as _im:
                    if _im.mode != "RGB":
                        _im = _im.convert("RGB")
                    if _im.width > 511 or _im.height > 511:
                        _im.thumbnail((511, 511), Image.LANCZOS)
                    _buf = _io.BytesIO()
                    _im.save(_buf, format="JPEG", quality=92)
                    refs.append((_buf.getvalue(), "image/jpeg"))
            except Exception as exc:
                return jsonify({"error": f"A referência {i + 1} não é uma imagem válida ({str(exc)[:80]})."}), 400
    if not refs:
        return jsonify({"error": "Envia pelo menos 1 foto de referência."}), 400
    if not (os.environ.get("CLOUDFLARE_ACCOUNT_ID") and os.environ.get("CLOUDFLARE_API_TOKEN")):
        return jsonify({"error": "O caminho FLUX.2 klein 4B precisa das chaves CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN no serviço."}), 502

    try:
        image_bytes, image_mime, real_width, real_height = fetch_cloudflare_flux2_reference(
            prompt, refs, width, height, seed=seed)
        provider = "cloudflare-flux2-klein-4b"
    except Exception as exc:
        app.logger.warning("flux2 reference failed: %s", exc)
        return jsonify({"error": f"FLUX.2 klein 4B (foto de referência) indisponível: {str(exc)[:300]}"}), 502

    ext = "png" if image_bytes[:8] == b"\x89PNG\r\n\x1a\n" else "jpg"
    name = f"{uuid.uuid4().hex[:12]}.{ext}"
    (UPLOAD_DIR / name).write_bytes(image_bytes)
    preview = f"data:{image_mime};base64," + base64.b64encode(image_bytes).decode("ascii")
    try:
        import io
        with Image.open(io.BytesIO(image_bytes)) as im:
            real_width, real_height = im.size
    except Exception:
        pass
    return jsonify({
        "file": name,
        "kind": "image",
        "provider": provider,
        "seed": seed,
        "prompt": prompt,
        "width": real_width,
        "height": real_height,
        "size": len(image_bytes),
        "preview": preview,
        "reference_count": len(refs),
        "reference_used": True,
    })


@app.route("/status/<job_id>")
def status(job_id):
    with jobs_lock:
        job = jobs.get(job_id)
        if not job:
            return jsonify({"error": "Geração não encontrada."}), 404
        return jsonify(job)


@app.route("/videos/<filename>")
def video(filename):
    if ".." in filename or "/" in filename or "\\" in filename:
        return jsonify({"error": "Nome de ficheiro inválido."}), 400
    if filename.endswith(".srt"):
        return send_from_directory(OUTPUT_DIR, filename, mimetype="text/plain; charset=utf-8")
    if filename.endswith(".png"):
        return send_from_directory(OUTPUT_DIR, filename, mimetype="image/png")
    if filename.endswith(".mp3"):
        return send_from_directory(OUTPUT_DIR, filename, mimetype="audio/mpeg")
    return send_from_directory(OUTPUT_DIR, filename, mimetype="video/mp4")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "5000")), debug=False)
