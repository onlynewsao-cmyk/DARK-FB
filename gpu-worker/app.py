"""Central Dark — GPU worker (Northflank).

Serviço próprio de geração de imagem (e, opcionalmente, clips de vídeo)
para o estúdio do Central Dark. Corre na Northflank com GPU; o estúdio
principal aponta para ele via GPU_WORKER_URL + GPU_WORKER_KEY.

Modelos (pesos descarregados no 1.º pedido; montar PV em /models):
  - Imagem: black-forest-labs/FLUX.1-schnell   (Apache 2.0)
  - Vídeo:  Wan-AI/Wan2.2-TI2V-5B-Diffusers    (Apache 2.0, 720p, ~24 GB VRAM)

NOTA HONESTA: este código ainda NÃO foi executado (não há GPU disponível
no ambiente de desenvolvimento). A 1.ª validação acontece no primeiro
deploy na Northflank — seguir o checklist em NORTHFLANK_GPU.md.
"""

import json
import os
import threading
import time
import uuid

import torch
from flask import Flask, jsonify, request, send_file

HF_HOME = os.environ.get("HF_HOME", "/models")
IMAGE_MODEL_ID = os.environ.get("IMAGE_MODEL_ID", "black-forest-labs/FLUX.1-schnell")
VIDEO_MODEL_ID = os.environ.get("VIDEO_MODEL_ID", "Wan-AI/Wan2.2-TI2V-5B-Diffusers")
WORKER_KEY = os.environ.get("GPU_WORKER_KEY", "")
OFFLOAD = os.environ.get("GPU_OFFLOAD", "0") == "1"
MAX_OUTPUT_BYTES = 32 * 1024 * 1024

app = Flask(__name__)
_state = {"image": None, "video": None, "error": {}}
_lock = threading.Lock()


def gpu_info():
    if not torch.cuda.is_available():
        return {"available": False, "name": None, "vram_gb": 0}
    props = torch.cuda.get_device_properties(0)
    return {
        "available": True,
        "name": props.name,
        "vram_gb": round(props.total_memory / (1024 ** 3), 1),
    }


def require_key():
    if WORKER_KEY:
        if request.headers.get("X-Worker-Key", "") != WORKER_KEY:
            return jsonify({"error": "chave do worker inválida"}), 401
    return None


@app.route("/health", methods=["GET"])
def health():
    info = gpu_info()
    info.update({
        "status": "ok",
        "service": "central-dark-gpu-worker",
        "models_loaded": {"image": _state["image"] is not None, "video": _state["video"] is not None},
        "busy": _lock.locked(),
    })
    return jsonify(info)


def get_image_pipe():
    if _state["image"] is None:
        from diffusers import FluxPipeline
        pipe = FluxPipeline.from_pretrained(IMAGE_MODEL_ID, torch_dtype=torch.bfloat16)
        if OFFLOAD:
            pipe.enable_model_cpu_offload()
        else:
            pipe = pipe.to("cuda")
        _state["image"] = pipe
    return _state["image"]


def get_video_pipe():
    if _state["video"] is None:
        from diffusers import WanPipeline
        pipe = WanPipeline.from_pretrained(VIDEO_MODEL_ID, torch_dtype=torch.bfloat16)
        pipe.enable_model_cpu_offload()  # vídeo precisa sempre de offload em cards ≤24 GB
        _state["video"] = pipe
    return _state["video"]


@app.route("/image", methods=["POST"])
def image():
    denied = require_key()
    if denied:
        return denied
    if not gpu_info()["available"]:
        return jsonify({"error": "GPU não disponível neste serviço — verifica o plano (GPU) no deploy."}), 503
    data = request.get_json(silent=True) or {}
    prompt = (data.get("prompt") or "").strip()[:480]
    if len(prompt) < 4:
        return jsonify({"error": "prompt com pelo menos 4 caracteres."}), 400
    width = max(256, min(1024, int(data.get("width", 576))))
    height = max(256, min(1024, int(data.get("height", 1024))))
    seed = int(data.get("seed", 0)) or uuid.uuid4().int % 2_000_000_000
    if not _lock.acquire(blocking=False):
        return jsonify({"error": "GPU ocupada — tenta novamente em instantes."}), 429
    try:
        t0 = time.time()
        pipe = get_image_pipe()
        result = pipe(
            prompt,
            width=width,
            height=height,
            num_inference_steps=4,   # FLUX schnell: 4 passos
            guidance_scale=0.0,
            generator=torch.Generator("cuda").manual_seed(seed),
        )
        png = result.images[0]
        path = f"/tmp/img-{uuid.uuid4().hex[:12]}.png"
        png.save(path)
        return send_file(path, mimetype="image/png", as_attachment=False)
    except Exception as exc:  # mensagens mais comuns de OOM/download falhado
        msg = str(exc)
        hint = ""
        if "out of memory" in msg.lower() or "oom" in msg.lower():
            hint = " — VRAM insuficiente: tenta IMAGE_MODEL_ID=black-forest-labs/FLUX.1-schnell com GPU_OFFLOAD=1, ou um card com mais VRAM."
        return jsonify({"error": f"falha ao gerar imagem: {msg[-800:]}{hint}"}), 500
    finally:
        _lock.release()


@app.route("/clip", methods=["POST"])
def clip():
    denied = require_key()
    if denied:
        return denied
    if not gpu_info()["available"]:
        return jsonify({"error": "GPU não disponível neste serviço."}), 503
    data = request.get_json(silent=True) or {}
    prompt = (data.get("prompt") or "").strip()[:480]
    if len(prompt) < 4:
        return jsonify({"error": "prompt com pelo menos 4 caracteres."}), 400
    seconds = max(2, min(8, int(data.get("seconds", 5))))
    seed = int(data.get("seed", 0)) or uuid.uuid4().int % 2_000_000_000
    if not _lock.acquire(blocking=False):
        return jsonify({"error": "GPU ocupada — tenta novamente em instantes."}), 429
    try:
        from diffusers.utils import export_to_video
        pipe = get_video_pipe()
        frames = pipe(
            prompt,
            num_frames=int(seconds * 24) + 1,
            guidance_scale=5.0,
            num_inference_steps=30,
            generator=torch.Generator("cuda").manual_seed(seed),
        ).frames[0]
        path = f"/tmp/clip-{uuid.uuid4().hex[:12]}.mp4"
        export_to_video(frames, path, fps=24)
        return send_file(path, mimetype="video/mp4", as_attachment=False)
    except Exception as exc:
        msg = str(exc)
        hint = ""
        if "not found" in msg.lower() or "404" in msg:
            hint = " — confirma que o VIDEO_MODEL_ID está certo e que os pesos cabem em disco (/models)."
        elif "out of memory" in msg.lower() or "oom" in msg.lower():
            hint = " — VRAM insuficiente: Wan 2.2 TI2V-5B precisa de ~24 GB (A100/RTX PRO 6000 recomendados)."
        return jsonify({"error": f"falha ao gerar clip: {msg[-800:]}{hint}"}), 500
    finally:
        _lock.release()


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "8000")))
