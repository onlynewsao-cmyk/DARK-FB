"""
Audio Manager - Música de fundo e Sound Effects
"""
import subprocess
import json
from pathlib import Path
from typing import Dict, List, Optional
import random


# Biblioteca de músicas royalty-free (links públicos)
MUSIC_LIBRARY = {
    'epic': {
        'name': 'Épico Cinematográfico',
        'url': 'https://www.bensound.com/bensound-music/bensound-epic',
        'mood': 'heroico, grandioso',
    },
    'upbeat': {
        'name': 'Animado Energético',
        'url': 'https://www.bensound.com/bensound-music/bensound-happyrock',
        'mood': 'feliz, energético',
    },
    'chill': {
        'name': 'Relaxado Lo-fi',
        'url': 'https://www.bensound.com/bensound-music/bensound-tenderness',
        'mood': 'calmo, reflexivo',
    },
    'motivational': {
        'name': 'Motivacional',
        'url': 'https://www.bensound.com/bensound-music/bensound-inspire',
        'mood': 'inspirador, determination',
    },
    'corporate': {
        'name': 'Corporativo',
        'url': 'https://www.bensound.com/bensound-music/bensound-corporate',
        'mood': 'profissional, limpo',
    },
}

# Sound effects (gerados via FFmpeg synthesis)
SFX_TYPES = {
    'whoosh': 'Transição rápida',
    'pop': 'Aparecimento de texto',
    'ding': 'Notificação/destaque',
    'swoosh': 'Movimento lateral',
    'impact': 'Impacto forte',
    'riser': 'Build-up de tensão',
}


