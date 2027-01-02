"""
Subtitle Animator - Gera legendas animadas palavra-por-palavra
Estilo TikTok/Reels profissional
"""
from typing import List, Dict
from dataclasses import dataclass


@dataclass
class WordTiming:
    word: str
    start: float
    end: float


def split_segment_to_words(
    text: str,
    seg_start: float,
    seg_end: float
) -> List[WordTiming]:
    """
    Divide segmento em palavras com timing proporcional.
    Cada palavra recebe tempo proporcional ao seu tamanho.
    """
    words = text.split()
    if not words:
        return []
    
    duration = seg_end - seg_start
    total_chars = sum(len(w) for w in words)
    
    word_timings = []
    current_time = seg_start
    
    for i, word in enumerate(words):
        # Tempo proporcional ao tamanho da palavra + pequeno gap
        word_ratio = len(word) / total_chars if total_chars > 0 else 1.0 / len(words)
        word_duration = duration * word_ratio
        
        # Mínimo de 0.15s por palavra, máximo 0.6s
        word_duration = max(0.15, min(word_duration, 0.6))
        
        word_timings.append(WordTiming(
            word=word,
            start=current_time,
            end=min(current_time + word_duration, seg_end)
        ))
        
        current_time += word_duration
    
    return word_timings


def generate_word_by_word_filter(
    segments: List,
    clip_start: float,
    clip_end: float,
    output_width: int,
    output_height: int,
    font_path: str,
    font_size: int = 48,
    font_color: str = 'white',
    highlight_color: str = 'yellow',
    box_color: str = 'black@0.9',
    box_height: int = 200,
    max_words_per_line: int = 4,
) -> str:
    """
    Gera filtro completo de legendas palavra-por-palavra com:
    - Box preto para cobrir legendas originais
    - Múltiplas palavras por linha
    - Palavra atual em destaque (cor diferente)
    - Palavras anteriores em cinza
    """
    
    # Coletar todos os segmentos dentro do clip
    clip_segments = [s for s in segments 
                     if s.end > clip_start and s.start < clip_end]
    
    if not clip_segments:
        return ""
    
    # Dividir cada segmento em palavras
    all_words = []
    for seg in clip_segments:
        # Ajustar para tempo relativo ao clip
        rel_start = max(0, seg.start - clip_start)
        rel_end = min(clip_end - clip_start, seg.end - clip_start)
        
        words = split_segment_to_words(seg.text, rel_start, rel_end)
        all_words.extend(words)
    
    if not all_words:
        return ""
    
    # Gerar filtros
    filters = []
    
    # 1. Box preto para cobrir legenda original
    filters.append(f"drawbox=x=0:y=ih-{box_height}:w=iw:h={box_height}:color={box_color}:t=fill")
    
    # 2. Para cada palavra, gerar drawtext
    # Estratégia: mostrar palavras em grupos de N por linha
    # Linha atual em destaque, outras em branco
    
    # Primeiro, organizar palavras em "frames" de N palavras
    frames = []
    i = 0
    while i < len(all_words):
        frame_words = all_words[i:i+max_words_per_line]
        frames.append(frame_words)
        i += max_words_per_line
    
    # Para cada frame, desenhar as palavras
    for frame_idx, frame_words in enumerate(frames):
        # Tempo do frame
        frame_start = frame_words[0].start
        frame_end = frame_words[-1].end
        enable_expr = f"between(t,{frame_start:.2f},{frame_end:.2f})"
        
        # Calcular largura total das palavras
        # (estimativa: cada caractere ~font_size * 0.6 pixels)
        total_text = ' '.join(w.word for w in frame_words)
        text_width_estimate = len(total_text) * font_size * 0.6
        text_x = (output_width - text_width_estimate) / 2
        text_y = output_height - box_height + (box_height - font_size) / 2
        
        # Desenhar cada palavra do frame
        current_x = text_x
        for w in frame_words:
            # Escapar texto
            safe_word = w.word.replace("'", "\\'").replace(':', '\\:').replace('%', '%%')
            
            # Desenhar palavra
            filter_str = (
                f"drawtext=fontfile='{font_path}':"
                f"text='{safe_word}':"
                f"fontsize={font_size}:fontcolor={font_color}:"
                f"borderw=2:bordercolor=black:"
                f"x={current_x:.0f}:y={text_y:.0f}:"
                f"enable='{enable_expr}'"
            )
            filters.append(filter_str)
            
            # Avançar posição
            word_width = len(safe_word) * font_size * 0.6 + font_size * 0.3
            current_x += word_width
    
    return ','.join(filters)
