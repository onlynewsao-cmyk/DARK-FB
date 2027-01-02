"""
Face Tracking Module - Detecta e rastreia rostos ao longo do tempo
Usa OpenCV para detectar rostos em múltiplos frames e gera trajetória
"""
import subprocess
import re
from pathlib import Path
from typing import List, Dict, Optional, Tuple
import json


def extract_frames_at_times(
    ffmpeg_bin: str,
    video_path: Path,
    times: List[float],
    output_dir: Path
) -> List[Path]:
    """Extrai frames em timestamps específicos"""
    output_dir.mkdir(parents=True, exist_ok=True)
    frame_paths = []
    
    for i, t in enumerate(times):
        out = output_dir / f"frame_{i:04d}.jpg"
        cmd = [
            ffmpeg_bin, '-y',
            '-ss', str(t),
            '-i', str(video_path),
            '-vframes', '1',
            '-q:v', '2',
            str(out)
        ]
        subprocess.run(cmd, capture_output=True, check=True, timeout=30)
        if out.exists():
            frame_paths.append(out)
    
    return frame_paths


def detect_face_in_frame(frame_path: Path) -> Optional[Dict]:
    """Detecta rosto em um frame usando múltiplos classificadores"""
    try:
        import cv2
        import numpy as np
        
        img = cv2.imread(str(frame_path))
        if img is None:
            return None
        
        # Redimensionar para detecção mais rápida
        scale = 1.0
        if img.shape[1] > 600:
            scale = 600 / img.shape[1]
            small = cv2.resize(img, None, fx=scale, fy=scale)
        else:
            small = img
        
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        gray_eq = cv2.equalizeHist(gray)  # Equalizar histograma para melhor detecção
        
        # Múltiplos classificadores
        classifiers = [
            ('frontal', cv2.data.haarcascades + "haarcascade_frontalface_default.xml"),
            ('frontal_alt', cv2.data.haarcascades + "haarcascade_frontalface_alt.xml"),
            ('frontal_alt2', cv2.data.haarcascades + "haarcascade_frontalface_alt2.xml"),
            ('profile', cv2.data.haarcascades + "haarcascade_profileface.xml"),
        ]
        
        all_faces = []
        for name, path in classifiers:
            try:
                cascade = cv2.CascadeClassifier(path)
                faces = cascade.detectMultiScale(
                    gray_eq, 1.2, 3, minSize=(25, 25),
                    flags=cv2.CASCADE_SCALE_IMAGE
                )
                for f in faces:
                    all_faces.append(f)
            except:
                pass
        
        if len(all_faces) == 0:
            # Fallback: usar detecção de movimento/saliência
            # Área com mais variação de pixels geralmente é o rosto
            return None
        
        # Maior rosto (mais confiança)
        all_faces_sorted = sorted(all_faces, key=lambda f: f[2]*f[3], reverse=True)
        x, y, w, h = all_faces_sorted[0]
        
        # Converter para coordenadas originais
        x, y = int(x / scale), int(y / scale)
        w, h = int(w / scale), int(h / scale)
        
        return {
            'face_x': x + w // 2,
            'face_y': y + h // 2,
            'face_w': w,
            'face_h': h,
            'frame_w': img.shape[1],
            'frame_h': img.shape[0],
            'confidence': w * h
        }
    except Exception as e:
        print(f"   [face_detect] Erro: {e}")
        return None


