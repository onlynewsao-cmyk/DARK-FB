import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { io } from 'socket.io-client';
import { Toaster } from 'react-hot-toast';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import { useCookies } from 'react-cookie';

// Pages
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import CentralDarkPage from './pages/CentralDarkPage';
import PostsPage from './pages/PostsPage';
import CreatePostPage from './pages/CreatePostPage';
import ScheduledPostsPage from './pages/ScheduledPostsPage';
import MessagesPage from './pages/MessagesPage';
import AnalyticsPage from './pages/AnalyticsPage';
import SettingsPage from './pages/SettingsPage';
import FacebookConnectPage from './pages/FacebookConnectPage';
import ConversationPage from './pages/ConversationPage';
import PostDetailPage from './pages/PostDetailPage';
import AuthCallbackPage from './pages/AuthCallbackPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import AccountsPage from './pages/AccountsPage';
import VideoGeneratorPage from './pages/VideoGeneratorPage';
import ClipMasterPage from './pages/ClipMasterPage';
import FootballContentPage from './pages/FootballContentPage';
import HelpPage from './pages/HelpPage';

// Components
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import PrivateRoute from './components/PrivateRoute';
import LoadingScreen from './components/LoadingScreen';

// Context
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ThemeProvider } from './context/ThemeContext';

// Styles
import './styles/App.css';
import './styles/Theme.css';
import './styles/CentralDark.css';

// Set axios base URL. O gerador local usa o proxy /api/video no mesmo origin,
// enquanto as rotas de API continuam em /api/*.
const apiUrl = process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:5000/api');
const videoApiUrl = process.env.REACT_APP_VIDEO_URL ||
  (process.env.NODE_ENV === 'production' ? '/api/video' : 'http://localhost:5000/api/video');
axios.defaults.baseURL = apiUrl;
axios.interceptors.request.use((config) => {
  if (typeof config.url === 'string' && config.url.startsWith('/video/')) {
    config.url = `${videoApiUrl}${config.url.slice('/video'.length)}`;
    config.baseURL = '';
  }
  return config;
});

// Add auth token to requests
axios.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

// Response interceptor for token refresh (cookie httpOnly refreshToken)
axios.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        // O cookie httpOnly 'refreshToken' é enviado automaticamente (mesmo origin)
        const response = await axios.post('/auth/refresh', {});
        const newToken = response.data.token;

        if (newToken) {
          localStorage.setItem('token', newToken); // guarda novo access token
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return axios(originalRequest);
        }
        throw new Error('Sem token novo');
      } catch (err) {
        // Refresh falhou → limpar e ir para o login
        localStorage.removeItem('token');
        window.location.href = '/login';
        return Promise.reject(err);
      }
    }

    return Promise.reject(error);
  }
);

function AppContent() {
  const { user, loading, theme } = useAuth();
  const [socket, setSocket] = useState(null);
  const [cookies] = useCookies(['token']);

  useEffect(() => {
    if (user && user._id) {
      // Connect to socket.io
      const newSocket = io(process.env.REACT_APP_SOCKET_URL || window.location.origin, {
        query: { userId: user._id },
        withCredentials: true,
        transports: ['websocket', 'polling']
      });
      setSocket(newSocket);
      
      return () => {
        newSocket.disconnect();
      };
    }
  }, [user]);

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <SocketProvider value={socket}>
      <div className={`app ${theme}`}>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 4000,
            style: {
              background: theme === 'dark' ? '#333' : '#fff',
              color: theme === 'dark' ? '#fff' : '#333',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
              borderRadius: '8px',
              padding: '12px 16px'
            },
            success: {
              iconTheme: {
                primary: '#4ade80',
                secondary: '#fff'
              }
            },
            error: {
              iconTheme: {
                primary: '#f87171',
                secondary: '#fff'
              }
            }
          }}
        />
        
        <AnimatePresence mode="wait">
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            
            {/* Protected routes */}
            <Route path="/" element={
              <PrivateRoute>
                <MainLayout />
              </PrivateRoute>
            }>
              <Route index element={<Navigate to="/dashboard" />} />
              <Route path="dashboard" element={<CentralDarkPage />} />
              <Route path="videos" element={<VideoGeneratorPage />} />
              <Route path="clipmaster" element={<ClipMasterPage />} />
              <Route path="football" element={<FootballContentPage />} />
              <Route path="help" element={<HelpPage />} />
              <Route path="accounts" element={<AccountsPage />} />
              <Route path="posts" element={<PostsPage />} />
              <Route path="posts/create" element={<CreatePostPage />} />
              <Route path="posts/:id" element={<PostDetailPage />} />
              <Route path="scheduled" element={<ScheduledPostsPage />} />
              <Route path="messages" element={<MessagesPage />} />
              <Route path="messages/:conversationId" element={<ConversationPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="connect-facebook" element={<FacebookConnectPage />} />
            </Route>
            
            {/* Fallback */}
            <Route path="*" element={<Navigate to="/dashboard" />} />
          </Routes>
        </AnimatePresence>
      </div>
    </SocketProvider>
  );
}

function MainLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="main-layout">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="main-content">
        <Navbar onMenu={() => setMenuOpen((o) => !o)} />
        <motion.div
          className="content-wrapper"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.3 }}
        >
          <Outlet />
        </motion.div>
      </div>
    </div>
  );
}

// Import Outlet from react-router-dom
import { Outlet } from 'react-router-dom';

function App() {
  // Router POR FORA: AuthProvider usa useNavigate/useLocation (precisa de contexto Router)
  return (
    <Router>
      <ThemeProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </ThemeProvider>
    </Router>
  );
}

export default App;
