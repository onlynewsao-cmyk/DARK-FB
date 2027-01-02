"""
Analytics - Análise preditiva de viralidade e recomendações
"""
import re
from typing import Dict, List, Optional
from dataclasses import dataclass
from datetime import datetime, timedelta


@dataclass
class ViralPrediction:
    """Predição de viralidade"""
    score: float  # 0-100
    confidence: float  # 0-1
    factors: Dict[str, float]
    recommendations: List[str]
    best_platform: str
    best_time_to_post: str
    estimated_views: str
    suggested_hashtags: List[str]


class AnalyticsEngine:
    """Motor de análise preditiva"""
    
    # Dados baseados em padrões reais de viralidade
    PLATFORM_FACTORS = {
        'tiktok': {
            'ideal_duration': (15, 60),
            'peak_hours': [19, 20, 21, 22],
            'best_days': ['Tuesday', 'Thursday', 'Friday'],
            'keywords': ['fyp', 'viral', 'trending', 'dica', 'hack'],
        },
        'reels': {
            'ideal_duration': (15, 90),
            'peak_hours': [11, 12, 18, 19, 20],
            'best_days': ['Monday', 'Wednesday', 'Friday'],
            'keywords': ['reels', 'instagram', 'explore'],
        },
        'shorts': {
            'ideal_duration': (15, 60),
            'peak_hours': [15, 16, 19, 20, 21],
            'best_days': ['Monday', 'Thursday', 'Saturday'],
            'keywords': ['shorts', 'youtube', 'subscribe'],
        },
    }
    
    def analyze_clip(
        self,
        transcript: str,
        duration: float,
        viral_score: float,
        audio_peaks: List[float] = None
    ) -> ViralPrediction:
        """Analisa clip e gera predição de viralidade"""
        
        # Calcular fatores
        factors = self._calculate_factors(transcript, duration, viral_score, audio_peaks)
        
        # Score final ponderado
        final_score = (
            factors['engagement_words'] * 0.25 +
            factors['duration_score'] * 0.20 +
            factors['audio_energy'] * 0.15 +
            factors['question_hook'] * 0.15 +
            factors['emotional_content'] * 0.15 +
            factors['keyword_density'] * 0.10
        )
        
        # Determinar melhor plataforma
        platform = self._recommend_platform(duration, transcript)
        
        # Gerar recomendações
        recommendations = self._generate_recommendations(factors, platform)
        
        # Melhor horário
        best_time = self._recommend_posting_time(platform)
        
        # Estimativa de views
        views = self._estimate_views(final_score, platform)
        
        # Hashtags sugeridas
        hashtags = self._suggest_hashtags(transcript, platform)
        
        return ViralPrediction(
            score=min(100, final_score * 100),
            confidence=0.75,
            factors=factors,
            recommendations=recommendations,
            best_platform=platform,
            best_time_to_post=best_time,
            estimated_views=views,
            suggested_hashtags=hashtags,
        )
    
    def _calculate_factors(
        self,
        transcript: str,
        duration: float,
        viral_score: float,
        audio_peaks: List[float]
    ) -> Dict[str, float]:
        """Calcula fatores individuais de viralidade"""
        
        text = transcript.lower()
        words = text.split()
        
        # 1. Palavras de engajamento
        engagement_words = [
            'incrível', 'impressionante', 'segredo', 'dica', 'importante',
            'agora', 'hoje', 'vamos', 'porque', 'como', 'será que',
            'nunca', 'sempre', 'todos', 'ninguém', 'tudo',
            'disciplina', 'motivação', 'sucesso', 'vitória', 'foco',
        ]
        eng_count = sum(1 for w in engagement_words if w in text)
        engagement_factor = min(1.0, eng_count / 10)
        
        # 2. Score de duração (15-60s é ideal)
        if 15 <= duration <= 60:
            duration_factor = 1.0
        elif 10 <= duration <= 90:
            duration_factor = 0.7
        else:
            duration_factor = 0.4
        
        # 3. Energia de áudio
        if audio_peaks and len(audio_peaks) >= 2:
            max_db = audio_peaks[1]
            audio_factor = min(1.0, (max_db + 30) / 30)
        else:
            audio_factor = 0.5
        
        # 4. Hook de pergunta
        questions = text.count('?')
        question_factor = min(1.0, questions * 0.3)
        
        # 5. Conteúdo emocional
        emotional_words = [
            'amor', 'ódio', 'medo', 'raiva', 'alegria', 'tristeza',
            'feliz', 'triste', 'emocionante', 'surpreendente', 'chocante',
            'paixão', 'sonho', 'esperança', 'coragem', 'força',
        ]
        emo_count = sum(1 for w in emotional_words if w in text)
        emotional_factor = min(1.0, emo_count / 5)
        
        # 6. Densidade de keywords
        total_chars = len(text)
        keyword_density = min(1.0, len(words) / max(100, total_chars) * 100)
        
        return {
            'engagement_words': engagement_factor,
            'duration_score': duration_factor,
            'audio_energy': audio_factor,
            'question_hook': question_factor,
            'emotional_content': emotional_factor,
            'keyword_density': keyword_density,
        }
    
    def _recommend_platform(self, duration: float, transcript: str) -> str:
        """Recomenda melhor plataforma baseado no conteúdo"""
        text = transcript.lower()
        
        scores = {}
        for platform, factors in self.PLATFORM_FACTORS.items():
            min_dur, max_dur = factors['ideal_duration']
            
            # Score de duração
            if min_dur <= duration <= max_dur:
                dur_score = 1.0
            else:
                dur_score = 0.5
            
            # Score de keywords
            kw_score = sum(1 for kw in factors['keywords'] if kw in text) / len(factors['keywords'])
            
            scores[platform] = dur_score * 0.6 + kw_score * 0.4
        
        return max(scores, key=scores.get)
    
    def _recommend_posting_time(self, platform: str) -> str:
        """Recomenda melhor horário para postar"""
        factors = self.PLATFORM_FACTORS.get(platform, {})
        peak_hours = factors.get('peak_hours', [19, 20, 21])
        best_days = factors.get('best_days', ['Monday', 'Wednesday', 'Friday'])
        
        # Pegar próximo dia ideal
        now = datetime.now()
        day_names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
        
        for i in range(7):
            next_day = now + timedelta(days=i)
            if day_names[next_day.weekday()] in best_days:
                hour = peak_hours[0]
                return f"{day_names[next_day.weekday()]} às {hour}:00h"
        
        return "Hoje às 19:00h"
    
    def _estimate_views(self, score: float, platform: str) -> str:
        """Estima views baseado no score"""
        # Estimativas conservadoras
        if score >= 80:
            base = 100000
        elif score >= 60:
            base = 50000
        elif score >= 40:
            base = 10000
        elif score >= 20:
            base = 1000
        else:
            base = 100
        
        # Fator de plataforma
        multipliers = {'tiktok': 1.5, 'reels': 1.2, 'shorts': 1.0}
        multiplier = multipliers.get(platform, 1.0)
        
        estimated = int(base * multiplier * (score / 50))
        
        if estimated >= 1000000:
            return f"{estimated/1000000:.1f}M"
        elif estimated >= 1000:
            return f"{estimated/1000:.0f}K"
        else:
            return str(estimated)
    
    def _suggest_hashtags(self, transcript: str, platform: str) -> List[str]:
        """Sugere hashtags baseadas no conteúdo"""
        text = transcript.lower()
        
        # Hashtags por tema
        topic_hashtags = {
            'motivacional': ['#motivacao', '#sucesso', '#foco', '#disciplina', '#determinacao'],
            'negocios': ['#business', '#empreendedorismo', '#marketing', '#vendas'],
            'saude': ['#saude', '#bemestar', '#fitness', '#vida'],
            'educacional': ['#educacao', '#aprendizado', '#dica', '#tutorial'],
            'entretenimento': ['#viral', '#trending', '#funny', '#comedy'],
        }
        
        # Detectar tema
        detected_topics = []
        for topic, keywords in {
            'motivacional': ['motivação', 'sucesso', 'foco', 'disciplina', 'determinação'],
            'negocios': ['negócio', 'empresa', 'vendas', 'marketing', 'cliente'],
            'saude': ['saúde', 'exercício', 'treino', 'bem-estar'],
            'educacional': ['aprender', 'ensinar', 'dica', 'como'],
            'entretenimento': ['engraçado', 'divertido', 'legal', 'top'],
        }.items():
            if any(kw in text for kw in keywords):
                detected_topics.append(topic)
        
        # Montar hashtags
        hashtags = [f'#{platform}']
        
        for topic in detected_topics[:2]:
            hashtags.extend(topic_hashtags.get(topic, [])[:3])
        
        # Adicionar hashtags genéricas
        hashtags.extend(['#viral', '#fyp', '#trend'])
        
        return hashtags[:10]
    
    def _generate_recommendations(self, factors: Dict, platform: str) -> List[str]:
        """Gera recomendações para melhorar viralidade"""
        recs = []
        
        if factors['engagement_words'] < 0.3:
            recs.append("💬 Adicione mais palavras de engajamento (incrível, segredo, dica)")
        
        if factors['duration_score'] < 0.7:
            min_d, max_d = self.PLATFORM_FACTORS[platform]['ideal_duration']
            recs.append(f"⏱️ Ajuste duração para {min_d}-{max_d} segundos")
        
        if factors['question_hook'] < 0.3:
            recs.append("❓ Comece com uma pergunta para gerar curiosidade")
        
        if factors['emotional_content'] < 0.3:
            recs.append("❤️ Adicione mais apelo emocional (paixão, sonho, coragem)")
        
        if factors['audio_energy'] < 0.5:
            recs.append("🔊 Aumente a energia sonora nos momentos-chave")
        
        if not recs:
            recs.append("✅ Seu clip está otimizado para viralizar!")
        
        return recs[:4]
