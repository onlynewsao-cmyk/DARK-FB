import React, { createContext, useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate, useLocation } from 'react-router-dom';
import { useCookies } from 'react-cookie';
import toast from 'react-hot-toast';
import { useTheme } from './ThemeContext';

const AuthContext = createContext();

// URL base da API (igual ao axios): relativa em produção, localhost em dev
const API_BASE = process.env.REACT_APP_API_URL || (process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:5000/api');

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [theme, setTheme] = useState('system');
  const [cookies, setCookie, removeCookie] = useCookies(['token', 'refreshToken']);
  const navigate = useNavigate();
  const location = useLocation();
  const { setTheme: applyCssTheme } = useTheme();

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const token = cookies.token || localStorage.getItem('token');
        if (!token) {
          setLoading(false);
          return;
        }
        
        // Verify token
        const response = await axios.get('/auth/me', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        
        setUser(response.data);
        setError(null);
        
        // Set theme from user settings (e aplica no documento via ThemeContext)
        if (response.data.settings?.theme) {
          setTheme(response.data.settings.theme);
          applyCssTheme(response.data.settings.theme);
        }
      } catch (err) {
        console.error('Auth check failed:', err);
        removeCookie('token', { path: '/' });
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        setError(err.response?.data?.error || 'Falha na autenticação');
      } finally {
        setLoading(false);
      }
    };
    
    checkAuth();
  }, [navigate, cookies.token]);

  // Check for OAuth callback in URL
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = params.get('token');
    
    if (token && !user) {
      localStorage.setItem('token', token);
      setCookie('token', token, { path: '/', maxAge: 30 * 24 * 60 * 60 });
      navigate('/dashboard');
    }
  }, [location.search, user, navigate, setCookie]);

  const login = async (email, password) => {
    try {
      setLoading(true);
      const response = await axios.post('/auth/login', { email, password });
      
      localStorage.setItem('token', response.data.token);
      setCookie('token', response.data.token, { 
        path: '/', 
        maxAge: 30 * 24 * 60 * 60,
        httpOnly: false
      });
      
      setUser(response.data.user);
      setError(null);
      
      toast.success(`Bem-vindo, ${response.data.user.name}!`);
      navigate('/dashboard');
      
      return response.data;
    } catch (err) {
      const errorMessage = err.response?.data?.error || 'Falha no início de sessão';
      setError(errorMessage);
      toast.error(errorMessage);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    window.location.href = `${API_BASE}/auth/google`;
  };

  const loginWithFacebook = async () => {
    window.location.href = `${API_BASE}/auth/facebook`;
  };

  const loginWithGitHub = async () => {
    window.location.href = `${API_BASE}/auth/github`;
  };

  const register = async (name, email, password, role = 'user') => {
    try {
      setLoading(true);
      const response = await axios.post('/auth/register', { name, email, password, role });
      
      localStorage.setItem('token', response.data.token);
      setCookie('token', response.data.token, { 
        path: '/', 
        maxAge: 30 * 24 * 60 * 60,
        httpOnly: false
      });
      
      setUser(response.data.user);
      setError(null);
      
      toast.success('Conta criada com sucesso!');
      navigate('/dashboard');
      
      return response.data;
    } catch (err) {
      const errorMessage = err.response?.data?.error || 'Falha ao criar a conta';
      setError(errorMessage);
      toast.error(errorMessage);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await axios.post('/auth/logout');
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      removeCookie('token', { path: '/' });
      localStorage.removeItem('token');
      localStorage.removeItem('refreshToken');
      setUser(null);
      setError(null);
      toast.success('Sessão terminada');
      navigate('/login');
    }
  };

  const refreshToken = async () => {
    try {
      const response = await axios.post('/auth/refresh');
      localStorage.setItem('token', response.data.token);
      setCookie('token', response.data.token, { 
        path: '/', 
        maxAge: 30 * 24 * 60 * 60,
        httpOnly: false
      });
      return response.data.token;
    } catch (err) {
      console.error('Token refresh failed:', err);
      removeCookie('token', { path: '/' });
      localStorage.removeItem('token');
      localStorage.removeItem('refreshToken');
      setUser(null);
      navigate('/login');
      throw err;
    }
  };

  const updateUser = (updatedUser) => {
    setUser(updatedUser);
  };

  const updateTheme = (newTheme) => {
    setTheme(newTheme);
    applyCssTheme(newTheme); // aplica no <html> via ThemeContext
    localStorage.setItem('theme', newTheme);

    // Update user settings if logged in
    if (user) {
      axios.put('/auth/settings', {
        settings: { theme: newTheme }
      }).catch(err => console.error('Erro ao actualizar o tema:', err));
    }
  };

  // Load theme from localStorage
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
      setTheme(savedTheme);
    }
  }, []);

  const value = {
    user,
    loading,
    error,
    theme,
    login,
    loginWithGoogle,
    loginWithFacebook,
    loginWithGitHub,
    register,
    logout,
    refreshToken,
    updateUser,
    updateTheme,
    isAuthenticated: !!user
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

export { AuthContext };
