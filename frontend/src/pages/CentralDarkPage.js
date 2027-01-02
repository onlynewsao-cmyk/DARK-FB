import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Shield, FileText, Calendar, MessageSquare, BarChart3, Video, Film, Trophy,
  Users, Settings, HelpCircle, ArrowRight, Zap
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import DashboardPage from './DashboardPage';

const actions = [
  { to: '/posts', icon: FileText, title: 'Publicações', text: 'Crie, edite e gerencie suas publicações.' },
  { to: '/scheduled', icon: Calendar, title: 'Agendados', text: 'Organize o que será publicado e quando.' },
  { to: '/messages', icon: MessageSquare, title: 'Mensagens', text: 'Acompanhe conversas e notificações.' },
  { to: '/analytics', icon: BarChart3, title: 'Análises', text: 'Veja resultados e métricas de Engagement.' },
  { to: '/videos', icon: Video, title: 'Gerador de vídeos', text: 'Crie narração, cenas e baixe o MP4.' },
  { to: '/clipmaster', icon: Film, title: 'ClipMaster AI', text: 'Transforme vídeos em shorts virais com IA.' },
  { to: '/football', icon: Trophy, title: 'Futebol PRO', text: 'Conteúdos profissionais de futebol para redes sociais.' },
  { to: '/accounts', icon: Users, title: 'Contas', text: 'Gerencie as contas conectadas.' },
  { to: '/settings', icon: Settings, title: 'Configurações', text: 'Ajuste preferências e integrações.' },
  { to: '/help', icon: HelpCircle, title: 'Ajuda', text: 'Guias rápidos da Central Dark.' }
];

function CentralDarkPage() {
  const { user } = useAuth();
  const firstName = user?.name?.split(' ')[0] || 'visitante';

  return (
    <div className="page central-dark-page">
      <motion.section
        className="central-hero"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
      >
        <div className="central-hero-copy">
          <span className="central-eyebrow"><Shield size={16} /> CENTRAL DARK</span>
          <h1>Olá, {firstName}. Tudo em um só lugar.</h1>
          <p>Sua central de funções, publicações, mensagens, análises e vídeo em uma interface única.</p>
          <div className="central-hero-actions">
            <Link to="/posts/create" className="central-button primary">
              <Zap size={18} /> Nova publicação
            </Link>
            <Link to="/videos" className="central-button secondary">
              <Video size={18} /> Gerar vídeo
            </Link>
          </div>
        </div>
        <div className="central-hero-badge">
          <Shield size={42} />
          <strong>Central Dark</strong>
          <span>Dashboard unificado</span>
        </div>
      </motion.section>

      <section className="central-section">
        <div className="central-section-header">
          <h2>Acessos rápidos</h2>
          <p>Escolha uma aba para continuar.</p>
        </div>
        <div className="central-grid">
          {actions.map((action) => (
            <motion.div key={action.to} whileHover={{ y: -4 }}>
              <Link to={action.to} className="central-card">
                <div className="central-card-icon"><action.icon size={22} /></div>
                <div>
                  <h3>{action.title}</h3>
                  <p>{action.text}</p>
                </div>
                <ArrowRight size={18} className="central-card-arrow" />
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="central-section">
        <div className="central-section-header">
          <h2>Visão geral em tempo real</h2>
          <p>As funções originais do painel — estatísticas, gráficos, atividade recente e páginas do Facebook — integradas na Central Dark.</p>
        </div>
        <DashboardPage />
      </section>

      <section className="central-panel">
        <div>
          <h2>Central Dark</h2>
          <p>Uma interface escura, organizada e criada para você alternar entre as funções sem perder o contexto.</p>
        </div>
        <div className="central-tags">
          <span>Dashboard</span>
          <span>Publicações</span>
          <span>Mensagens</span>
          <span>Vídeos</span>
          <span>ClipMaster AI</span>
          <span>Futebol PRO</span>
          <span>Análises</span>
        </div>
      </section>
    </div>
  );
}

export default CentralDarkPage;
