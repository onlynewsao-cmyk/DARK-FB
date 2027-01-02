"""
Transitions - Efeitos de transição entre clips
"""
import subprocess
from pathlib import Path
from typing import List, Optional


class TransitionEngine:
    """Motor de transições entre clips"""
    
    def __init__(self, ffmpeg_bin: str):
        self.ffmpeg_bin = ffmpeg_bin
    
    def fade_transition(
        self,
        clip1_path: Path,
        clip2_path: Path,
        duration: float = 1.0,
        output_path: Optional[Path] = None
    ) -> Path:
        """Transição fade (dissolve)"""
        if output_path is None:
            output_path = clip1_path.with_name('transitioned.mp4')
        
        cmd = [
            self.ffmpeg_bin, '-y',
            '-i', str(clip1_path),
            '-i', str(clip2_path),
            '-filter_complex',
            f'[0:v]fade=t=out:st=0:d={duration}[v0];'
            f'[1:v]fade=t=in:st=0:d={duration}[v1];'
            f'[v0][v1]xfade=transition=fade:duration={duration}:offset=0[v];'
            f'[0:a]afade=t=out:st=0:d={duration}[a0];'
            f'[1:a]afade=t=in:st=0:d={duration}[a1];'
            f'[a0][a1]amix=inputs=2:duration=first[a]',
            '-map', '[v]',
            '-map', '[a]',
            '-c:v', 'libx264',
            '-preset', 'fast',
            '-crf', '20',
            '-c:a', 'aac',
            '-b:a', '192k',
            '-pix_fmt', 'yuv420p',
            str(output_path)
        ]
        
        subprocess.run(cmd, capture_output=True, check=True, timeout=120)
        return output_path
    
    def wipe_transition(
        self,
        clip1_path: Path,
        clip2_path: Path,
        duration: float = 0.5,
        output_path: Optional[Path] = None
    ) -> Path:
        """Transição wipe (deslizar)"""
        if output_path is None:
            output_path = clip1_path.with_name('transitioned.mp4')
        
        cmd = [
            self.ffmpeg_bin, '-y',
            '-i', str(clip1_path),
            '-i', str(clip2_path),
            '-filter_complex',
            f'[0:v][1:v]xfade=transition=wiperight:duration={duration}:offset=0[v];'
            f'[0:a][1:a]acrossfade=d={duration}[a]',
            '-map', '[v]',
            '-map', '[a]',
            '-c:v', 'libx264',
            '-preset', 'fast',
            '-crf', '20',
            '-c:a', 'aac',
            '-b:a', '192k',
            '-pix_fmt', 'yuv420p',
            str(output_path)
        ]
        
        subprocess.run(cmd, capture_output=True, check=True, timeout=120)
        return output_path
    
    def merge_clips_with_transitions(
        self,
        clips: List[Path],
        transition_type: str = 'fade',
        transition_duration: float = 0.5,
        output_path: Optional[Path] = None
    ) -> Path:
        """
        Merge múltiplos clips com transições entre eles
        """
        if output_path is None:
            output_path = clips[0].parent / 'merged_final.mp4'
        
        if len(clips) == 1:
            # Sem transição necessária
            import shutil
            shutil.copy(clips[0], output_path)
            return output_path
        
        # Criar lista de concatenação
        concat_file = output_path.parent / 'concat_list.txt'
        
        # Primeiro, aplicar transições entre pares
        temp_files = []
        for i in range(len(clips) - 1):
            temp = output_path.parent / f'temp_transition_{i}.mp4'
            
            if transition_type == 'fade':
                self.fade_transition(clips[i], clips[i+1], transition_duration, temp)
            elif transition_type == 'wipe':
                self.wipe_transition(clips[i], clips[i+1], transition_duration, temp)
            else:
                # Sem transição, apenas concatenar
                import shutil
                shutil.copy(clips[i], temp)
            
            temp_files.append(temp)
        
        # Adicionar último clip
        temp_files.append(clips[-1])
        
        # Concatenar todos
        with open(concat_file, 'w') as f:
            for tf in temp_files:
                f.write(f"file '{tf}'\n")
        
        cmd = [
            self.ffmpeg_bin, '-y',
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
        
        return output_path
