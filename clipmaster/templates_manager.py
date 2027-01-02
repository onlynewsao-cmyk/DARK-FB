"""
Templates - Templates de estilos customizáveis e intro/outro
"""
from pathlib import Path
from typing import Dict, List, Optional
from dataclasses import dataclass, asdict
import json


@dataclass
class StyleTemplate:
    """Template de estilo visual"""
    id: str
    name: str
    description: str
    category: str  # tiktok, reels, cinematic, corporate, custom
    settings: Dict
    
    def to_dict(self):
        return asdict(self)
    
    @classmethod
    def from_dict(cls, data: Dict):
        return cls(**data)


# Templates pré-definidos
DEFAULT_TEMPLATES = [
    StyleTemplate(
        id='tiktok_vibrant',
        name='TikTok Vibrante',
        description='Cores vibrantes, legendas bold, estilo jovem',
        category='tiktok',
        settings={
            'subtitles': 'premium',
            'color_grade': 'vibrant',
            'zoom_effect': True,
            'font_size': 56,
            'font_color': 'white',
            'highlight_color': 'yellow',
            'stroke_color': 'black',
            'stroke_width': 3,
            'box_opacity': 0.85,
        }
    ),
    StyleTemplate(
        id='reels_cinematic',
        name='Reels Cinematic',
        description='Visual cinematográfico, cores quentes',
        category='reels',
        settings={
            'subtitles': 'premium',
            'color_grade': 'cinematic',
            'zoom_effect': False,
            'font_size': 48,
            'font_color': 'white',
            'highlight_color': '#FF6B6B',
            'stroke_color': 'black',
            'stroke_width': 2,
            'box_opacity': 0.75,
        }
    ),
    StyleTemplate(
        id='cinematic_dramatic',
        name='Cinema Dramático',
        description='Dramático, dourado, profissional',
        category='cinematic',
        settings={
            'subtitles': 'styled',
            'color_grade': 'cinematic',
            'zoom_effect': True,
            'font_size': 42,
            'font_color': 'white',
            'highlight_color': '#FFD700',
            'stroke_color': 'black',
            'stroke_width': 2,
            'box_opacity': 0.7,
        }
    ),
    StyleTemplate(
        id='clean_minimal',
        name='Clean Minimalista',
        description='Limpo, simples, autêntico',
        category='clean',
        settings={
            'subtitles': 'basic',
            'color_grade': 'none',
            'zoom_effect': False,
            'font_size': 36,
            'font_color': 'white',
            'highlight_color': 'yellow',
            'stroke_color': 'black',
            'stroke_width': 1,
            'box_opacity': 0.6,
        }
    ),
    StyleTemplate(
        id='corporate_pro',
        name='Corporativo Pro',
        description='Profissional, azul, clean',
        category='corporate',
        settings={
            'subtitles': 'styled',
            'color_grade': 'cool',
            'zoom_effect': False,
            'font_size': 44,
            'font_color': 'white',
            'highlight_color': '#4A90E2',
            'stroke_color': 'black',
            'stroke_width': 2,
            'box_opacity': 0.8,
        }
    ),
    StyleTemplate(
        id='motivational_energy',
        name='Motivacional Energético',
        description='Energia alta, vermelho, impactante',
        category='motivational',
        settings={
            'subtitles': 'premium',
            'color_grade': 'warm',
            'zoom_effect': True,
            'font_size': 52,
            'font_color': 'white',
            'highlight_color': '#FF4444',
            'stroke_color': 'black',
            'stroke_width': 3,
            'box_opacity': 0.9,
        }
    ),
]


class TemplateManager:
    """Gerencia templates de estilos"""
    
    def __init__(self, templates_dir: Path):
        self.templates_dir = templates_dir
        self.templates_dir.mkdir(parents=True, exist_ok=True)
        self.templates_file = templates_dir / 'templates.json'
        self.templates: Dict[str, StyleTemplate] = {}
        
        # Carregar templates
        self._load_templates()
    
    def _load_templates(self):
        """Carrega templates do arquivo ou usa defaults"""
        if self.templates_file.exists():
            data = json.loads(self.templates_file.read_text())
            for t_data in data:
                template = StyleTemplate.from_dict(t_data)
                self.templates[template.id] = template
        else:
            # Usar defaults
            for template in DEFAULT_TEMPLATES:
                self.templates[template.id] = template
            self._save_templates()
    
    def _save_templates(self):
        """Salva templates no arquivo"""
        data = [t.to_dict() for t in self.templates.values()]
        self.templates_file.write_text(json.dumps(data, indent=2))
    
    def get_template(self, template_id: str) -> Optional[StyleTemplate]:
        """Retorna template por ID"""
        return self.templates.get(template_id)
    
    def get_templates_by_category(self, category: str) -> List[StyleTemplate]:
        """Lista templates por categoria"""
        return [t for t in self.templates.values() if t.category == category]
    
    def get_all_templates(self) -> List[StyleTemplate]:
        """Lista todos os templates"""
        return list(self.templates.values())
    
    def create_template(self, template: StyleTemplate) -> StyleTemplate:
        """Cria novo template"""
        self.templates[template.id] = template
        self._save_templates()
        return template
    
    def update_template(self, template_id: str, settings: Dict) -> Optional[StyleTemplate]:
        """Atualiza template existente"""
        template = self.templates.get(template_id)
        if template:
            template.settings.update(settings)
            self._save_templates()
        return template
    
    def delete_template(self, template_id: str) -> bool:
        """Remove template customizado"""
        if template_id in self.templates:
            # Não permitir deletar defaults
            defaults = [t.id for t in DEFAULT_TEMPLATES]
            if template_id not in defaults:
                del self.templates[template_id]
                self._save_templates()
                return True
        return False
    
    def export_template(self, template_id: str) -> Optional[Dict]:
        """Exporta template como dict"""
        template = self.templates.get(template_id)
        if template:
            return template.to_dict()
        return None
    
    def import_template(self, data: Dict) -> StyleTemplate:
        """Importa template de dict"""
        template = StyleTemplate.from_dict(data)
        self.templates[template.id] = template
        self._save_templates()
        return template


# Intro/Outro Templates
INTRO_TEMPLATES = {
    'none': {
        'name': 'Sem Intro',
        'duration': 0,
    },
    'simple': {
        'name': 'Simples',
        'duration': 3,
        'text': 'Apresentação',
        'style': 'fade_in',
    },
    'professional': {
        'name': 'Profissional',
        'duration': 5,
        'text': 'Logo + Título',
        'style': 'slide_in',
    },
    'animated': {
        'name': 'Animado',
        'duration': 4,
        'text': 'Animação de entrada',
        'style': 'zoom_in',
    },
}

OUTRO_TEMPLATES = {
    'none': {
        'name': 'Sem Outro',
        'duration': 0,
    },
    'simple': {
        'name': 'Simples',
        'duration': 3,
        'text': 'Obrigado por assistir',
        'style': 'fade_out',
    },
    'cta': {
        'name': 'Call-to-Action',
        'duration': 5,
        'text': 'Inscreva-se + Like',
        'style': 'slide_out',
    },
    'credits': {
        'name': 'Créditos',
        'duration': 6,
        'text': 'Créditos finais',
        'style': 'scroll',
    },
}
