"""
ClipMaster AI PRO - Transforma vídeos do YouTube em shorts virais premium
Versão 2.0 - Com legendas estilizadas, múltiplos formatos e análise avançada
"""
import os
import re
import json
import subprocess
import zipfile
from pathlib import Path
from typing import List, Dict, Optional, Tuple
from dataclasses import dataclass, asdict, field
from datetime import datetime
from fastapi import FastAPI, HTTPException, BackgroundTasks, Query
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, FileResponse, JSONResponse
from fastapi import Request
import yt_dlp
import imageio_ffmpeg
from face_tracker import track_face_across_clip, compute_crop_center
from subtitle_animator import generate_word_by_word_filter
from jump_cuts import detect_silence, generate_jump_cuts

# ===== CONFIGURAÇÃO =====
BASE_DIR = Path(__file__).parent
STATIC_DIR = BASE_DIR / "static"
VIDEOS_DIR = STATIC_DIR / "videos"
THUMBNAILS_DIR = STATIC_DIR / "thumbnails"
FONTS_DIR = BASE_DIR / "fonts"
FFMPEG_BIN = imageio_ffmpeg.get_ffmpeg_exe()

# Criar diretórios
for d in [VIDEOS_DIR, THUMBNAILS_DIR, FONTS_DIR]:
    d.mkdir(parents=True, exist_ok=True)

# Fonte padrão para legendas estilizadas
DEFAULT_FONT = str(FONTS_DIR / "Montserrat-Bold.ttf")
FALLBACK_FONT = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"

# Verificar qual fonte usar
FONT_PATH = DEFAULT_FONT if Path(DEFAULT_FONT).exists() else FALLBACK_FONT

app = FastAPI(title="ClipMaster AI PRO", version="2.0")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

# ===== MODELOS DE DADOS =====

@dataclass
class SubtitleSegment:
    """Segmento de legenda com timing"""
    start: float
    end: float
    text: str

@dataclass
class Clip:
    """Clip de vídeo gerado"""
    id: str
    title: str
    start_time: float
    end_time: float
    duration: float
    transcript: str
    score: float
    viral_score: float = 0.0
    audio_peaks: List[float] = field(default_factory=list)
    video_path: Optional[str] = None
    thumbnail_path: Optional[str] = None
    srt_path: Optional[str] = None
    format: str = "9:16"

@dataclass
class VideoConfig:
    """Configuração de geração de vídeo"""
    format: str = "9:16"  # 9:16, 1:1, 4:5, 16:9
    resolution: str = "1080p"  # 720p, 1080p
    subtitles: str = "styled"  # none, basic, styled, premium
    color_grade: str = "cinematic"  # none, cinematic, warm, cool, vibrant
    zoom_effect: bool = False
    watermark: str = ""
    style_preset: str = "tiktok"  # tiktok, reels, cinematic, clean

# ===== PRESETS DE ESTILO =====

STYLE_PRESETS = {
    "tiktok": {
        "subtitles": "premium",
        "color_grade": "vibrant",
        "zoom_effect": True,
        "font_size": 56,
        "font_color": "white",
        "highlight_color": "yellow",
        "stroke_color": "black",
        "stroke_width": 3,
    },
    "reels": {
        "subtitles": "premium",
        "color_grade": "cinematic",
        "zoom_effect": False,
        "font_size": 48,
        "font_color": "white",
        "highlight_color": "#FF6B6B",
        "stroke_color": "black",
        "stroke_width": 2,
    },
    "cinematic": {
        "subtitles": "styled",
        "color_grade": "cinematic",
        "zoom_effect": True,
        "font_size": 42,
        "font_color": "white",
        "highlight_color": "#FFD700",
        "stroke_color": "black",
        "stroke_width": 2,
    },
    "clean": {
        "subtitles": "basic",
        "color_grade": "none",
        "zoom_effect": False,
        "font_size": 36,
        "font_color": "white",
        "highlight_color": "yellow",
        "stroke_color": "black",
        "stroke_width": 1,
    },
}

# ===== PALAVRAS-CHAVE PARA DESTAQUE =====

HIGHLIGHT_WORDS = {
    # Palavras de alto impacto
    'disciplina', 'motivação', 'sucesso', 'vitória', 'vencer', 'conquistar',
    'foco', 'força', 'coragem', 'persistência', 'dedicação', 'determinação',
    'superação', 'resiliência', 'objetivo', 'meta', 'sonho', 'acreditar',
    'confiar', 'inteligência', 'sabedoria', 'poder', 'poderoso', 'incrível',
    'impressionante', 'fantástico', 'extraordinário', 'absurdo', 'louco',
    # Verbos de ação
    'vamos', 'faça', 'aja', 'lute', 'corra', 'vença', 'conquiste', 'acredite',
    'persista', 'insista', 'continue', 'nunca', 'desista', 'pare', 'comece',
    # Conectivos fortes
    'porque', 'porquê', 'então', 'portanto', 'conclusão', 'resultado',
    'importante', 'essencial', 'fundamental', 'crucial', 'chave', 'segredo',
    # Emocionais
    'amor', 'ódio', 'medo', 'raiva', 'alegria', 'tristeza', 'feliz', 'triste',
    'emocionante', 'surpreendente', 'chocante', 'impressionante',
}

# ===== FUNÇÕES AUXILIARES =====

def extract_video_id(url: str) -> str:
    """Extrai o ID do vídeo do YouTube"""
    patterns = [
        r'(?:v=|\/)([0-9A-Za-z_-]{11}).*',
        r'(?:youtu\.be\/)([0-9A-Za-z_-]{11})',
    ]
    for pattern in patterns:
        match = re.search(pattern, url)
        if match:
            return match.group(1)
    raise ValueError("URL do YouTube inválida")

def escape_text_for_ffmpeg(text: str) -> str:
    """Escapa texto para uso seguro no drawtext do ffmpeg"""
    # Escapar caracteres especiais
    text = text.replace('\\', '\\\\\\\\')
    text = text.replace("'", "\\'")
    text = text.replace('"', '\\"')
    text = text.replace(':', '\\:')
    text = text.replace('%', '%%')
    # Remover quebras de linha
    text = text.replace('\n', ' ').replace('\r', '')
    return text

