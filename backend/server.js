require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const axios = require('axios');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const passport = require('passport');
const http = require('http');
const socketIo = require('socket.io');
const winston = require('winston');
const path = require('path');
const fs = require('fs');
const { createLimiters, antiBanMiddleware } = require('./config/rateLimiter');

// N-m11: NUNCA deixar uma rejection/exception solta derrubar o dashboard inteiro
// (o bot do jogo tem N evaluate/await — uma rejection por apanhar matava o processo
//  e a instância ficava sem responder no LB)
process.on('unhandledRejection', (r) => {
  try { console.error('[unhandledRejection]', (r && r.stack) || r); } catch (e) {}
});
process.on('uncaughtException', (e) => {
  try { console.error('[uncaughtException]', (e && e.stack) || e); } catch (err) {}
});

// N-m13: anti-CRASH-LOOP — quando o OOM mata o Node, os chromiums do Playwright ficam
// órfãos a comer RAM e o restart volta a morrer. À arranque: mata só os >15min
// (os ciclos activos vivem <10min — ficam a salvo).
const { execFile, spawn } = require('child_process');
const limparChromiumOrfaos = () => {
  try {
    execFile('bash', ['-c', "ps -eo pid,etimes,cmd 2>/dev/null | grep 'headless[_]shell' | awk '$2 > 900 {print $1}' | xargs -r kill -9"], () => {});
  } catch (e) {}
};
limparChromiumOrfaos();
setInterval(limparChromiumOrfaos, 10 * 60 * 1000);

// Initialize Express app
const app = express();
// Northflank/any reverse proxy: honra o primeiro X-Forwarded-For — sem isto,
// o express-rate-limit lança ValidationError em cada pedido /api/
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',') || "http://localhost:3000",
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Load passport configuration
require('./config/passport');

// Configure Winston logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ]
});

// Add file transport if enabled
if (process.env.LOG_FILES_ENABLED === 'true') {
  logger.add(new winston.transports.File({ 
    filename: 'logs/error.log', 
    level: 'error' 
  }));
  logger.add(new winston.transports.File({ 
    filename: 'logs/combined.log' 
  }));
}

// Initialize rate limiters
let limiters = {};
createLimiters().then((createdLimiters) => {
  limiters = createdLimiters;
  logger.info('Rate limiters initialized');
}).catch(err => {
  logger.error('Error initializing rate limiters:', err);
});

// Session configuration
const sessionConfig = {
  secret: process.env.SESSION_SECRET || 'your-session-secret',
  name: process.env.SESSION_COOKIE_NAME || 'dark-fb-session',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: parseInt(process.env.SESSION_COOKIE_MAX_AGE) || 86400000,
    sameSite: 'lax'
  }
};

// Apply session middleware
app.use(session(sessionConfig));

// Initialize Passport
app.use(passport.initialize());
app.use(passport.session());

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN?.split(',') || "http://localhost:3000",
  methods: process.env.CORS_METHODS?.split(',') || ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  credentials: process.env.CORS_CREDENTIALS === 'true'
}));
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Morgan logging
app.use(morgan('combined', { 
  stream: { 
    write: (message) => logger.info(message.trim()) 
  } 
}));

// Static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Database connection
const connectDB = async () => {
  try {
    const options = {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    };
    
    if (process.env.NODE_ENV === 'production') {
      options.retryWrites = true;
      options.w = 'majority';
    }
    
    await mongoose.connect(process.env.MONGODB_URI, options);
    logger.info('MongoDB connected successfully');
    
    // Connection events
    mongoose.connection.on('error', (err) => {
      logger.error('MongoDB connection error:', err);
    });
    
    mongoose.connection.on('disconnected', () => {
      logger.warn('MongoDB disconnected');
    });
    
    mongoose.connection.on('reconnected', () => {
      logger.info('MongoDB reconnected');
    });
  } catch (error) {
    logger.error('MongoDB connection error:', error);
    logger.warn('Retrying MongoDB connection in 5 seconds...');
    setTimeout(connectDB, 5000);
  }
};