class AudioManager:
    """Gerencia música de fundo e efeitos sonoros"""
    
    def __init__(self, ffmpeg_bin: str, assets_dir: Path):
        self.ffmpeg_bin = ffmpeg_bin
        self.assets_dir = assets_dir
        self.music_dir = assets_dir / "music"
        self.sfx_dir = assets_dir / "sfx"
        
        # Criar diretórios
        self.music_dir.mkdir(parents=True, exist_ok=True)
        self.sfx_dir.mkdir(parents=True, exist_ok=True)
    
    def generate_sfx(self, sfx_type: str, duration: float = 1.0) -> Path:
        """Gera sound effect sintético via FFmpeg"""
        output_path = self.sfx_dir / f"{sfx_type}_{int(duration*1000)}ms.wav"
        
        if output_path.exists():
            return output_path
        
        # Gerar diferentes tipos de SFX
        if sfx_type == 'whoosh':
            # Ruído branco com filtro passa-baixa sweeps
            cmd = [
                self.ffmpeg_bin, '-y',
                '-f', 'lavfi',
                '-i', f'anoisesrc=color=white:d={duration}:r=44100:amplitude=0.5',
                '-af', f'lowpass=f=2000,afade=t=in:st=0:d=0.1,afade=t=out:st={duration-0.1}:d=0.1',
                str(output_path)
            ]
        elif sfx_type == 'pop':
            # Tom curto com envelope rápido
            freq = random.randint(400, 800)
            cmd = [
                self.ffmpeg_bin, '-y',
                '-f', 'lavfi',
                '-i', f'sine=frequency={freq}:duration={duration}',
                '-af', f'afade=t=in:st=0:d=0.01,afade=t=out:st={duration-0.05}:d=0.05,volume=0.7',
                str(output_path)
            ]
        elif sfx_type == 'ding':
            # Sino com harmônicos
            cmd = [
                self.ffmpeg_bin, '-y',
                '-f', 'lavfi',
                '-i', f'sine=frequency=880:duration={duration}',
                '-af', f'afade=t=in:st=0:d=0.01,afade=t=out:st={duration-0.2}:d=0.2,volume=0.5',
                str(output_path)
            ]
        elif sfx_type == 'impact':
            # Impacto grave
            cmd = [
                self.ffmpeg_bin, '-y',
                '-f', 'lavfi',
                '-i', f'sine=frequency=80:duration={duration}',
                '-af', f'afade=t=in:st=0:d=0.01,afade=t=out:st={duration-0.1}:d=0.1,volume=0.8',
                str(output_path)
            ]
        else:
            # Default: whoosh
            cmd = [
                self.ffmpeg_bin, '-y',
                '-f', 'lavfi',
                '-i', f'anoisesrc=color=white:d={duration}:r=44100:amplitude=0.5',
                '-af', f'lowpass=f=2000,afade=t=in:st=0:d=0.1,afade=t=out:st={duration-0.1}:d=0.1',
                str(output_path)
            ]
        
        subprocess.run(cmd, capture_output=True, check=True, timeout=30)
        return output_path
    
    def add_background_music(
        self,
        video_path: Path,
        music_type: str = 'motivational',
        volume: float = 0.15,
        output_path: Optional[Path] = None
    ) -> Path:
        """
        Adiciona música de fundo com auto-ducking
        """
        if output_path is None:
            output_path = video_path.with_name(video_path.stem + '_music.mp4')
        
        # Obter duração do vídeo
        probe_cmd = [self.ffmpeg_bin, '-i', str(video_path)]
        probe_result = subprocess.run(probe_cmd, capture_output=True, text=True)
        
        duration_match = None
        for line in probe_result.stderr.split('\n'):
            if 'Duration:' in line:
                import re
                duration_match = re.search(r'Duration: (\d+):(\d+):(\d+)', line)
                break
        
        if not duration_match:
            return video_path  # Não conseguiu detectar duração
        
        h, m, s = duration_match.groups()
        duration = int(h) * 3600 + int(m) * 60 + int(s)
        
        # Gerar música sintética (tom ambiente)
        music_path = self.music_dir / f"{music_type}_{int(duration)}s.wav"
        
        if not music_path.exists():
            # Gerar música ambiente simples
            freq_map = {
                'epic': [220, 277, 330],
                'upbeat': [330, 392, 440],
                'chill': [262, 330, 392],
                'motivational': [294, 370, 440],
                'corporate': [330, 392, 523],
            }
            
            freqs = freq_map.get(music_type, [330, 392, 440])
            
            # Criar música com múltiplos tons
            cmd = [
                self.ffmpeg_bin, '-y',
                '-f', 'lavfi',
                '-i', f'sine=frequency={freqs[0]}:duration={duration}',
                '-f', 'lavfi',
                '-i', f'sine=frequency={freqs[1]}:duration={duration}',
                '-f', 'lavfi',
                '-i', f'sine=frequency={freqs[2]}:duration={duration}',
                '-filter_complex',
                f'[0][1][2]amix=inputs=3:duration=longest,volume={volume * 2},afade=t=in:st=0:d=2,afade=t=out:st={duration-2}:d=2',
                str(music_path)
            ]
            subprocess.run(cmd, capture_output=True, check=True, timeout=120)
        
        # Mixar música com vídeo (auto-ducking simples)
        cmd = [
            self.ffmpeg_bin, '-y',
            '-i', str(video_path),
            '-i', str(music_path),
            '-filter_complex',
            f'[1:a]volume={volume}[music];[0:a][music]amix=inputs=2:duration=first:dropout_transition=2[aout]',
            '-map', '0:v',
            '-map', '[aout]',
            '-c:v', 'copy',
            '-c:a', 'aac',
            '-b:a', '192k',
            '-shortest',
            str(output_path)
        ]
        
        subprocess.run(cmd, capture_output=True, check=True, timeout=120)
        return output_path
    
    def add_sfx_at_time(
        self,
        video_path: Path,
        sfx_type: str,
        time_offset: float,
        output_path: Optional[Path] = None
    ) -> Path:
        """Adiciona SFX em um timestamp específico"""
        if output_path is None:
            output_path = video_path.with_name(video_path.stem + f'_{sfx_type}.mp4')
        
        # Gerar SFX
        sfx_path = self.generate_sfx(sfx_type, duration=1.0)
        
        # Adicionar SFX no timestamp
        cmd = [
            self.ffmpeg_bin, '-y',
            '-i', str(video_path),
            '-i', str(sfx_path),
            '-filter_complex',
            f'[1:a]adelay={int(time_offset*1000)}|{int(time_offset*1000)}[sfx];[0:a][sfx]amix=inputs=2:duration=first[aout]',
            '-map', '0:v',
            '-map', '[aout]',
            '-c:v', 'copy',
            '-c:a', 'aac',
            str(output_path)
        ]
        
        subprocess.run(cmd, capture_output=True, check=True, timeout=60)
        return output_path
