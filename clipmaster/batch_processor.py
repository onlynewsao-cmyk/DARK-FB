"""
Batch Processor - Processamento em lote de múltiplos vídeos
"""
import csv
import json
from pathlib import Path
from typing import List, Dict, Optional, Callable
from dataclasses import dataclass
import time


@dataclass
class BatchJob:
    """Job de processamento em lote"""
    id: str
    urls: List[str]
    config: Dict
    status: str = 'pending'  # pending, processing, completed, failed
    progress: float = 0.0
    current_index: int = 0
    total: int = 0
    results: List[Dict] = None
    errors: List[Dict] = None
    created_at: float = 0.0
    started_at: Optional[float] = None
    completed_at: Optional[float] = None
    
    def __post_init__(self):
        if self.results is None:
            self.results = []
        if self.errors is None:
            self.errors = []
        if self.created_at == 0.0:
            self.created_at = time.time()
        self.total = len(self.urls)
    
    def to_dict(self):
        return {
            'id': self.id,
            'urls': self.urls,
            'config': self.config,
            'status': self.status,
            'progress': self.progress,
            'current_index': self.current_index,
            'total': self.total,
            'results': self.results,
            'errors': self.errors,
            'created_at': self.created_at,
            'started_at': self.started_at,
            'completed_at': self.completed_at,
        }


class BatchProcessor:
    """Processa múltiplos vídeos em lote"""
    
    def __init__(self, queue_manager):
        self.queue = queue_manager
        self.batches: Dict[str, BatchJob] = {}
    
    def create_batch_from_urls(
        self,
        urls: List[str],
        config: Dict = None
    ) -> BatchJob:
        """Cria lote a partir de lista de URLs"""
        batch_id = f"batch_{int(time.time())}"
        
        batch = BatchJob(
            id=batch_id,
            urls=urls,
            config=config or {}
        )
        
        self.batches[batch_id] = batch
        return batch
    
    def create_batch_from_csv(self, csv_path: Path) -> BatchJob:
        """Cria lote a partir de arquivo CSV"""
        urls = []
        config = {}
        
        with open(csv_path, 'r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            for row in reader:
                if 'url' in row:
                    urls.append(row['url'])
                elif 'video_url' in row:
                    urls.append(row['video_url'])
                
                # Configurações opcionais
                if 'format' in row:
                    config['format'] = row['format']
                if 'resolution' in row:
                    config['resolution'] = row['resolution']
                if 'style' in row:
                    config['style'] = row['style']
        
        return self.create_batch_from_urls(urls, config)
    
    def create_batch_from_json(self, json_path: Path) -> BatchJob:
        """Cria lote a partir de arquivo JSON"""
        data = json.loads(json_path.read_text())
        
        if isinstance(data, list):
            urls = data
            config = {}
        elif isinstance(data, dict):
            urls = data.get('urls', [])
            config = data.get('config', {})
        else:
            raise ValueError("Formato JSON inválido")
        
        return self.create_batch_from_urls(urls, config)
    
    def start_batch(self, batch_id: str, process_callback: Callable):
        """Inicia processamento de lote"""
        batch = self.batches.get(batch_id)
        if not batch:
            raise ValueError(f"Batch {batch_id} não encontrado")
        
        batch.status = 'processing'
        batch.started_at = time.time()
        
        # Adicionar cada URL à fila
        for i, url in enumerate(batch.urls):
            # Extrair video_id da URL
            import re
            match = re.search(r'(?:v=|youtu\.be\/)([0-9A-Za-z_-]{11})', url)
            video_id = match.group(1) if match else f"video_{i}"
            
            # Criar job na fila
            job = self.queue.add_job(
                video_id=video_id,
                url=url,
                config=batch.config
            )
            
            # Adicionar callback para atualizar progresso
            def on_complete(job_id, video_id, i=i):
                batch.current_index = i + 1
                batch.progress = (batch.current_index / batch.total) * 100
                
                if batch.current_index >= batch.total:
                    batch.status = 'completed'
                    batch.completed_at = time.time()
            
            # Registrar callback (simplificado)
        
        return batch
    
    def get_batch(self, batch_id: str) -> Optional[BatchJob]:
        """Retorna batch por ID"""
        return self.batches.get(batch_id)
    
    def get_all_batches(self) -> List[BatchJob]:
        """Lista todos os batches"""
        return sorted(
            self.batches.values(),
            key=lambda b: b.created_at,
            reverse=True
        )
    
    def cancel_batch(self, batch_id: str):
        """Cancela batch"""
        batch = self.batches.get(batch_id)
        if batch and batch.status == 'pending':
            batch.status = 'cancelled'
    
    def get_batch_report(self, batch_id: str) -> Dict:
        """Gera relatório do batch"""
        batch = self.batches.get(batch_id)
        if not batch:
            return {}
        
        return {
            'id': batch.id,
            'status': batch.status,
            'progress': f"{batch.progress:.1f}%",
            'total': batch.total,
            'completed': batch.current_index,
            'failed': len(batch.errors),
            'duration': (batch.completed_at or time.time()) - batch.created_at,
        }