// Socket.io connection
io.on('connection', (socket) => {
  logger.info(`New socket connection: ${socket.id}`);
  
  socket.on('disconnect', () => {
    logger.info(`Socket disconnected: ${socket.id}`);
  });
  
  socket.on('join-room', (room) => {
    socket.join(room);
    logger.info(`Socket ${socket.id} joined room: ${room}`);
  });
  
  socket.on('leave-room', (room) => {
    socket.leave(room);
    logger.info(`Socket ${socket.id} left room: ${room}`);
  });
});

// Attach io to request
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Import routes
const authRoutes = require('./routes/authRoutes');
const jwt = require('jsonwebtoken');
const gameRoutes = require('./routes/gameRoutes');
const facebookRoutes = require('./routes/facebookRoutes');
const facebookAccountRoutes = require('./routes/facebookAccountRoutes');
const postRoutes = require('./routes/postRoutes');
const messageRoutes = require('./routes/messageRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const scheduledRoutes = require('./routes/scheduledRoutes');

// Apply rate limiting to API routes
app.use('/api/', (req, res, next) => {
  // Skip rate limiting for health check and video status polling (the local
  // generator is polled every ~1.5s while rendering)
  if (req.path === '/health' || req.path === '/' || req.path.startsWith('/video')) {
    return next();
  }
  
  // Apply general rate limiting
  if (limiters.generalApi) {
    return limiters.generalApi(req, res, next);
  }
  
  next();
});

// Routes
app.use('/api/game', gameRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/facebook', facebookRoutes);
app.use('/api/facebook-accounts', facebookAccountRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/scheduled', scheduledRoutes);

// Gerador de vídeos Central Dark — serviço Python local + API externa opcional
// Verificação leve de JWT (sem escrita na BD) — usada no polling de estado do vídeo
const requireToken = (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : req.cookies?.token;
  if (!token) {
    return res.status(401).json({ error: 'Not authorized, no token provided' });
  }
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Not authorized, token failed' });
  }
};

const VIDEO_PORT = parseInt(process.env.VIDEO_PORT || '5001', 10);
let videoProcess = null;
let videoIntentionalStop = false;
let videoRestartTimer = null;
let videoRestartCount = 0;
const VIDEO_MAX_RESTARTS = 20;

const startVideoGenerator = () => {
  if (process.env.VIDEO_GENERATOR_ENABLED === 'false') return;
  if (videoIntentionalStop) return;
  if (videoRestartTimer) { clearTimeout(videoRestartTimer); videoRestartTimer = null; }
  const script = path.join(__dirname, '..', 'video_site', 'app.py');
  if (!fs.existsSync(script)) {
    logger.warn('Gerador de vídeo não encontrado; aba local ficará indisponível.');
    return;
  }
  try {
    videoProcess = spawn(process.env.PYTHON_BIN || 'python3', [script], {
      env: {
        ...process.env,
        PORT: String(VIDEO_PORT),
        VIDEO_URL_PREFIX: '/api/video/videos'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    videoProcess.stdout.on('data', (data) => logger.info(`[video] ${data.toString().trim()}`));
    videoProcess.stderr.on('data', (data) => logger.error(`[video] ${data.toString().trim()}`));
    videoProcess.on('error', (err) => logger.error(`[video] ${err.message}`));
    videoProcess.on('exit', (code) => {
      videoProcess = null;
      if (videoIntentionalStop) return;
      if (videoRestartCount >= VIDEO_MAX_RESTARTS) {
        logger.error('[video] limite de restarts atingido — mantém desligado');
        return;
      }
      videoRestartCount++;
      logger.warn(`[video] processo encerrado (código ${code}) — a reiniciar em 5s (tentativa ${videoRestartCount})`);
      videoRestartTimer = setTimeout(() => { videoRestartTimer = null; startVideoGenerator(); }, 5000);
    });
  } catch (err) {
    logger.error(`[video] falha ao iniciar: ${err.message}`);
    if (!videoIntentionalStop) {
      videoRestartTimer = setTimeout(() => { videoRestartTimer = null; startVideoGenerator(); }, 5000);
    }
  }
};

const stopVideoGenerator = () => {
  videoIntentionalStop = true;
  if (videoRestartTimer) { clearTimeout(videoRestartTimer); videoRestartTimer = null; }
  if (videoProcess && !videoProcess.killed) videoProcess.kill('SIGTERM');
};

app.get('/api/video/external/status', requireToken, (req, res) => {
  res.json({ configured: Boolean(process.env.VIDEO_API_URL && process.env.VIDEO_API_KEY) });
});

app.post('/api/video/external/generate', requireToken, async (req, res) => {
  if (!process.env.VIDEO_API_URL || !process.env.VIDEO_API_KEY) {
    return res.status(503).json({ error: 'API externa não configurada no servidor.' });
  }
  try {
    const response = await axios.post(process.env.VIDEO_API_URL, req.body || {}, {
      headers: {
        Authorization: `Bearer ${process.env.VIDEO_API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: parseInt(process.env.VIDEO_API_TIMEOUT_MS || '120000', 10)
    });
    res.json(response.data);
  } catch (error) {
    logger.error(`[video external] ${error.message}`);
    res.status(error.response?.status || 502).json({
      error: 'Falha na API externa de vídeo',
      details: error.response?.data || error.message
    });
  }
});

const proxyToVideoGenerator = (req, res) => {
  if (!videoProcess || videoProcess.killed || videoProcess.exitCode !== null) {
    return res.status(503).json({ error: 'Gerador local indisponível.' });
  }
  const suffix = req.originalUrl.replace(/^\/api\/video/, '') || '/';
  const contentType = String(req.headers['content-type'] || '');

  // Multipart (upload de ficheiros) — transmitir o stream cru, sem reparse
  if (contentType.startsWith('multipart/form-data')) {
    const proxyReq = http.request({
      hostname: '127.0.0.1',
      port: VIDEO_PORT,
      path: suffix,
      method: req.method,
      headers: {
        host: `127.0.0.1:${VIDEO_PORT}`,
        'content-type': contentType,
        ...(req.headers['content-length'] ? { 'content-length': req.headers['content-length'] } : {})
      }
    }, (proxyRes) => {
      res.status(proxyRes.statusCode || 502);
      ['content-type', 'content-length', 'cache-control'].forEach((header) => {
        if (proxyRes.headers[header]) res.setHeader(header, proxyRes.headers[header]);
      });
      proxyRes.pipe(res);
    });
    proxyReq.on('error', (err) => {
      logger.error(`[video proxy] ${err.message}`);
      if (!res.headersSent) res.status(503).json({ error: 'Gerador local indisponível.' });
    });
    req.pipe(proxyReq);
    return;
  }

  const body = req.method === 'POST' && req.body ? JSON.stringify(req.body) : null;
  const headers = { host: `127.0.0.1:${VIDEO_PORT}` };
  if (body) {
    headers['content-type'] = 'application/json';
    headers['content-length'] = Buffer.byteLength(body);
  }
  const proxyReq = http.request({
    hostname: '127.0.0.1',
    port: VIDEO_PORT,
    path: suffix,
    method: req.method,
    headers
  }, (proxyRes) => {
    res.status(proxyRes.statusCode || 502);
    ['content-type', 'content-length', 'accept-ranges', 'cache-control'].forEach((header) => {
      if (proxyRes.headers[header]) res.setHeader(header, proxyRes.headers[header]);
    });
    proxyRes.pipe(res);
  });
  proxyReq.on('error', (err) => {
    logger.error(`[video proxy] ${err.message}`);
    if (!res.headersSent) res.status(503).json({ error: 'Gerador local indisponível.' });
  });
  if (body) proxyReq.write(body);
  proxyReq.end();
};

// Ficheiros MP4 gerados ficam públicos por caminho imprevisível (o <video> do
// navegador não envia o header Authorization); geração/estado exigem token.
app.use('/api/video', (req, res) => {
  const isPublicMedia = req.method === 'GET' && /^\/videos\/[A-Za-z0-9_]+\.(mp4|srt|png|mp3)$/.test(req.path);
  if (isPublicMedia) {
    return proxyToVideoGenerator(req, res);
  }
  return requireToken(req, res, () => proxyToVideoGenerator(req, res));
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    service: 'central-dark-api',
    version: '2.0.0',
    features: {
      multiAuth: process.env.MULTI_PROVIDER_AUTH === 'true',
      antiBan: process.env.ANTI_BAN_ENABLED === 'true',
      realtime: process.env.REALTIME_NOTIFICATIONS === 'true',
      analytics: process.env.ANALYTICS_ENABLED === 'true',
      scheduling: process.env.SCHEDULED_POSTS === 'true',
      facebookOAuth: !!process.env.FACEBOOK_APP_ID
    },
    imageProviders: {
      // Boleanos — sem segredos. O que está configurado vs o que foi verificado.
      northflankGpu: !!process.env.GPU_WORKER_URL,
      cloudflareWorkersAi: !!(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN),
      pollinations: true
    }
  });
});

// API Documentation endpoint (Swagger)
const swaggerUi = require('swagger-ui-express');
const swaggerJsdoc = require('swagger-jsdoc');

// ===== CLIPMASTER AI PROXY =====
const CLIPMASTER_PORT = process.env.CLIPMASTER_PORT || 8000;
const CLIPMASTER_HOST = process.env.CLIPMASTER_HOST || '127.0.0.1';

const proxyToClipmaster = (req, res) => {
  const suffix = req.originalUrl.replace(/^\/api\/clipmaster/, '') || '/';
  const contentType = String(req.headers['content-type'] || '');
  
  const proxyReq = http.request({
    hostname: CLIPMASTER_HOST,
    port: CLIPMASTER_PORT,
    path: suffix,
    method: req.method,
    headers: {
      host: `${CLIPMASTER_HOST}:${CLIPMASTER_PORT}`,
      ...(contentType ? { 'content-type': contentType } : {}),
      ...(req.headers['content-length'] ? { 'content-length': req.headers['content-length'] } : {})
    }
  }, (proxyRes) => {
    res.status(proxyRes.statusCode || 502);
    ['content-type', 'content-length', 'cache-control'].forEach((header) => {
      if (proxyRes.headers[header]) res.setHeader(header, proxyRes.headers[header]);
    });
    proxyRes.pipe(res);
  });
  
  proxyReq.on('error', (err) => {
    logger.error(`[clipmaster proxy] ${err.message}`);
    if (!res.headersSent) res.status(503).json({ error: 'ClipMaster AI indisponível. Certifique-se de que o serviço Python está rodando na porta ' + CLIPMASTER_PORT });
  });
  
  if (req.method === 'POST' && req.body) {
    proxyReq.write(JSON.stringify(req.body));
  }
  proxyReq.end();
};

// Rota ClipMaster - sem auth para arquivos estáticos (vídeos, thumbnails)
app.use('/api/clipmaster', (req, res) => {
  const isPublicMedia = req.method === 'GET' && /^\/static\/(videos|thumbnails)\//.test(req.path);
  if (isPublicMedia) {
    return proxyToClipmaster(req, res);
  }
  return proxyToClipmaster(req, res);
});

const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Central Dark API',
      version: '2.0.0',
      description: 'Professional Facebook Bot API with Anti-Ban Protection, Multi-Provider Authentication, and Advanced Features',
      contact: {
        name: 'onlynewsao-cmyk',
        url: 'https://github.com/onlynewsao-cmyk/DARK-FB'
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT'
      }
    },
    servers: [
      {
        url: `http://localhost:${process.env.PORT || 5000}`,
        description: 'Local development server'
      },
      {
        url: process.env.RENDER_URL || 'https://dark-fb-api.onrender.com',
        description: 'Production server'
      }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      }
    },
    security: [
      {
        bearerAuth: []
      }
    ]
  },
  apis: ['./routes/*.js', './models/*.js'],
};

const specs = swaggerJsdoc(swaggerOptions);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Central Dark API Documentation'
}));

// Error handling middleware
app.use((err, req, res, next) => {
  logger.error(err.stack);
  
  // Handle JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ 
      error: 'Invalid token. Please log in again.'
    });
  }
  
  // Handle token expiration
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({ 
      error: 'Token expired. Please log in again.'
    });
  }
  
  // Handle validation errors
  if (err.name === 'ValidationError') {
    return res.status(400).json({ 
      error: 'Validation error',
      details: err.message
    });
  }
  
  res.status(500).json({ 
    error: 'Something went wrong!',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// Serve frontend build (SPA) — DARK-FB dashboard
const frontendBuild = path.join(__dirname, '..', 'frontend', 'build');
app.use(express.static(frontendBuild));
app.get('*', (req, res, next) => {
  const p = req.path;
  if (p.startsWith('/api') || p.startsWith('/socket.io') || p.startsWith('/uploads') || p.startsWith('/api-docs')) {
    return next();
  }
  res.sendFile(path.join(frontendBuild, 'index.html'), (err) => {
    if (err) next();
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ 
    error: 'Route not found',
    message: `Cannot ${req.method} ${req.path}`
  });
});

// Start server
startVideoGenerator();
const PORT = process.env.PORT || 5000;

server.listen(PORT, async () => {
  await connectDB();
  
  logger.info(`╔════════════════════════════════════════════════════════════╗`);
  logger.info(`║                                                           ║`);
  logger.info(`║          🚀 Central Dark API Server Running 🚀           ║`);
  logger.info(`║                                                           ║`);
  logger.info(`║   📍 Local:    http://localhost:${PORT}                   ║`);
  logger.info(`║   📖 Docs:     http://localhost:${PORT}/api-docs          ║`);
  logger.info(`║   ❤️  Health:  http://localhost:${PORT}/api/health         ║`);
  logger.info(`║                                                           ║`);
  logger.info(`║   Environment: ${process.env.NODE_ENV || 'development'}                            ║`);
  logger.info(`║   Version:    2.0.0                                       ║`);
  logger.info(`║                                                           ║`);
  logger.info(`╚════════════════════════════════════════════════════════════╝`);
  
  // Log features
  logger.info('Features enabled:');
  logger.info(`  ✓ Multi-Provider Auth: ${process.env.MULTI_PROVIDER_AUTH === 'true'}`);
  logger.info(`  ✓ Anti-Ban Protection: ${process.env.ANTI_BAN_ENABLED === 'true'}`);
  logger.info(`  ✓ Real-time Notifications: ${process.env.REALTIME_NOTIFICATIONS === 'true'}`);
  logger.info(`  ✓ Analytics: ${process.env.ANALYTICS_ENABLED === 'true'}`);
  logger.info(`  ✓ Scheduled Posts: ${process.env.SCHEDULED_POSTS === 'true'}`);
});

// Estação do jogo (gamebot) — loop automático quando ativado
if (process.env.GAMEBOT_ENABLED === '1') {
  try {
    const { startLoop } = require('../gamebot/estacao');
    startLoop();
    logger.info('Gamebot station loop LIGADO (GAMEBOT_ENABLED=1)');
  } catch (e) {
    logger.error('Gamebot loop falhou ao arrancar:', e);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  stopVideoGenerator();
  
  // Close MongoDB connection
  await mongoose.connection.close();
  
  // Close server
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
  
  // Force shutdown after 10 seconds
  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received. Shutting down gracefully...');
  stopVideoGenerator();
  
  await mongoose.connection.close();
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
  
  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
});

// Unhandled promise rejections
process.on('unhandledRejection', (err) => {
  logger.error('Unhandled Rejection:', err);
});

// Uncaught exceptions
process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception:', err);
  process.exit(1);
});

module.exports = { app, server, io };