def format_timestamp(seconds: float) -> str:
    """Formata timestamp para SRT (HH:MM:SS,MMM)"""
    hours = int(seconds // 3600)
    minutes = int((seconds % 3600) // 60)
    secs = int(seconds % 60)
    millis = int((seconds % 1) * 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{millis:03d}"

def generate_srt(segments: List[SubtitleSegment], start_time: float, end_time: float) -> str:
    """Gera conteúdo SRT para um intervalo de tempo"""
    srt_lines = []
    counter = 1
    
    for seg in segments:
        if seg.end <= start_time or seg.start >= end_time:
            continue
        
        # Ajustar tempo relativo ao clip
        rel_start = max(0, seg.start - start_time)
        rel_end = min(end_time - start_time, seg.end - start_time)
        
        srt_lines.append(f"{counter}")
        srt_lines.append(f"{format_timestamp(rel_start)} --> {format_timestamp(rel_end)}")
        srt_lines.append(seg.text)
        srt_lines.append("")
        counter += 1
    
    return "\n".join(srt_lines)

# ===== DOWNLOAD E EXTRAÇÃO =====

def download_video_info(url: str) -> Dict:
    """Baixa informações do vídeo"""
    ydl_opts = {
        'quiet': True,
        'no_warnings': True,
        'extract_flat': False,
    }
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        return ydl.extract_info(url, download=False)

def download_subtitles(url: str, video_id: str) -> Optional[Path]:
    """Baixa legendas do YouTube"""
    subtitle_path = VIDEOS_DIR / f"{video_id}.pt-BR.json3"
    
    if subtitle_path.exists():
        return subtitle_path
    
    ydl_opts = {
        'quiet': True,
        'writesubtitles': True,
        'writeautomaticsub': True,
        'subtitleslangs': ['pt-BR', 'pt', 'en'],
        'subtitlesformat': 'json3/best',
        'skip_download': True,
        'outtmpl': str(VIDEOS_DIR / f"{video_id}.%(ext)s"),
    }
    
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])
        
        # Procurar arquivo de legendas
        for lang in ['pt-BR', 'pt', 'en']:
            sub_file = VIDEOS_DIR / f"{video_id}.{lang}.json3"
            if sub_file.exists():
                return sub_file
        
        return None
    except Exception as e:
        print(f"Erro ao baixar legendas: {e}")
        return None

def parse_subtitles(subtitle_path: Path) -> List[SubtitleSegment]:
    """Parser para legendas do YouTube"""
    with open(subtitle_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    segments = []
    
    if 'events' in data:
        for event in data['events']:
            if 'segs' in event:
                text = ''.join([seg.get('utf8', '') for seg in event['segs']]).strip()
                if text and text != '\n':
                    start_ms = event.get('tStartMs', 0)
                    duration_ms = event.get('dDurationMs', 0)
                    segments.append(SubtitleSegment(
                        start=start_ms / 1000.0,
                        end=(start_ms + duration_ms) / 1000.0,
                        text=text
                    ))
    
    return segments

def download_full_video(url: str, video_id: str) -> Path:
    """Baixa o vídeo completo em alta qualidade"""
    video_path = VIDEOS_DIR / f"{video_id}.mp4"
    
    if video_path.exists():
        return video_path
    
    formats = [
        'bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080]',
        'bestvideo[height<=1080]+bestaudio/best[height<=1080]',
        'bestvideo+bestaudio/best',
    ]
    
    last_error = None
    for fmt in formats:
        try:
            ydl_opts = {
                'quiet': False,
                'format': fmt,
                'outtmpl': str(VIDEOS_DIR / f"{video_id}.%(ext)s"),
                'merge_output_format': 'mp4',
                'ffmpeg_location': FFMPEG_BIN,
            }
            
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                ydl.download([url])
            break
        except Exception as e:
            last_error = e
            continue
    
    if not video_path.exists():
        raise RuntimeError(f"Não foi possível baixar o vídeo: {last_error}")
    
    return video_path

# ===== ANÁLISE AVANÇADA =====

def analyze_audio_peaks(video_path: Path, start_time: float, end_time: float) -> List[float]:
    """Detecta picos de volume de áudio (momentos de alta energia)"""
    # Extrair áudio e analisar volume
    cmd = [
        FFMPEG_BIN,
        '-ss', str(start_time),
        '-t', str(end_time - start_time),
        '-i', str(video_path),
        '-af', 'volumedetect',
        '-f', 'null',
        '-'
    ]
    
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
        stderr = result.stderr
        
        # Extrair informações de volume
        mean_volume = 0
        max_volume = 0
        
        for line in stderr.split('\n'):
            if 'mean_volume' in line:
                match = re.search(r'mean_volume:\s*([-\d.]+)', line)
                if match:
                    mean_volume = float(match.group(1))
            if 'max_volume' in line:
                match = re.search(r'max_volume:\s*([-\d.]+)', line)
                if match:
                    max_volume = float(match.group(1))
        
        return [mean_volume, max_volume]
    except:
        return [-20, -10]  # Valores padrão

def calculate_viral_score(transcript: str, audio_peaks: List[float], duration: float) -> float:
    """
    Calcula score de viralidade baseado em múltiplos fatores:
    - Palavras-chave de engajamento
    - Perguntas e exclamações
    - Densidade de conteúdo
    - Picos de áudio (energia)
    - Duração ideal (30-90s é melhor para shorts)
    """
    score = 0.0
    
    # 1. Palavras-chave de impacto (40 pontos)
    words_lower = transcript.lower()
    keyword_count = sum(1 for word in HIGHLIGHT_WORDS if word in words_lower)
    score += min(40, keyword_count * 3)
    
    # 2. Perguntas e exclamações (20 pontos)
    questions = transcript.count('?')
    exclamations = transcript.count('!')
    score += min(20, (questions * 4) + (exclamations * 2))
    
    # 3. Densidade de conteúdo (20 pontos)
    word_count = len(transcript.split())
    density = word_count / duration if duration > 0 else 0
    score += min(20, density * 10)
    
    # 4. Energia de áudio (10 pontos)
    if audio_peaks and len(audio_peaks) >= 2:
        mean_vol, max_vol = audio_peaks[0], audio_peaks[1]
        # Volume mais alto = mais energia
        energy_score = max(0, (max_vol + 30) / 2)  # Normalizar para 0-10
        score += min(10, energy_score)
    
    # 5. Duração ideal (10 pontos)
    # Shorts de 30-90 segundos performam melhor
    if 30 <= duration <= 90:
        score += 10
    elif 20 <= duration <= 120:
        score += 5
    
    return round(score, 1)

def analyze_highlights(segments: List[SubtitleSegment], video_path: Path, 
                      min_duration: float = 30, max_duration: float = 120) -> List[Clip]:
    """
    Analisa as legendas e identifica os melhores momentos para shorts
    com análise avançada de viralidade (otimizada para performance)
    """
    if not segments:
        return []
    
    # Janelas deslizantes em múltiplas escalas
    window_configs = [
        (45, 15),   # Shorts curtos
        (60, 20),   # Shorts médios
        (90, 30),   # Shorts longos
    ]
    
    candidates = []
    total_duration = segments[-1].end if segments else 0
    clip_id = 0
    
    for window_size, step_size in window_configs:
        current_time = 0
        
        while current_time < total_duration - min_duration:
            window_end = min(current_time + window_size, total_duration)
            
            # Coletar texto nesta janela
            window_segments = [s for s in segments if current_time <= s.start < window_end]
            
            if not window_segments or len(window_segments) < 3:
                current_time += step_size
                continue
            
            window_text = ' '.join([s.text for s in window_segments])
            word_count = len(window_text.split())
            duration = window_end - current_time
            
            # Otimizar duração (encontrar ponto natural de corte)
            optimal_duration = min(max(duration * 0.8, min_duration), window_size)
            for s in reversed(window_segments):
                if s.start - current_time >= min_duration and s.start - current_time <= optimal_duration + 10:
                    if s.text.strip().endswith(('.', '!', '?')):
                        optimal_duration = s.start - current_time
                        break
            
            # Calcular score de viralidade SEM análise de áudio (mais rápido)
            viral_score = calculate_viral_score(window_text, [], optimal_duration)
            
            if viral_score > 10:  # Threshold mínimo mais baixo
                clip_id += 1
                candidates.append(Clip(
                    id=f"clip_{clip_id:03d}",
                    title=f"Destaque {clip_id}",
                    start_time=current_time,
                    end_time=current_time + optimal_duration,
                    duration=optimal_duration,
                    transcript=window_text[:400],
                    score=0,
                    viral_score=viral_score,
                    audio_peaks=[],
                ))
            
            current_time += step_size
    
    # Remover sobreposições (manter maior viral_score)
    candidates.sort(key=lambda x: x.viral_score, reverse=True)
    final_clips = []
    used_times = []
    
    for clip in candidates[:30]:
        overlap = False
        for used_start, used_end in used_times:
            overlap_start = max(clip.start_time, used_start)
            overlap_end = min(clip.end_time, used_end)
            overlap_duration = max(0, overlap_end - overlap_start)
            
            if overlap_duration > min(clip.duration, used_end - used_start) * 0.4:
                overlap = True
                break
        
        if not overlap:
            final_clips.append(clip)
            used_times.append((clip.start_time, clip.end_time))
    
    # Ordenar por tempo
    final_clips.sort(key=lambda x: x.start_time)
    
    # Análise de áudio APENAS para os clips finais (mais rápido)
    print(f"   🔊 Analisando áudio de {len(final_clips)} clips finais...")
    for clip in final_clips:
        audio_peaks = analyze_audio_peaks(video_path, clip.start_time, clip.end_time)
        clip.audio_peaks = audio_peaks
        
        # Recalcular score com áudio
        if audio_peaks and len(audio_peaks) >= 2:
            mean_vol, max_vol = audio_peaks[0], audio_peaks[1]
            energy_bonus = max(0, (max_vol + 30) / 3)
            clip.viral_score += min(10, energy_bonus)
            clip.score = clip.viral_score
    
    # Normalizar títulos
    for i, clip in enumerate(final_clips, 1):
        clip.id = f"clip_{i:03d}"
        clip.score = clip.viral_score
        
        # Título baseado no conteúdo
        first_words = clip.transcript.split()[:6]
        title_preview = ' '.join(first_words)
        clip.title = f"Destaque {i} ({clip.viral_score:.0f}pts) - \"{title_preview}...\""
    
    return final_clips

# ===== GERAÇÃO DE VÍDEO PREMIUM =====

def get_video_dimensions(video_path: Path) -> Tuple[int, int]:
    """Obtém dimensões do vídeo original"""
    cmd = [
        FFMPEG_BIN,
        '-i', str(video_path),
        '-hide_banner',
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    
    for line in result.stderr.split('\n'):
        match = re.search(r'(\d{3,4})x(\d{3,4})', line)
        if match:
            return int(match.group(1)), int(match.group(2))
    
    return 1920, 1080

def detect_and_remove_letterbox(video_path: Path, start_time: float, end_time: float) -> str:
    """
    Detecta automaticamente barras pretas (letterbox) e retorna filtro para removê-las.
    Usa cropdetect do FFmpeg.
    """
    # Extrair frame do meio para detecção
    mid_time = (start_time + end_time) / 2
    temp_frame = VIDEOS_DIR / "temp_letterbox_detect.jpg"
    
    cmd = [
        FFMPEG_BIN,
        '-y',
        '-ss', str(mid_time),
        '-i', str(video_path),
        '-vframes', '1',
        str(temp_frame)
    ]
    subprocess.run(cmd, capture_output=True, check=True, timeout=30)
    
    if not temp_frame.exists():
        return ""
    
    # Usar cropdetect para encontrar áreas ativas
    cmd = [
        FFMPEG_BIN,
        '-i', str(temp_frame),
        '-vf', 'cropdetect=24:16:0',
        '-f', 'null',
        '-'
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
    
    # Extrair crop detectado
    crop_filter = ""
    for line in result.stderr.split('\n'):
        if 'crop=' in line:
            # Pegar último crop (mais preciso)
            match = re.search(r'crop=\d+:\d+:\d+:\d+', line)
            if match:
                crop_filter = match.group(0)
    
    # Limpar arquivo temporário
    temp_frame.unlink(missing_ok=True)
    
    return crop_filter

def detect_face_region(video_path: Path, start_time: float, end_time: float) -> Optional[Dict]:
    """
    Detecta região do rosto usando OpenCV para crop inteligente.
    Retorna dicionário com x, y, width, height da região do rosto.
    """
    try:
        import cv2
        import numpy as np
        
        # Carregar classifier de rosto
        cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        face_cascade = cv2.CascadeClassifier(cascade_path)
        
        # Extrair frame do meio
        mid_time = (start_time + end_time) / 2
        temp_frame = VIDEOS_DIR / "temp_face_detect.jpg"
        
        cmd = [
            FFMPEG_BIN,
            '-y',
            '-ss', str(mid_time),
            '-i', str(video_path),
            '-vframes', '1',
            str(temp_frame)
        ]
        subprocess.run(cmd, capture_output=True, check=True, timeout=30)
        
        if not temp_frame.exists():
            return None
        
        # Carregar imagem e detectar rostos
        img = cv2.imread(str(temp_frame))
        if img is None:
            return None
        
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        faces = face_cascade.detectMultiScale(gray, 1.1, 4, minSize=(50, 50))
        
        temp_frame.unlink(missing_ok=True)
        
        if len(faces) == 0:
            return None
        
        # Pegar o maior rosto (mais provável ser o principal)
        faces_sorted = sorted(faces, key=lambda f: f[2]*f[3], reverse=True)
        x, y, w, h = faces_sorted[0]
        
        # Expandir região para incluir cabeça/ombros
        margin_x = int(w * 0.5)
        margin_y_top = int(h * 0.8)
        margin_y_bottom = int(h * 0.3)
        
        return {
            'x': max(0, x - margin_x),
            'y': max(0, y - margin_y_top),
            'width': min(w + 2*margin_x, img.shape[1]),
            'height': min(h + margin_y_top + margin_y_bottom, img.shape[0]),
            'face_x': x + w//2,  # centro do rosto
            'face_y': y + h//2,
            'img_width': img.shape[1],
            'img_height': img.shape[0]
        }
        
    except Exception as e:
        print(f"Face detection falhou: {e}")
        return None

def get_format_dimensions(format_str: str, resolution: str) -> Tuple[int, int]:
    """Retorna dimensões baseado no formato e resolução"""
    res_map = {
        '720p': (720, 1280),
        '1080p': (1080, 1920),
    }
    base_w, base_h = res_map.get(resolution, (1080, 1920))
    
    format_map = {
        '9:16': (base_w, base_h),
        '1:1': (base_w, base_w),
        '4:5': (base_w, int(base_w * 5/4)),
        '16:9': (base_h, base_w),
    }
    
    return format_map.get(format_str, (base_w, base_h))

def build_subtitle_filter(clip: Clip, segments: List[SubtitleSegment], 
                         style: Dict, output_width: int, output_height: int) -> str:
    """Constrói filtro de legendas estilizadas"""
    subtitle_style = style.get('subtitles', 'basic')
    
    if subtitle_style == 'none':
        return ""
    
    # Filtrar segmentos que estão dentro do clip
    clip_segments = [s for s in segments 
                     if s.end > clip.start_time and s.start < clip.end_time]
    
    if not clip_segments:
        return ""
    
    font_size = style.get('font_size', 48)
    font_color = style.get('font_color', 'white')
    highlight_color = style.get('highlight_color', 'yellow')
    stroke_color = style.get('stroke_color', 'black')
    stroke_width = style.get('stroke_width', 2)
    
    # Construir filtros de drawtext para cada segmento
    filters = []
    
    for seg in clip_segments:
        # Ajustar tempo relativo
        rel_start = max(0, seg.start - clip.start_time)
        rel_end = min(clip.duration, seg.end - clip.start_time)
        
        # Escapar texto
        text = escape_text_for_ffmpeg(seg.text)
        
        # Truncar se muito longo
        if len(text) > 60:
            text = text[:57] + "..."
        
        # Construir filtro
        enable_expr = f"between(t,{rel_start},{rel_end})"
        
        if subtitle_style == 'premium':
            # Estilo premium: caixa de fundo + borda grossa + destaque
            filter_str = (
                f"drawbox=y=ih-200:w=iw:h=180:color=black@0.6:t=fill:enable='{enable_expr}',"
                f"drawtext=fontfile='{FONT_PATH}':text='{text}'"
                f":fontsize={font_size}:fontcolor={font_color}"
                f":borderw={stroke_width}:bordercolor={stroke_color}"
                f":x=(w-text_w)/2:y=h-150"
                f":enable='{enable_expr}'"
            )
        elif subtitle_style == 'styled':
            # Estilo moderno: borda + sombra
            filter_str = (
                f"drawtext=fontfile='{FONT_PATH}':text='{text}'"
                f":fontsize={font_size}:fontcolor={font_color}"
                f":borderw={stroke_width}:bordercolor={stroke_color}"
                f":shadowcolor=black@0.5:shadowx=2:shadowy=2"
                f":x=(w-text_w)/2:y=h-120"
                f":enable='{enable_expr}'"
            )
        else:  # basic
            filter_str = (
                f"drawtext=fontfile='{FONT_PATH}':text='{text}'"
                f":fontsize={font_size}:fontcolor={font_color}"
                f":borderw={stroke_width}:bordercolor={stroke_color}"
                f":x=(w-text_w)/2:y=h-100"
                f":enable='{enable_expr}'"
            )
        
        filters.append(filter_str)
    
    return ','.join(filters)

def build_color_grade_filter(grade: str) -> str:
    """Constrói filtro de color grading CORRETO para FFmpeg"""
    if grade == 'none':
        return ""
    
    grades = {
        'cinematic': "eq=contrast=1.1:brightness=-0.03:saturation=1.15",
        'warm': "colorchannelmixer=rr=1.1:rg=0.1:rb=-0.05:gr=0.05:gg=1.0:gb=0:br=-0.05:bg=0.05:bb=0.9",
        'cool': "colorchannelmixer=rr=0.95:rg=0:rb=0.1:gr=0:gg=0.98:gb=0.05:br=0.05:bg=0.02:bb=1.1",
        'vibrant': "eq=saturation=1.35:contrast=1.12:brightness=0.02",
    }
    
    return grades.get(grade, "")

def build_zoom_pan_filter(duration: float, output_width: int, output_height: int) -> str:
    """Constrói filtro de zoom lento (Ken Burns effect)"""
    # Zoom de 1.0x para 1.15x ao longo da duração
    frames = int(duration * 25)  # 25 fps
    zoom_end = 1.15
    
    return (
        f"zoompan=z='1+({zoom_end-1})*(in/{frames})'"
        f":x='iw/2-(iw/zoom/2)'"
        f":y='ih/2-(ih/zoom/2)'"
        f":d={frames}:s={output_width}x{output_height}:fps=25"
    )

def generate_short_clip(
    video_path: Path,
    clip: Clip,
    segments: List[SubtitleSegment],
    video_id: str,
    config: VideoConfig
) -> Path:
    """
    Gera short premium com TODAS as melhorias:
    - Face tracking real
    - Jump cuts automáticos
    - Legendas animadas palavra-por-palavra
    - Color grading
    - Zoom sutil
    """
    output_path = VIDEOS_DIR / f"{video_id}_{clip.id}_{config.format.replace(':', '')}.mp4"
    thumbnail_path = THUMBNAILS_DIR / f"{video_id}_{clip.id}_{config.format.replace(':', '')}.jpg"
    
    # Dimensões de saída
    output_width, output_height = get_format_dimensions(config.format, config.resolution)
    
    # Estilo
    style = STYLE_PRESETS.get(config.style_preset, STYLE_PRESETS['tiktok'])
    
    print(f"      🎬 Processando {clip.id}...")
    
    # ===== PASSO 1: FACE TRACKING =====
    print(f"      👤 Face tracking...")
    tracking = track_face_across_clip(
        FFMPEG_BIN, video_path,
        clip.start_time, clip.end_time,
        VIDEOS_DIR / "temp_tracking"
    )
    
    crop_x, crop_y = 0, 0
    if tracking:
        crop_x, crop_y = compute_crop_center(tracking, output_width, output_height)
        print(f"         Crop: ({crop_x}, {crop_y})")
    else:
        print(f"         ⚠️ Sem tracking, crop central")
    
    # ===== PASSO 2: JUMP CUTS (remover silêncios) =====
    print(f"      ✂️ Detectando silêncios...")
    silences = detect_silence(
        FFMPEG_BIN, video_path,
        clip.start_time, clip.end_time,
        threshold_db=-35, min_duration=0.5
    )
    
    if silences:
        print(f"         {len(silences)} silêncios detectados")
    else:
        print(f"         Nenhum silêncio significativo")
    
    # ===== PASSO 3: CONSTRUIR FILTROS =====
    filters = []
    
    # 1. CROP VERTICAL COM FACE TRACKING
    if config.format in ['9:16', '4:5']:
        if tracking:
            # Crop baseado no rosto detectado
            src_w = tracking['frame_w']
            src_h = tracking['frame_h']
            
            # Escalar altura primeiro
            scale = output_height / src_h
            scaled_w = src_w * scale
            
            # Crop width
            crop_w = output_width
            
            # Centralizar no rosto
            crop_x_final = int(crop_x * scale)
            crop_x_final = max(0, min(crop_x_final, int(scaled_w - crop_w)))
            
            filters.append(f"scale={int(scaled_w)}:{output_height}")
            filters.append(f"crop={crop_w}:{output_height}:{crop_x_final}:0")
        else:
            # Fallback: crop central
            filters.append(f"scale=-1:{output_height}:force_original_aspect_ratio=decrease")
            filters.append(f"crop={output_width}:{output_height}:(iw-{output_width})/2:(ih-{output_height})/2")
    elif config.format == '1:1':
        min_dim = min(output_width, output_height)
        filters.append(f"scale={min_dim}:{min_dim}:force_original_aspect_ratio=increase")
        filters.append(f"crop={output_width}:{output_height}")
    else:  # 16:9
        filters.append(f"scale={output_width}:{output_height}")
    
    # 2. ZOOM SUTIL
    if config.zoom_effect and style.get('zoom_effect', False):
        zoom_factor = 1.08
        scaled_h = int(output_height * zoom_factor)
        filters.append(f"scale=-1:{scaled_h}")
        filters.append(f"crop={output_width}:{output_height}:(iw-{output_width})/2:(ih-{output_height})/2")
    
    # 3. COLOR GRADING
    color_filter = build_color_grade_filter(style.get('color_grade', 'none'))
    if color_filter:
        filters.append(color_filter)
    
    # 4. WATERMARK
    if config.watermark:
        safe_text = escape_text_for_ffmpeg(config.watermark)
        filters.append(
            f"drawtext=fontfile='{FONT_PATH}':text='{safe_text}'"
            f":fontsize=20:fontcolor=white@0.7:x=10:y=10"
        )
    
    # 5. LEGENDAS ANIMADAS PALAVRA-POR-PALAVRA
    subtitle_filter = generate_word_by_word_filter(
        segments, clip.start_time, clip.end_time,
        output_width, output_height,
        FONT_PATH,
        font_size=style.get('font_size', 48),
        font_color=style.get('font_color', 'white'),
        highlight_color=style.get('highlight_color', 'yellow'),
        box_height=220,
        max_words_per_line=4
    )
    
    if subtitle_filter:
        filters.append(subtitle_filter)
    
    vf_filter = ','.join(filters)
    
    print(f"      🎨 {len(filters)} filtros aplicados")
    
    # ===== PASSO 4: FFMPEG COMANDO =====
    # Se tem jump cuts, usar abordagem de 2 passos
    if silences and len(silences) > 0:
        print(f"      ✂️ Aplicando jump cuts...")
        final_duration = generate_jump_cuts(
            FFMPEG_BIN, video_path,
            clip.start_time, clip.end_time,
            output_path.with_suffix('.temp.mp4'),
            silence_threshold=-35,
            min_silence_duration=0.5,
            max_jump_size=2.0
        )
        
        # Aplicar filtros no vídeo com jump cuts
        cmd = [
            FFMPEG_BIN, '-y',
            '-i', str(output_path.with_suffix('.temp.mp4')),
            '-vf', vf_filter,
            '-c:v', 'libx264',
            '-preset', 'fast',
            '-crf', '20',
            '-c:a', 'aac',
            '-b:a', '192k',
            '-pix_fmt', 'yuv420p',
            '-r', '30',
            '-movflags', '+faststart',
            str(output_path)
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        
        # Limpar temp
        output_path.with_suffix('.temp.mp4').unlink(missing_ok=True)
    else:
        # Sem jump cuts, processo direto
        cmd = [
            FFMPEG_BIN, '-y',
            '-ss', str(clip.start_time),
            '-i', str(video_path),
            '-t', str(clip.duration),
            '-vf', vf_filter,
            '-c:v', 'libx264',
            '-preset', 'fast',
            '-crf', '20',
            '-c:a', 'aac',
            '-b:a', '192k',
            '-pix_fmt', 'yuv420p',
            '-r', '30',
            '-movflags', '+faststart',
            str(output_path)
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    
    if result.returncode != 0:
        raise RuntimeError(f"FFmpeg error: {result.stderr[-300:]}")
    
    # VERIFICAR yuv420p
    verify = subprocess.run(
        [FFMPEG_BIN, '-i', str(output_path), '-hide_banner'],
        capture_output=True, text=True
    )
    if 'yuv420p' not in verify.stderr:
        print(f"      ⚠️ Re-encodando para yuv420p...")
        temp = output_path.with_suffix('.tmp.mp4')
        re_cmd = [
            FFMPEG_BIN, '-y', '-i', str(output_path),
            '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
            '-c:a', 'copy', str(temp)
        ]
        subprocess.run(re_cmd, capture_output=True, check=True, timeout=60)
        temp.rename(output_path)
    
    # ===== THUMBNAIL =====
    thumb_time = min(clip.start_time + 3, clip.end_time - 1)
    thumb_filters = []
    if config.format in ['9:16', '4:5']:
        if tracking:
            src_w = tracking['frame_w']
            src_h = tracking['frame_h']
            scale = output_height / src_h
            scaled_w = src_w * scale
            crop_x_final = int(crop_x * scale)
            crop_x_final = max(0, min(crop_x_final, int(scaled_w - output_width)))
            thumb_filters.append(f"scale={int(scaled_w)}:{output_height}")
            thumb_filters.append(f"crop={output_width}:{output_height}:{crop_x_final}:0")
        else:
            thumb_filters.append(f"scale=-1:{output_height}")
            thumb_filters.append(f"crop={output_width}:{output_height}:(iw-{output_width})/2:(ih-{output_height})/2")
    elif config.format == '1:1':
        thumb_filters.append(f"scale={output_width}:{output_height}:force_original_aspect_ratio=increase,crop={output_width}:{output_height}")
    
    thumb_vf = ','.join(thumb_filters) if thumb_filters else f"scale={output_width}:{output_height}"
    
    subprocess.run([
        FFMPEG_BIN, '-y',
        '-ss', str(thumb_time),
        '-i', str(video_path),
        '-vframes', '1',
        '-vf', thumb_vf,
        '-q:v', '2',
        str(thumbnail_path)
    ], capture_output=True, check=True, timeout=60)
    
    # ===== SRT =====
    srt_content = generate_srt(segments, clip.start_time, clip.end_time)
    srt_path = VIDEOS_DIR / f"{video_id}_{clip.id}.srt"
    srt_path.write_text(srt_content, encoding='utf-8')
    
    clip.video_path = f"/static/videos/{output_path.name}"
    clip.thumbnail_path = f"/static/thumbnails/{thumbnail_path.name}"
    clip.srt_path = f"/static/videos/{srt_path.name}"
    clip.format = config.format
    
    return output_path

# ===== PROCESSAMENTO COMPLETO =====

def process_video_task(url: str, video_id: str, config: VideoConfig):
    """Task completa de processamento do vídeo"""
    try:
        print(f"🎬 Iniciando processamento PRO de {video_id}...")
        print(f"⚙️ Config: {config.format} @ {config.resolution}, estilo: {config.style_preset}")
        
        # 1. Baixar legendas
        print("📝 Baixando legendas...")
        subtitle_path = download_subtitles(url, video_id)
        
        if not subtitle_path:
            print("❌ Nenhuma legenda encontrada")
            return
        
        segments = parse_subtitles(subtitle_path)
        print(f"✅ {len(segments)} segmentos de legenda")
        
        # 2. Baixar vídeo
        print("📥 Baixando vídeo completo...")
        video_path = download_full_video(url, video_id)
        print(f"✅ Vídeo baixado: {video_path.stat().st_size / 1024 / 1024:.1f} MB")
        
        # 3. Analisar highlights
        print("🧠 Analisando destaques com IA avançada...")
        clips = analyze_highlights(segments, video_path)
        print(f"✅ {len(clips)} destaques encontrados")
        
        # 4. Gerar shorts
        print(f"✂️ Gerando {len(clips)} shorts premium...")
        for i, clip in enumerate(clips, 1):
            print(f"   [{i}/{len(clips)}] {clip.id} (viral score: {clip.viral_score})...")
            try:
                generate_short_clip(video_path, clip, segments, video_id, config)
                print(f"      ✅ Gerado com sucesso")
            except Exception as e:
                print(f"      ❌ Erro: {e}")
                continue
        
        # 5. Salvar resultados
        results_file = VIDEOS_DIR / f"{video_id}_results.json"
        results = []
        for clip in clips:
            results.append({
                'id': clip.id,
                'title': clip.title,
                'start_time': clip.start_time,
                'end_time': clip.end_time,
                'duration': clip.duration,
                'transcript': clip.transcript,
                'score': clip.score,
                'viral_score': clip.viral_score,
                'audio_peaks': clip.audio_peaks,
                'video_path': clip.video_path,
                'thumbnail_path': clip.thumbnail_path,
                'srt_path': clip.srt_path,
                'format': clip.format,
            })
        
        results_file.write_text(json.dumps(results, indent=2, ensure_ascii=False))
        print(f"\n✅ Processamento concluído! {len(clips)} shorts premium gerados.")
        
    except Exception as e:
        print(f"❌ Erro no processamento: {e}")
        import traceback
        traceback.print_exc()

# ===== API ENDPOINTS =====

@app.get("/", response_class=HTMLResponse)
async def index(request: Request):
    """Página principal"""
    template_path = BASE_DIR / "templates" / "index.html"
    html_content = template_path.read_text()
    return HTMLResponse(content=html_content)

@app.post("/api/process")
async def process_video(
    url: str,
    format: str = Query("9:16"),
    resolution: str = Query("1080p"),
    style: str = Query("tiktok"),
    subtitles: str = Query("premium"),
    background_tasks: BackgroundTasks = None
):
    """Inicia o processamento do vídeo com configurações"""
    try:
        video_id = extract_video_id(url)
    except ValueError:
        raise HTTPException(status_code=400, detail="URL do YouTube inválida")
    
    # Validar parâmetros
    if format not in ["9:16", "1:1", "4:5", "16:9"]:
        format = "9:16"
    if resolution not in ["720p", "1080p"]:
        resolution = "1080p"
    if style not in ["tiktok", "reels", "cinematic", "clean"]:
        style = "tiktok"
    if subtitles not in ["none", "basic", "styled", "premium"]:
        subtitles = "premium"
    
    # Verificar se já foi processado
    results_file = VIDEOS_DIR / f"{video_id}_results.json"
    if results_file.exists():
        results = json.loads(results_file.read_text())
        return {"video_id": video_id, "segments": results, "status": "completed"}
    
    # Criar configuração
    config = VideoConfig(
        format=format,
        resolution=resolution,
        style_preset=style,
        subtitles=subtitles,
    )
    
    # Iniciar processamento em background
    background_tasks.add_task(process_video_task, url, video_id, config)
    
    return {"video_id": video_id, "status": "processing"}

@app.get("/api/status/{video_id}")
async def get_status(video_id: str):
    """Verifica o status do processamento"""
    results_file = VIDEOS_DIR / f"{video_id}_results.json"
    
    if results_file.exists():
        results = json.loads(results_file.read_text())
        return {"status": "completed", "segments": results}
    
    video_path = VIDEOS_DIR / f"{video_id}.mp4"
    if video_path.exists():
        return {"status": "processing", "message": "Gerando shorts premium..."}
    
    return {"status": "not_found"}

@app.get("/api/download/{video_id}/{clip_id}")
async def download_clip(video_id: str, clip_id: str):
    """Download de um short específico"""
    # Procurar arquivo com diferentes formatos
    for fmt in ['916', '11', '45', '169']:
        clip_path = VIDEOS_DIR / f"{video_id}_{clip_id}_{fmt}.mp4"
        if clip_path.exists():
            return FileResponse(
                clip_path,
                media_type="video/mp4",
                filename=f"{video_id}_{clip_id}.mp4"
            )
    
    raise HTTPException(status_code=404, detail="Clip não encontrado")

@app.get("/api/download-srt/{video_id}/{clip_id}")
async def download_srt(video_id: str, clip_id: str):
    """Download do arquivo SRT"""
    srt_path = VIDEOS_DIR / f"{video_id}_{clip_id}.srt"
    
    if not srt_path.exists():
        raise HTTPException(status_code=404, detail="SRT não encontrado")
    
    return FileResponse(
        srt_path,
        media_type="text/plain",
        filename=f"{video_id}_{clip_id}.srt"
    )

@app.get("/api/download-all/{video_id}")
async def download_all(video_id: str):
    """Download de todos os shorts em ZIP"""
    results_file = VIDEOS_DIR / f"{video_id}_results.json"
    
    if not results_file.exists():
        raise HTTPException(status_code=404, detail="Vídeo não processado")
    
    # Criar ZIP
    zip_path = VIDEOS_DIR / f"{video_id}_all_shorts.zip"
    
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
        # Adicionar vídeos
        for video in VIDEOS_DIR.glob(f"{video_id}_clip_*.mp4"):
            zipf.write(video, video.name)
        
        # Adicionar SRTs
        for srt in VIDEOS_DIR.glob(f"{video_id}_clip_*.srt"):
            zipf.write(srt, srt.name)
        
        # Adicionar thumbnails
        for thumb in THUMBNAILS_DIR.glob(f"{video_id}_clip_*.jpg"):
            zipf.write(thumb, f"thumbnails/{thumb.name}")
    
    return FileResponse(
        zip_path,
        media_type="application/zip",
        filename=f"{video_id}_all_shorts.zip"
    )

# ===== EDITOR MANUAL ENDPOINTS =====

def load_results(video_id: str) -> List[Dict]:
    """Carrega resultados do JSON"""
    results_file = VIDEOS_DIR / f"{video_id}_results.json"
    if results_file.exists():
        return json.loads(results_file.read_text())
    return []

def save_results(video_id: str, results: List[Dict]):
    """Salva resultados no JSON"""
    results_file = VIDEOS_DIR / f"{video_id}_results.json"
    results_file.write_text(json.dumps(results, indent=2, ensure_ascii=False))

@app.get("/editor")
async def editor_page():
    """Página do Editor Manual"""
    editor_path = BASE_DIR / "templates" / "editor.html"
    if editor_path.exists():
        return HTMLResponse(content=editor_path.read_text())
    return HTMLResponse(content="<h1>Editor não encontrado</h1>")

@app.get("/api/clips/{video_id}")
async def get_clips(video_id: str):
    """Lista todos os clips do vídeo com detalhes"""
    results = load_results(video_id)
    
    # Adicionar metadata de vídeo
    video_path = VIDEOS_DIR / f"{video_id}.mp4"
    video_info = None
    if video_path.exists():
        info_cmd = [FFMPEG_BIN, '-i', str(video_path), '-hide_banner']
        info_result = subprocess.run(info_cmd, capture_output=True, text=True)
        duration_match = re.search(r'Duration: (\d+):(\d+):(\d+)', info_result.stderr)
        if duration_match:
            h, m, s = duration_match.groups()
            total = int(h) * 3600 + int(m) * 60 + int(s)
            video_info = {'duration': total, 'path': f'/static/videos/{video_id}.mp4'}
    
    return {
        'video_id': video_id,
        'video_info': video_info,
        'clips': results,
        'total_clips': len(results)
    }

@app.put("/api/clip/{video_id}/{clip_id}")
async def update_clip(video_id: str, clip_id: str, updates: Dict):
    """Atualiza propriedades de um clip (start_time, end_time, transcript, title)"""
    results = load_results(video_id)
    
    clip_found = None
    for clip in results:
        if clip['id'] == clip_id:
            clip_found = clip
            break
    
    if not clip_found:
        raise HTTPException(status_code=404, detail="Clip não encontrado")
    
    # Aplicar atualizações
    if 'start_time' in updates:
        clip_found['start_time'] = float(updates['start_time'])
    if 'end_time' in updates:
        clip_found['end_time'] = float(updates['end_time'])
    if 'transcript' in updates:
        clip_found['transcript'] = updates['transcript']
    if 'title' in updates:
        clip_found['title'] = updates['title']
    
    # Recalcular duration
    clip_found['duration'] = clip_found['end_time'] - clip_found['start_time']
    
    save_results(video_id, results)
    
    return {'status': 'ok', 'clip': clip_found}

@app.delete("/api/clip/{video_id}/{clip_id}")
async def delete_clip(video_id: str, clip_id: str):
    """Remove um clip e seus arquivos associados"""
    results = load_results(video_id)
    results = [c for c in results if c['id'] != clip_id]
    save_results(video_id, results)
    
    # Deletar arquivos
    for ext in ['mp4', 'srt', 'json']:
        for fmt in ['916', '11', '45', '169', '']:
            file = VIDEOS_DIR / f"{video_id}_{clip_id}_{fmt}.{ext}" if fmt else VIDEOS_DIR / f"{video_id}_{clip_id}.{ext}"
            if file.exists():
                file.unlink()
    
    for fmt in ['916', '11', '45', '169', '']:
        thumb = THUMBNAILS_DIR / f"{video_id}_{clip_id}_{fmt}.jpg" if fmt else THUMBNAILS_DIR / f"{video_id}_{clip_id}.jpg"
        if thumb.exists():
            thumb.unlink()
    
    return {'status': 'ok', 'remaining': len(results)}

@app.post("/api/clips/reorder")
async def reorder_clips(video_id: str, order: List[str]):
    """Reordena clips pela lista de IDs"""
    results = load_results(video_id)
    ordered = []
    for clip_id in order:
        for clip in results:
            if clip['id'] == clip_id:
                ordered.append(clip)
                break
    
    # Re-indexar IDs
    for i, clip in enumerate(ordered, 1):
        clip['id'] = f"clip_{i:03d}"
    
    save_results(video_id, ordered)
    return {'status': 'ok', 'clips': ordered}

@app.post("/api/clip/render")
async def render_clip(video_id: str, clip_id: str, background_tasks: BackgroundTasks):
    """Re-renderiza um clip específico com as novas configurações"""
    results = load_results(video_id)
    clip_data = None
    for clip in results:
        if clip['id'] == clip_id:
            clip_data = clip
            break
    
    if not clip_data:
        raise HTTPException(status_code=404, detail="Clip não encontrado")
    
    # Carregar video_path e segmentos
    video_path = VIDEOS_DIR / f"{video_id}.mp4"
    if not video_path.exists():
        raise HTTPException(status_code=404, detail="Vídeo original não encontrado")
    
    subtitle_path = VIDEOS_DIR / f"{video_id}.pt-BR.json3"
    if not subtitle_path.exists():
        subtitle_path = VIDEOS_DIR / f"{video_id}.pt.json3"
    
    segments = []
    if subtitle_path.exists():
        segments = parse_subtitles(subtitle_path)
    
    # Criar objeto Clip
    clip_obj = Clip(
        id=clip_data['id'],
        title=clip_data.get('title', ''),
        start_time=clip_data['start_time'],
        end_time=clip_data['end_time'],
        duration=clip_data['duration'],
        transcript=clip_data.get('transcript', ''),
        score=clip_data.get('score', 0),
        viral_score=clip_data.get('viral_score', 0),
    )
    
    # Renderizar em background
    background_tasks.add_task(
        render_clip_task, video_id, clip_obj, segments
    )
    
    return {'status': 'rendering', 'clip_id': clip_id}

def render_clip_task(video_id: str, clip: Clip, segments: List[SubtitleSegment]):
    """Task para re-renderizar um clip"""
    try:
        print(f"🎬 Re-renderizando {clip.id}...")
        config = VideoConfig(
            format='9:16',
            resolution='1080p',
            style_preset='tiktok',
            zoom_effect=True,
        )
        generate_short_clip(
            VIDEOS_DIR / f"{video_id}.mp4",
            clip, segments, video_id, config
        )
        
        # Atualizar results
        results = load_results(video_id)
        for c in results:
            if c['id'] == clip.id:
                c['video_path'] = clip.video_path
                c['thumbnail_path'] = clip.thumbnail_path
                c['srt_path'] = clip.srt_path
                break
        save_results(video_id, results)
        
        print(f"✅ {clip.id} re-renderizado com sucesso!")
    except Exception as e:
        print(f"❌ Erro ao re-renderizar {clip.id}: {e}")

@app.post("/api/clip/add")
async def add_clip(video_id: str, data: Dict):
    """Adiciona novo clip manual"""
    results = load_results(video_id)
    
    new_id = f"clip_{len(results) + 1:03d}"
    start_time = float(data.get('start_time', 0))
    end_time = float(data.get('end_time', 60))
    
    # Carregar segmentos para gerar transcript
    subtitle_path = VIDEOS_DIR / f"{video_id}.pt-BR.json3"
    if not subtitle_path.exists():
        subtitle_path = VIDEOS_DIR / f"{video_id}.pt.json3"
    
    transcript = ""
    if subtitle_path.exists():
        segments = parse_subtitles(subtitle_path)
        clip_segs = [s for s in segments if s.end > start_time and s.start < end_time]
        transcript = ' '.join([s.text for s in clip_segs])[:400]
    
    new_clip = {
        'id': new_id,
        'title': f"Clip manual {len(results) + 1}",
        'start_time': start_time,
        'end_time': end_time,
        'duration': end_time - start_time,
        'transcript': transcript,
        'score': 0,
        'viral_score': 0,
        'video_path': None,
        'thumbnail_path': None,
        'srt_path': None,
        'format': '9:16',
    }
    
    results.append(new_clip)
    save_results(video_id, results)
    
    return {'status': 'ok', 'clip': new_clip}

if __name__ == "__main__":
    import uvicorn
    print("🚀 ClipMaster AI PRO v2.0 - Iniciando servidor...")
    uvicorn.run(app, host="0.0.0.0", port=8000)