def track_face_across_clip(
    ffmpeg_bin: str,
    video_path: Path,
    start_time: float,
    end_time: float,
    temp_dir: Path
) -> Optional[Dict]:
    """
    Rastreia o rosto ao longo do clip.
    Retorna trajetória com pontos-chave.
    """
    duration = end_time - start_time
    
    # Amostragem: 1 frame a cada 2 segundos (max 15 amostras)
    num_samples = min(15, max(5, int(duration / 2)))
    times = [start_time + (duration * i / (num_samples - 1)) for i in range(num_samples)]
    
    print(f"      [tracking] Amostrando {num_samples} frames entre {start_time:.1f}s e {end_time:.1f}s")
    
    # Extrair frames
    frames_dir = temp_dir / "tracking_frames"
    frame_paths = extract_frames_at_times(ffmpeg_bin, video_path, times, frames_dir)
    
    # Detectar rosto em cada frame com tracking temporal
    detections = []
    last_detection = None
    for i, fp in enumerate(frame_paths):
        det = detect_face_in_frame(fp)
        
        # Se não detectou, interpolar da última detecção
        if det is None and last_detection is not None:
            # Usar última posição conhecida (tracking simples)
            det = {
                'face_x': last_detection['face_x'],
                'face_y': last_detection['face_y'],
                'face_w': last_detection['face_w'],
                'face_h': last_detection['face_h'],
                'frame_w': last_detection['frame_w'],
                'frame_h': last_detection['frame_h'],
                'confidence': last_detection['confidence'] * 0.5  # Menor confiança
            }
        
        if det is not None:
            last_detection = det
        
        detections.append({
            'time': times[i],
            'detection': det
        })
        status = "✅" if det else "❌"
        confidence = f"({det['confidence']:.0f})" if det else ""
        print(f"        {status} t={times[i]:.1f}s: centro=({det['face_x'] if det else '?'},{det['face_y'] if det else '?'}) {confidence}")
    
    # Limpar frames temporários
    for fp in frame_paths:
        fp.unlink(missing_ok=True)
    
    # Filtrar detecções válidas
    valid = [d for d in detections if d['detection'] is not None]
    
    if len(valid) < 2:
        print(f"      [tracking] ⚠️ Poucas detecções ({len(valid)}), usando fallback")
        return None
    
    # Interpolar trajetória
    print(f"      [tracking] ✅ {len(valid)}/{len(detections)} detecções válidas")
    
    # Calcular centro médio e range de movimento
    avg_x = sum(d['detection']['face_x'] for d in valid) / len(valid)
    avg_y = sum(d['detection']['face_y'] for d in valid) / len(valid)
    avg_w = sum(d['detection']['face_w'] for d in valid) / len(valid)
    avg_h = sum(d['detection']['face_h'] for d in valid) / len(valid)
    
    xs = [d['detection']['face_x'] for d in valid]
    ys = [d['detection']['face_y'] for d in valid]
    
    return {
        'avg_center_x': avg_x,
        'avg_center_y': avg_y,
        'avg_face_w': avg_w,
        'avg_face_h': avg_h,
        'range_x': max(xs) - min(xs),
        'range_y': max(ys) - min(ys),
        'min_x': min(xs),
        'max_x': max(xs),
        'min_y': min(ys),
        'max_y': max(ys),
        'frame_w': valid[0]['detection']['frame_w'],
        'frame_h': valid[0]['detection']['frame_h'],
        'detections': len(valid),
        'samples': len(detections),
        # Trajetória para interpolação
        'trajectory': [(d['time'], d['detection']['face_x'], d['detection']['face_y']) for d in valid]
    }


def compute_crop_center(
    tracking: Dict,
    output_width: int,
    output_height: int
) -> Tuple[int, int]:
    """
    Calcula o centro do crop vertical baseado no tracking.
    Retorna (crop_x, crop_y) no vídeo original.
    """
    # Centro médio do rosto
    cx = tracking['avg_center_x']
    cy = tracking['avg_center_y']
    src_w = tracking['frame_w']
    src_h = tracking['frame_h']
    
    # Calcular escala para que altura=output_height
    scale = output_height / src_h
    scaled_w = src_w * scale
    
    # Crop width na escala de saída
    crop_w_scaled = output_width
    
    # Centralizar no rosto na escala de saída
    crop_x_scaled = cx * scale - crop_w_scaled / 2
    
    # Voltar para coordenadas originais
    crop_x = crop_x_scaled / scale
    crop_y = 0  # Crop do topo
    
    # Clamp na resolução original
    crop_x = max(0, min(crop_x, src_w - crop_w_scaled / scale))
    
    return int(crop_x), int(crop_y)
