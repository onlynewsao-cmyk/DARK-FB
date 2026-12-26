import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BarChart3, Download, AlertTriangle, TrendingUp, MessageSquare, FileText } from 'lucide-react';
import axios from 'axios';
import { Bar, Line } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, Title, Tooltip, Legend } from 'chart.js';
import toast from 'react-hot-toast';

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Title, Tooltip, Legend);

function AnalyticsPage() {
  const [overview, setOverview] = useState(null);
  const [postStats, setPostStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAll = async () => {
    try {
      setLoading(true);
      const [ov, ps] = await Promise.all([
        axios.get('/analytics/overview?days=30'),
        axios.get('/analytics/posts').catch(() => ({ data: {} }))
      ]);
      setOverview(ov.data);
      setPostStats(ps.data);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao carregar análises');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const exportCsv = async () => {
    try {
      const res = await axios.get('/analytics/export', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'analises-central-dark.csv';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Exportado!');
    } catch (err) {
      toast.error('Erro ao exportar');
    }
  };

  if (loading) {
    return (
      <div className="loading-screen">
        <motion.div className="loading-spinner" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} />
        <p>A carregar análises...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="error-screen">
        <AlertTriangle size={48} color="#ef4444" />
        <h3>Erro</h3>
        <p>{error}</p>
        <button className="btn btn-primary" onClick={fetchAll}>Tentar novamente</button>
      </div>
    );
  }

  const daily = overview?.daily || [];
  const engagementData = {
    labels: daily.map(d => (d.date || '').slice(5, 10)),
    datasets: [{
      label: 'Engajamento',
      data: daily.map(d => d.engagement || 0),
      borderColor: '#1877f2',
      backgroundColor: 'rgba(24,119,242,0.15)',
      tension: 0.4,
      fill: true
    }]
  };

  const barData = {
    labels: ['Publicações', 'Mensagens', 'Respostas', 'Novos likes', 'Comentários', 'Shares'],
    datasets: [{
      label: 'Totais (30 dias)',
      data: [
        overview?.metrics?.postsPublished || 0,
        overview?.metrics?.messagesReceived || 0,
        overview?.metrics?.messagesReplied || 0,
        overview?.metrics?.newLikes || 0,
        overview?.metrics?.comments || 0,
        overview?.metrics?.shares || 0
      ],
      backgroundColor: ['#1877f2', '#4ade80', '#fbbf24', '#f472b6', '#a78bfa', '#38bdf8'],
      borderWidth: 0
    }]
  };

  const cards = [
    { icon: TrendingUp, label: 'Alcance', value: overview?.metrics?.reach ?? '—' },
    { icon: FileText, label: 'Publicações', value: overview?.metrics?.postsPublished ?? 0 },
    { icon: MessageSquare, label: 'Mensagens', value: overview?.metrics?.messagesReceived ?? 0 },
    { icon: BarChart3, label: 'Impressões', value: overview?.metrics?.impressions ?? '—' }
  ];

  return (
    <div className="page analytics-page">
      <div className="page-header">
        <div className="page-info">
          <h1 className="page-title">Análises</h1>
          <p>Desempenho das tuas páginas nos últimos 30 dias</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={exportCsv}><Download size={16} /> Exportar CSV</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 16 }}>
        {cards.map((c, i) => (
          <motion.div key={i} className="page-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 18 }}>
            <c.icon size={26} color="#1877f2" />
            <div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{c.value}</div>
              <small style={{ opacity: 0.65 }}>{c.label}</small>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="charts-row">
        <div className="chart-card">
          <h3>Engajamento diário</h3>
          <div className="chart-container">
            <Line data={engagementData} options={{ responsive: true, maintainAspectRatio: false }} />
          </div>
        </div>
        <div className="chart-card">
          <h3>Totais por métrica</h3>
          <div className="chart-container">
            <Bar data={barData} options={{ responsive: true, maintainAspectRatio: false }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default AnalyticsPage;
