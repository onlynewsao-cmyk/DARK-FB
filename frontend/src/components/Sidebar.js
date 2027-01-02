import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { Home, FileText, Calendar, MessageSquare, BarChart3, Settings, LogOut, Facebook, Users, Shield, Video, Film, Trophy, HelpCircle } from 'lucide-react';

const sidebarItems = [
  { path: '/dashboard', icon: Home, label: 'Central' },
  { path: '/posts', icon: FileText, label: 'Publicações' },
  { path: '/scheduled', icon: Calendar, label: 'Agendados' },
  { path: '/messages', icon: MessageSquare, label: 'Mensagens' },
  { path: '/analytics', icon: BarChart3, label: 'Análises' },
  { path: '/videos', icon: Video, label: 'Gerador de vídeos' },
  { path: '/clipmaster', icon: Film, label: 'ClipMaster AI' },
  { path: '/football', icon: Trophy, label: 'Futebol PRO' },
  { path: '/accounts', icon: Users, label: 'Contas' },
  { path: '/settings', icon: Settings, label: 'Configurações' },
  { path: '/help', icon: HelpCircle, label: 'Ajuda' },
];

const adminItems = [
  { path: '/connect-facebook', icon: Facebook, label: 'Conectar Facebook' },
];

function Sidebar({ open = false, onClose = () => {} }) {
  const { user, logout } = useAuth();
  const location = useLocation();

  const isActive = (path) => location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <>
    {open && <div className="sidebar-backdrop" onClick={onClose} />}
    <aside className={`sidebar${open ? ' open' : ''}`}>
      <div className="sidebar-header">
        <motion.div
          className="logo"
          whileHover={{ scale: 1.05 }}
        >
          <Shield size={24} color="#a78bfa" />
          <span>Central Dark</span>
        </motion.div>
      </div>

      <nav className="sidebar-nav">
        <ul>
          {sidebarItems.map((item) => (
            <motion.li key={item.path} whileHover={{ scale: 1.02 }}>
              <NavLink
                to={item.path}
                className={`nav-link ${isActive(item.path) ? 'active' : ''}`}
                onClick={onClose}
              >
                <item.icon size={20} />
                <span>{item.label}</span>
              </NavLink>
            </motion.li>
          ))}
        </ul>

        {user?.role === 'admin' && (
          <div className="sidebar-section">
            <h4>Admin</h4>
            <ul>
              {adminItems.map((item) => (
                <motion.li key={item.path} whileHover={{ scale: 1.02 }}>
                  <NavLink
                    to={item.path}
                    className={`nav-link ${isActive(item.path) ? 'active' : ''}`}
                    onClick={onClose}
                  >
                    <item.icon size={20} />
                    <span>{item.label}</span>
                  </NavLink>
                </motion.li>
              ))}
            </ul>
          </div>
        )}
      </nav>

      <div className="sidebar-footer">
        <div className="user-info">
          <div className="user-avatar">
            {user?.name?.charAt(0).toUpperCase()}
          </div>
          <div className="user-details">
            <span className="user-name">{user?.name}</span>
            <span className="user-email">{user?.email}</span>
          </div>
        </div>
        
        <motion.button
          className="logout-btn"
          onClick={logout}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          <LogOut size={18} />
          <span>Sair</span>
        </motion.button>
      </div>
    </aside>
    </>
  );
}

export default Sidebar;
