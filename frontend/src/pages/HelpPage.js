import React from 'react';
import { Link } from 'react-router-dom';
import { HelpCircle, Video, Settings, FileText, Shield } from 'lucide-react';

function HelpPage() {
  return (
    <div className="page help-page">
      <div className="page-header">
        <div className="page-title">
          <h1><HelpCircle size={28} /> Ajuda — Central Dark</h1>
          <p>Guias rápidos para usar as funções da central.</p>
        </div>
      </div>

      <div className="help-grid">
        <section className="help-card">
          <Shield size={24} />
          <h2>Começando</h2>
          <p>Use a aba <Link to="/dashboard">Central</Link> para acessar todas as funções em um só lugar.</p>
        </section>
        <section className="help-card">
          <FileText size={24} />
          <h2>Publicações</h2>
          <p>Crie uma nova publicação em <Link to="/posts/create">Publicações</Link> e organize os agendamentos.</p>
        </section>
        <section className="help-card">
          <Video size={24} />
          <h2>Gerador de vídeos</h2>
          <p>Na aba <Link to="/videos">Gerador de vídeos</Link>, cole o roteiro, escolha a voz e baixe o MP4.</p>
        </section>
        <section className="help-card">
          <Settings size={24} />
          <h2>Integrações</h2>
          <p>As chaves de APIs externas devem ficar no backend, em variáveis de ambiente, nunca no frontend.</p>
        </section>
      </div>

      <section className="central-panel">
        <h2>Precisa de mais ajuda?</h2>
        <p>Revise as configurações da conta ou volte para a <Link to="/dashboard">Central Dark</Link>.</p>
      </section>
    </div>
  );
}

export default HelpPage;
