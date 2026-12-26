import asyncio
import math
import os
import re
import subprocess
import threading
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
VIDEO_URL_PREFIX = os.environ.get("VIDEO_URL_PREFIX", "/videos").rstrip("/") or "/videos"
BRAND_NAME = os.environ.get("BRAND_NAME", "CENTRAL DARK")
BRAND_FOOTER = os.environ.get("BRAND_FOOTER", "Central Dark · Dinheiro & Trabalho")
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
VOICE_RATE = os.environ.get("VOICE_RATE", "+6%")
AMBIENT_MUSIC = os.environ.get("AMBIENT_MUSIC", "true").lower() != "false"

app = Flask(__name__)
jobs = {}
jobs_lock = threading.Lock()

VOICES = {
    "antonio": "pt-BR-AntonioNeural",
    "francisca": "pt-BR-FranciscaNeural",
    "duarte": "pt-PT-DuarteNeural",
}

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


def run_command(command):
    result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if result.returncode != 0:
        raise RuntimeError((result.stderr or "Falha no ffmpeg")[-1800:])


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


def make_slide(scene, index, total, title, aspect, path):
    vertical = aspect == "vertical"
    width, height = (1080, 1920) if vertical else (1280, 720)
    top, bottom, glow_a, glow_b = PALETTE[index % len(PALETTE)]

    image = diagonal_gradient(width, height, top, bottom).convert("RGB")
    image = add_radial_glow(image, (int(width * 0.92), int(height * 0.06)), int(width * 0.55), glow_a, 80)
    image = add_radial_glow(image, (int(width * 0.06), int(height * 0.94)), int(width * 0.6), glow_b, 70)

    overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw_dot_grid(ImageDraw.Draw(overlay), width, height, 52 if vertical else 40, 12)
    image = Image.alpha_composite(image.convert("RGBA"), overlay).convert("RGB")

    # Número gigante da cena como marca d'água
    watermark_font = get_font(400 if vertical else 260, bold=True)
    wm = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    wd = ImageDraw.Draw(wm)
    wd.text((width - (230 if vertical else 150), (height // 2) - (210 if vertical else 135)),
            f"{index + 1}", font=watermark_font, fill=(255, 255, 255, 16))
    image = Image.alpha_composite(image.convert("RGBA"), wm).convert("RGB")
    image = add_vignette(image, 120)

    draw = ImageDraw.Draw(image, "RGBA")
    margin = int(width * 0.075)
    max_width = width - 2 * margin

    # Barra superior: marca + contador
    brand_font = get_font(23 if vertical else 17, bold=True)
    draw.ellipse((margin, margin + 4, margin + 12, margin + 16), fill=(34, 211, 238, 255))
    draw_letterspaced(draw, (margin + 24, margin), BRAND_NAME, brand_font, (226, 232, 240, 235), spacing=7)
    counter = f"{index + 1:02d} / {total:02d}"
    counter_font = get_font(23 if vertical else 17, bold=True)
    draw.text((width - margin - draw.textlength(counter, font=counter_font), margin),
              counter, font=counter_font, fill=(148, 163, 184, 255))

    # Linha divisória fina
    div_y = margin + (52 if vertical else 36)
    draw.line((margin, div_y, width - margin, div_y), fill=(255, 255, 255, 36), width=2)

    y = int(height * 0.16)

    # Kicker: título do vídeo em ciano
    kicker = (title or "").strip().upper()[:60]
    kicker_h = int(34 if vertical else 26) if kicker else 0

    # Corpo do texto (branco, negrito, com sombra suave)
    body_size = 55 if vertical else 32
    body_font = get_font(body_size, bold=True)
    line_height = int(body_size * 1.28)
    body_lines = wrap_text(draw, scene, body_font, max_width)
    accent_h = int(46 if vertical else 30)
    bar_offset = int(46 if vertical else 30)
    content_h = kicker_h + bar_offset + len(body_lines) * line_height

    # Centrar verticalmente o bloco entre a linha divisória e o rodapé
    bar_y = height - int(height * 0.075)
    top_limit = (margin + (52 if vertical else 36)) + 10
    bottom_limit = bar_y - int(height * 0.035)
    y = max(top_limit, top_limit + (bottom_limit - top_limit - content_h) // 2)

    if kicker:
        kicker_font = get_font(24 if vertical else 17, bold=True)
        draw_letterspaced(draw, (margin, y), kicker, kicker_font, (34, 211, 238, 255), spacing=4)
        y += kicker_h

    # Barra de acento gradiente
    bar_w = int(width * 0.26)
    for i in range(bar_w):
        t = i / bar_w
        color = (int(139 + (34 - 139) * t), int(92 + (211 - 92) * t), int(246 + (238 - 246) * t))
        draw.line((margin + i, y, margin + i, y + (7 if vertical else 5)), fill=color)
    y += bar_offset

    shadow_offset = 3 if vertical else 2
    for line in body_lines:
        draw.text((margin + shadow_offset, y + shadow_offset), line, font=body_font, fill=(0, 0, 0, 160))
        draw.text((margin, y), line, font=body_font, fill=(248, 250, 252, 255))
        y += line_height

    # Rodapé: barra de progresso + marca
    bar_y = height - int(height * 0.075)
    track_w = width - 2 * margin
    draw.rounded_rectangle((margin, bar_y, margin + track_w, bar_y + 6), radius=3, fill=(255, 255, 255, 40))
    fill_w = int(track_w * (index + 1) / total)
    for i in range(max(1, fill_w)):
        t = i / max(1, fill_w)
        color = (int(139 + (34 - 139) * t), int(92 + (211 - 92) * t), int(246 + (238 - 246) * t))
        draw.line((margin + i, bar_y, margin + i, bar_y + 6), fill=color)
    footer_font = get_font(21 if vertical else 15)
    draw.text((margin, bar_y + 20), BRAND_FOOTER, font=footer_font, fill=(148, 163, 184, 220))
    cta = "@centraldark"
    draw.text((width - margin - draw.textlength(cta, font=footer_font), bar_y + 20),
              cta, font=footer_font, fill=(148, 163, 184, 220))

    image.save(path, "PNG")


def zoompan_filter(index, width, height, frames, fps=30):
    """Movimento de câmera: alterna zoom-in, zoom-out e pan horizontal."""
    mode = index % 3
    if mode == 0:  # zoom in suave
        z = "min(1.14,1.0+0.00042*on)"
        x = "iw/2-(iw/zoom/2)"
        y = "ih/2-(ih/zoom/2)"
    elif mode == 1:  # zoom out
        z = "max(1.0,1.14-0.00042*on)"
        x = "iw/2-(iw/zoom/2)"
        y = "ih/2-(ih/zoom/2)"
    else:  # pan lateral com leve zoom
        z = "1.16"
        x = f"(iw-iw/zoom)*min(on/{frames},1)"
        y = "ih/2-(ih/zoom/2)"
    return (
        f"scale={width * 2}:{height * 2}:flags=lanczos,"
        f"zoompan=z='{z}':x='{x}':y='{y}':d=1:s={width}x{height}:fps={fps},"
        f"format=yuv420p"
    )


def build_segment_command(slide_path, wav_path, segment_path, scene_index, width, height, duration):
    fps = 30
    frames = max(1, int(duration * fps))
    vf = zoompan_filter(scene_index, width, height, frames, fps)
    vf += f",fade=t=in:st=0:d=0.35,fade=t=out:st={max(0.0, duration - 0.35):.2f}:d=0.35"

    command = [
        FFMPEG, "-y",
        "-loop", "1", "-framerate", str(fps), "-i", str(slide_path),
        "-i", str(wav_path),
    ]
    audio_filter = "[1:a]aformat=sample_rates=24000:channel_layouts=mono[vox]"
    amix_inputs = 1
    if AMBIENT_MUSIC:
        command += [
            "-f", "lavfi", "-i", f"sine=frequency=73.416:duration={duration:.3f}:sample_rate=24000",
            "-f", "lavfi", "-i", f"sine=frequency=110.0:duration={duration:.3f}:sample_rate=24000",
            "-f", "lavfi", "-i", f"sine=frequency=146.832:duration={duration:.3f}:sample_rate=24000",
        ]
        audio_filter += (
            ";[2:a]volume=0.045,lowpass=f=520[a1]"
            ";[3:a]volume=0.030,lowpass=f=520[a2]"
            ";[4:a]volume=0.018,lowpass=f=520[a3]"
            ";[a1][a2][a3]amix=inputs=3:normalize=0[amb]"
            ";[vox][amb]amix=inputs=2:duration=first:normalize=0[aout]"
        )
        amix_inputs = 2
        audio_out = "[aout]"
    else:
        audio_out = "[vox]"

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


async def process_job(job_id, title, script, voice_key, aspect):
    scenes = split_scenes(script, 260 if aspect == "vertical" else 180)
    voice_id = VOICES[voice_key]
    job_dir = OUTPUT_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    total = len(scenes)
    width, height = (1080, 1920) if aspect == "vertical" else (1280, 720)
    segments = []

    for index, scene in enumerate(scenes):
        update_job(job_id, f"Gerando narração da cena {index + 1} de {total}", int(5 + 40 * index / total))
        mp3_path = job_dir / f"cena_{index:03d}.mp3"
        wav_path = job_dir / f"cena_{index:03d}.wav"
        communicate = edge_tts.Communicate(scene, voice_id, rate=VOICE_RATE)
        await communicate.save(str(mp3_path))
        run_command([FFMPEG, "-y", "-i", str(mp3_path), "-ac", "1", "-ar", "24000", str(wav_path)])
        with wave.open(str(wav_path), "rb") as wav_file:
            duration = max(1.2, wav_file.getnframes() / wav_file.getframerate())

        update_job(job_id, f"Criando a cena {index + 1} de {total}", int(45 + 45 * index / total))
        slide_path = job_dir / f"cena_{index:03d}.png"
        make_slide(scene, index, total, title, aspect, slide_path)

        segment_path = job_dir / f"segmento_{index:03d}.mp4"
        run_command(build_segment_command(slide_path, wav_path, segment_path, index, width, height, duration))
        segments.append(segment_path)
        mp3_path.unlink(missing_ok=True)

    update_job(job_id, "Juntando todas as cenas...", 96)
    concat_path = job_dir / "concat.txt"
    concat_path.write_text("".join(f"file '{segment}'\n" for segment in segments), encoding="utf-8")
    final_path = OUTPUT_DIR / f"{job_id}.mp4"
    run_command([
        FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(concat_path),
        "-c", "copy", str(final_path),
    ])
    update_job(job_id, "Pronto", 100, video_url=f"{VIDEO_URL_PREFIX}/{job_id}.mp4")


def worker(job_id, title, script, voice_key, aspect):
    try:
        asyncio.run(process_job(job_id, title, script, voice_key, aspect))
    except Exception as exc:
        update_job(job_id, "Erro ao gerar o vídeo", -1, error=str(exc))


@app.route("/health")
def health():
    return jsonify({"status": "ok", "service": "central-dark-video", "ambient_music": AMBIENT_MUSIC})


@app.route("/")
def index():
    return render_template("index.html", default_script=DEFAULT_SCRIPT)


@app.route("/generate", methods=["POST"])
def generate():
    data = request.get_json(silent=True) or {}
    script = (data.get("script") or "").strip()
    title = (data.get("title") or "Central Dark").strip()[:90]
    voice_key = data.get("voice") if data.get("voice") in VOICES else "antonio"
    aspect = "horizontal" if data.get("aspect") == "horizontal" else "vertical"
    if not script:
        return jsonify({"error": "Escreva um roteiro antes de gerar."}), 400
    if len(script) > 8000:
        return jsonify({"error": "O roteiro pode ter no máximo 8.000 caracteres."}), 400

    job_id = uuid.uuid4().hex[:12]
    with jobs_lock:
        jobs[job_id] = {"status": "Na fila", "progress": 0}
    threading.Thread(target=worker, args=(job_id, title, script, voice_key, aspect), daemon=True).start()
    return jsonify({"job_id": job_id})


@app.route("/status/<job_id>")
def status(job_id):
    with jobs_lock:
        job = jobs.get(job_id)
        if not job:
            return jsonify({"error": "Geração não encontrada."}), 404
        return jsonify(job)


@app.route("/videos/<filename>")
def video(filename):
    return send_from_directory(OUTPUT_DIR, filename, mimetype="video/mp4")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "5000")), debug=False)
