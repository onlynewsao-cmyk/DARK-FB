"""
Jump Cuts Module - Detecta e remove silêncios automaticamente
"""
import subprocess
import re
from pathlib import Path
from typing import List, Tuple


def detect_silence(
    ffmpeg_bin: str,
    video_path: Path,
    start_time: float,
    end_time: float,
    threshold_db: float = -35,
    min_duration: float = 0.5
) -> List[Tuple[float, float]]:
    """
    Detecta períodos de silêncio no áudio.
    Retorna lista de (start, end) dos silêncios.
    """
    cmd = [
        ffmpeg_bin,
        '-ss', str(start_time),
        '-t', str(end_time - start_time),
        '-i', str(video_path),
        '-af', f'silencedetect=noise={threshold_db}dB:d={min_duration}',
        '-f', 'null',
        '-'
    ]
    
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    
    # Parsear output
    silences = []
    silence_start = None
    
    for line in result.stderr.split('\n'):
        if 'silence_start:' in line:
            match = re.search(r'silence_start:\s*([0-9.]+)', line)
            if match:
                silence_start = float(match.group(1))
        elif 'silence_end:' in line and silence_start is not None:
            match = re.search(r'silence_end:\s*([0-9.]+)', line)
            if match:
                silence_end = float(match.group(1))
                silences.append((silence_start, silence_end))
                silence_start = None
    
    return silences


def generate_jump_cuts(
    ffmpeg_bin: str,
    video_path: Path,
    start_time: float,
    end_time: float,
    output_path: Path,
    silence_threshold: float = -35,
    min_silence_duration: float = 0.5,
    max_jump_size: float = 2.0  # Máximo corte de 2s
) -> float:
    """
    Remove silêncios do clip e gera novo vídeo.
    Retorna duração final.
    """
    # Detectar silêncios
    silences = detect_silence(
        ffmpeg_bin, video_path, start_time, end_time,
        silence_threshold, min_silence_duration
    )
    
    if not silences:
        # Sem silêncios, copiar diretamente
        cmd = [
            ffmpeg_bin, '-y',
            '-ss', str(start_time),
            '-i', str(video_path),
            '-t', str(end_time - start_time),
            '-c', 'copy',
            str(output_path)
        ]
        subprocess.run(cmd, capture_output=True, check=True, timeout=120)
        return end_time - start_time
    
    # Construir segmentos (invertendo silêncios)
    segments = []
    current = start_time
    
    for sil_start, sil_end in silences:
        # Limitar tamanho do corte
        sil_end = min(sil_end, sil_start + max_jump_size)
        
        if sil_start > current:
            segments.append((current, sil_start))
        
        current = sil_end
    
    # Último segmento
    if current < end_time:
        segments.append((current, end_time))
    
    if not segments:
        # Tudo é silêncio, pegar primeiro segundo
        segments = [(start_time, start_time + 1.0)]
    
    # Concatenar segmentos
    # Passo 1: Extrair cada segmento
    temp_files = []
    for i, (seg_start, seg_end) in enumerate(segments):
        temp = output_path.parent / f"jump_temp_{i:03d}.mp4"
        cmd = [
            ffmpeg_bin, '-y',
            '-ss', str(seg_start),
            '-i', str(video_path),
            '-t', str(seg_end - seg_start),
            '-c', 'copy',
            str(temp)
        ]
        subprocess.run(cmd, capture_output=True, check=True, timeout=60)
        temp_files.append(temp)
    
    # Passo 2: Concatenar
    concat_file = output_path.parent / "jump_concat.txt"
    with open(concat_file, 'w') as f:
        for tf in temp_files:
            f.write(f"file '{tf}'\n")
    
    cmd = [
        ffmpeg_bin, '-y',
        '-f', 'concat',
        '-safe', '0',
        '-i', str(concat_file),
        '-c', 'copy',
        str(output_path)
    ]
    subprocess.run(cmd, capture_output=True, check=True, timeout=120)
    
    # Limpar temporários
    for tf in temp_files:
        tf.unlink(missing_ok=True)
    concat_file.unlink(missing_ok=True)
    
    # Calcular duração final
    final_duration = sum(end - start for start, end in segments)
    return final_duration
