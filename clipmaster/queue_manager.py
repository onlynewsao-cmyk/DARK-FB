"""
Queue Manager - Sistema de fila de processamento com WebSocket
"""
import asyncio
import json
from pathlib import Path
from typing import Dict, List, Optional, Callable
from dataclasses import dataclass, field, asdict
from datetime import datetime
from enum import Enum
import threading
import time


class JobStatus(Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


@dataclass
class Job:
    id: str
    video_id: str
    url: str
    status: JobStatus = JobStatus.PENDING
    progress: float = 0.0
    current_step: str = ""
    created_at: float = field(default_factory=time.time)
    started_at: Optional[float] = None
    completed_at: Optional[float] = None
    error: Optional[str] = None
    config: Dict = field(default_factory=dict)
    result: Optional[Dict] = None
    
    def to_dict(self):
        return {
            'id': self.id,
            'video_id': self.video_id,
            'url': self.url,
            'status': self.status.value,
            'progress': self.progress,
            'current_step': self.current_step,
            'created_at': self.created_at,
            'started_at': self.started_at,
            'completed_at': self.completed_at,
            'error': self.error,
            'config': self.config,
        }


class JobQueue:
    """Sistema de fila para processamento de vídeos"""
    
    def __init__(self, max_concurrent: int = 2):
        self.max_concurrent = max_concurrent
        self.jobs: Dict[str, Job] = {}
        self.listeners: List[Callable] = []
        self._processing = False
        self._thread = None
    
    def add_job(
        self,
        video_id: str,
        url: str,
        config: Dict = None
    ) -> Job:
        """Adiciona novo job à fila"""
        job_id = f"job_{int(time.time())}_{len(self.jobs)}"
        
        job = Job(
            id=job_id,
            video_id=video_id,
            url=url,
            config=config or {}
        )
        
        self.jobs[job_id] = job
        self._notify_listeners()
        
        # Iniciar processamento se não estiver rodando
        if not self._processing:
            self._start_processing()
        
        return job
    
    def get_job(self, job_id: str) -> Optional[Job]:
        """Retorna job por ID"""
        return self.jobs.get(job_id)
    
    def get_jobs(self, status: Optional[JobStatus] = None) -> List[Job]:
        """Lista jobs, opcionalmente filtrando por status"""
        jobs = list(self.jobs.values())
        if status:
            jobs = [j for j in jobs if j.status == status]
        return sorted(jobs, key=lambda j: j.created_at, reverse=True)
    
    def cancel_job(self, job_id: str):
        """Cancela um job pendente"""
        job = self.jobs.get(job_id)
        if job and job.status == JobStatus.PENDING:
            job.status = JobStatus.CANCELLED
            self._notify_listeners()
    
    def clear_completed(self):
        """Remove jobs completados da memória"""
        to_remove = [
            jid for jid, j in self.jobs.items()
            if j.status in [JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED]
        ]
        for jid in to_remove:
            del self.jobs[jid]
    
    def add_listener(self, callback: Callable):
        """Adiciona listener para atualizações"""
        self.listeners.append(callback)
    
    def remove_listener(self, callback: Callable):
        """Remove listener"""
        self.listeners = [l for l in self.listeners if l != callback]
    
    def _notify_listeners(self):
        """Notifica todos os listeners"""
        for listener in self.listeners:
            try:
                listener(self.jobs)
            except Exception as e:
                print(f"Listener error: {e}")
    
    def _start_processing(self):
        """Inicia thread de processamento"""
        if self._processing:
            return
        
        self._processing = True
        self._thread = threading.Thread(target=self._process_loop, daemon=True)
        self._thread.start()
    
    def _process_loop(self):
        """Loop principal de processamento"""
        while self._processing:
            # Encontrar próximo job pendente
            pending = [
                j for j in self.jobs.values()
                if j.status == JobStatus.PENDING
            ]
            
            if not pending:
                time.sleep(1)
                continue
            
            # Processar até max_concurrent simultaneamente
            processing = [
                j for j in self.jobs.values()
                if j.status == JobStatus.PROCESSING
            ]
            
            if len(processing) >= self.max_concurrent:
                time.sleep(1)
                continue
            
            # Pegar próximo job
            job = pending[0]
            job.status = JobStatus.PROCESSING
            job.started_at = time.time()
            self._notify_listeners()
            
            # Processar (será chamado pelo main.py)
            # Aqui apenas marcamos como pronto para processamento
            # O processamento real é feito via callback
        
        self._processing = False
    
    def update_job_progress(self, job_id: str, progress: float, step: str = ""):
        """Atualiza progresso de um job"""
        job = self.jobs.get(job_id)
        if job:
            job.progress = progress
            job.current_step = step
            self._notify_listeners()
    
    def complete_job(self, job_id: str, result: Dict = None):
        """Marca job como completado"""
        job = self.jobs.get(job_id)
        if job:
            job.status = JobStatus.COMPLETED
            job.completed_at = time.time()
            job.progress = 100.0
            job.result = result
            self._notify_listeners()
    
    def fail_job(self, job_id: str, error: str):
        """Marca job como falhou"""
        job = self.jobs.get(job_id)
        if job:
            job.status = JobStatus.FAILED
            job.completed_at = time.time()
            job.error = error
            self._notify_listeners()
    
    def get_stats(self) -> Dict:
        """Estatísticas da fila"""
        total = len(self.jobs)
        by_status = {}
        for status in JobStatus:
            count = len([j for j in self.jobs.values() if j.status == status])
            if count > 0:
                by_status[status.value] = count
        
        return {
            'total': total,
            'by_status': by_status,
            'max_concurrent': self.max_concurrent,
        }


# Singleton global
job_queue = JobQueue(max_concurrent=2)
