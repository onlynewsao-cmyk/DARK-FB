import asyncio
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
from PIL import Image, ImageDraw, ImageFont

BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "output"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
VIDEO_URL_PREFIX = os.environ.get("VIDEO_URL_PREFIX", "/videos").rstrip("/") or "/videos"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

app = Flask(__name__)
jobs = {}
jobs_lock = threading.Lock()

VOICES = {
    "antonio": "pt-BR-AntonioNeural",
    "francisca": "pt-BR-FranciscaNeural",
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

PALETTE = [
    ((15, 23, 42), (30, 64, 175)),
    ((76, 29, 149), (190, 24, 93)),
    ((6, 78, 59), (5, 150, 105)),
    ((127, 29, 29), (234, 88, 12)),
    ((30, 58, 138), (14, 165, 233)),
    ((69, 26, 3), (202, 138, 4)),
]


def update_job(job_id, status, progress, **extra):
    with jobs_lock:
        jobs[job_id].update({"status": status, "progress": progress})
        jobs[job_id].update(extra)


def run_command(command):
    result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if result.returncode != 0:
        raise RuntimeError(result.stderr[-1800:] or "Falha no ffmpeg")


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


def font_path(bold=False):
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    candidates = [
        Path("/usr/share/fonts/truetype/dejavu") / name,
        Path("/usr/share/fonts/dejavu") / name,
        Path("/usr/local/share/fonts") / name,
    ]
    for candidate in candidates:
        if candidate.exists():
            return str(candidate)
    return None


def get_font(size, bold=False):
    path = font_path(bold)
    if path:
        try:
            return ImageFont.truetype(path, size)
        except Exception:
            pass
    return ImageFont.load_default()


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


def make_slide(scene, index, total, title, aspect, path):
    vertical = aspect == "vertical"
    width, height = (1080, 1920) if vertical else (1280, 720)
    top, bottom = PALETTE[index % len(PALETTE)]
    image = Image.new("RGB", (width, height))
    draw = ImageDraw.Draw(image)
    for y in range(height):
        ratio = y / max(1, height - 1)
        color = tuple(int(top[i] * (1 - ratio) + bottom[i] * ratio) for i in range(3))
        draw.line((0, y, width, y), fill=color)

    overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    overlay_draw = ImageDraw.Draw(overlay)
    overlay_draw.ellipse(
        (width * 0.55, -height * 0.15, width * 1.25, height * 0.35),
        fill=(255, 255, 255, 28),
    )
    overlay_draw.ellipse(
        (-width * 0.25, height * 0.65, width * 0.45, height * 1.25),
        fill=(255, 255, 255, 18),
    )
    image = Image.alpha_composite(image.convert("RGBA"), overlay)
    draw = ImageDraw.Draw(image)

    margin = int(width * 0.08)
    max_width = width - 2 * margin
    small_size = 28 if vertical else 23
    title_size = 62 if vertical else 48
    body_size = 44 if vertical else 30
    small_font = get_font(small_size, bold=True)
    title_font = get_font(title_size, bold=True)
    body_font = get_font(body_size)

    y = margin
    draw.text((margin, y), f"CENA {index + 1} DE {total}", font=small_font, fill=(191, 219, 254, 255))
    y += int(small_size * 1.8)

    for line in wrap_text(draw, title, title_font, max_width)[:2]:
        draw.text((margin, y), line, font=title_font, fill=(255, 255, 255, 255))
        y += int(title_size * 1.18)
    y += 28

    line_height = int(body_size * 1.35)
    for line in wrap_text(draw, scene, body_font, max_width):
        draw.text((margin, y), line, font=body_font, fill=(241, 245, 249, 255))
        y += line_height

    footer = "Roteiro em português • narração em vídeo"
    draw.text((margin, height - margin), footer, font=small_font, fill=(191, 219, 254, 210))
    image.convert("RGB").save(path, "PNG")


async def process_job(job_id, title, script, voice_key, aspect):
    scenes = split_scenes(script, 260 if aspect == "vertical" else 180)
    voice_id = VOICES[voice_key]
    job_dir = OUTPUT_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    total = len(scenes)
    segments = []

    for index, scene in enumerate(scenes):
        update_job(job_id, f"Gerando narração da cena {index + 1} de {total}", int(5 + 40 * index / total))
        mp3_path = job_dir / f"cena_{index:03d}.mp3"
        wav_path = job_dir / f"cena_{index:03d}.wav"
        await edge_tts.Communicate(scene, voice_id).save(str(mp3_path))
        run_command([
            FFMPEG, "-y", "-i", str(mp3_path), "-ac", "1", "-ar", "24000", str(wav_path)
        ])
        with wave.open(str(wav_path), "rb") as wav_file:
            duration = max(1.0, wav_file.getnframes() / wav_file.getframerate())

        update_job(job_id, f"Criando a cena {index + 1} de {total}", int(45 + 45 * index / total))
        slide_path = job_dir / f"cena_{index:03d}.png"
        make_slide(scene, index, total, title, aspect, slide_path)

        segment_path = job_dir / f"segmento_{index:03d}.mp4"
        run_command([
            FFMPEG, "-y", "-loop", "1", "-i", str(slide_path), "-i", str(wav_path),
            "-af", "apad", "-c:v", "libx264", "-preset", "veryfast", "-tune", "stillimage",
            "-c:a", "aac", "-b:a", "160k", "-pix_fmt", "yuv420p", "-r", "30",
            "-t", f"{duration:.3f}", str(segment_path)
        ])
        segments.append(segment_path)
        mp3_path.unlink(missing_ok=True)

    update_job(job_id, "Juntando todas as cenas...", 95)
    concat_path = job_dir / "concat.txt"
    concat_path.write_text("".join(f"file '{segment}'\n" for segment in segments), encoding="utf-8")
    final_path = OUTPUT_DIR / f"{job_id}.mp4"
    run_command([
        FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(concat_path),
        "-c", "copy", str(final_path)
    ])
    update_job(job_id, "Pronto", 100, video_url=f"{VIDEO_URL_PREFIX}/{job_id}.mp4")


def worker(job_id, title, script, voice_key, aspect):
    try:
        asyncio.run(process_job(job_id, title, script, voice_key, aspect))
    except Exception as exc:
        update_job(job_id, "Erro ao gerar o vídeo", -1, error=str(exc))


@app.route("/health")
def health():
    return jsonify({"status": "ok", "service": "central-dark-video"})


@app.route("/")
def index():
    return render_template("index.html", default_script=DEFAULT_SCRIPT)


@app.route("/generate", methods=["POST"])
def generate():
    data = request.get_json(silent=True) or {}
    script = (data.get("script") or "").strip()
    title = (data.get("title") or "Como começar do zero").strip()[:90]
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
