const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const axios = require('axios');
const Redis = require('ioredis');
const { v4: uuidv4 } = require('uuid');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

const Room = require('./models/Room');
const User = require('./models/User');
const authRoutes = require('./auth');
const { resolveProvider } = require('./executors');
const { startWorker } = require('./worker');

dotenv.config();

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const corsOptions = {
  origin: allowedOrigins.length > 0 ? allowedOrigins : '*',
  methods: ['GET', 'POST'],
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '5mb' }));

const submitLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many code execution requests. Please wait a few minutes.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

const githubLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many GitHub API requests. Please slow down.' },
});

const apiLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Rate limit exceeded. Please try again shortly.' },
});

/* ============================
   Redis
============================ */

const redis = new Redis(process.env.REDIS_URL);
const sub = new Redis(process.env.REDIS_URL);

redis.on('error', err => {
  console.error('❌ Redis Error:', err);
});

sub.on('error', err => {
  console.error('❌ Redis Sub Error:', err);
});

/* ============================
   MongoDB
============================ */

mongoose
  .connect(process.env.MONGO_URL)
  .then(() => console.log('🍃 MongoDB Connected'))
  .catch(err => {
    console.error('❌ MongoDB Error:', err);
    process.exit(1);
  });

/* ============================
   HTTP + Socket.io
============================ */

const server = http.createServer(app);

const io = new Server(server, {
  cors: corsOptions,
});

/* ============================
   Socket State
============================ */

const userSocketMap = {};

function getAllConnectedClients(roomId) {
  return Array.from(io.sockets.adapter.rooms.get(roomId) || []).map(socketId => ({
    socketId,
    username: userSocketMap[socketId] || 'Anonymous',
  }));
}

/* ============================
   Socket.io Events
============================ */

io.on('connection', socket => {
  console.log(`🟢 Socket Connected: ${socket.id}`);

  socket.on('join_room', ({ roomId, username }) => {
    if (!roomId || !username) return;

    userSocketMap[socket.id] = username;
    socket.join(roomId);

    console.log(`✅ ${username} joined ${roomId}`);

    io.to(roomId).emit('joined', {
      clients: getAllConnectedClients(roomId),
      username,
      socketId: socket.id,
    });
  });

  /* ============================
     Realtime Code & Workspace Sync
  ============================ */

  socket.on('code_change', ({ roomId, code, filePath }) => {
    socket.to(roomId).emit('code_update', { code, filePath });
  });

  socket.on('language_change', ({ roomId, language }) => {
    socket.to(roomId).emit('language_update', language);
  });

  socket.on('file_select', ({ roomId, filePath }) => {
    socket.to(roomId).emit('file_selected', filePath);
  });

  socket.on('files_sync', ({ roomId, files, githubContext, activeFile }) => {
    socket.to(roomId).emit('files_updated', { files, githubContext, activeFile });
  });

  socket.on('cursor_change', ({ roomId, filePath, lineNumber, column, selection, username }) => {
    if (!roomId) return;
    socket.to(roomId).emit('cursor_update', {
      socketId: socket.id,
      username: username || userSocketMap[socket.id] || 'Anonymous',
      filePath,
      lineNumber,
      column,
      selection,
    });
  });

  /* ============================
     PR Review Comments
  ============================ */

  socket.on('add_review_comment', async ({ roomId, comment }) => {
    if (!roomId || !comment) return;
    io.to(roomId).emit('review_comment_added', comment);
    try {
      await Room.findOneAndUpdate(
        { roomId },
        { $push: { reviewComments: comment } },
        { upsert: true }
      );
    } catch (err) {
      console.error('Failed to persist review comment:', err);
    }
  });

  socket.on('toggle_review_comment', async ({ roomId, id, resolved }) => {
    if (!roomId || !id) return;
    io.to(roomId).emit('review_comment_toggled', { id, resolved });
    try {
      await Room.updateOne(
        { roomId, 'reviewComments.id': id },
        { $set: { 'reviewComments.$.resolved': resolved } }
      );
    } catch (err) {
      console.error('Failed to update review comment:', err);
    }
  });

  /* ============================
     Chat
  ============================ */

  socket.on('send_message', ({ roomId, message, username, time }) => {
    if (!roomId || !message || !username) return;
    if (!message.trim()) return;

    if (!socket.rooms.has(roomId)) {
      userSocketMap[socket.id] = username;
      socket.join(roomId);
    }

    io.to(roomId).emit('receive_message', {
      message,
      username,
      time,
    });
  });

  /* ============================
     Disconnect
  ============================ */

  socket.on('disconnecting', () => {
    for (const roomId of socket.rooms) {
      if (roomId === socket.id) continue;
      const remaining = getAllConnectedClients(roomId).filter(
        c => c.socketId !== socket.id
      );
      socket.in(roomId).emit('disconnected', {
        socketId: socket.id,
        username: userSocketMap[socket.id],
        clients: remaining,
      });
    }

    delete userSocketMap[socket.id];
  });
});

/* ============================
   Worker Result Listener
============================ */

sub.subscribe('job_results');

sub.on('message', (_, message) => {
  try {
    console.log('📥 Worker Result:', message);
    const parsed = JSON.parse(message);
    const { roomId, output, status, time, memory, provider } = parsed;

    io.to(roomId).emit('code_result', {
      output,
      status,
      time,
      memory,
      provider,
    });

    console.log(`📤 Sent result to room ${roomId}`);
  } catch (err) {
    console.error('❌ Result Parse Error:', err);
  }
});

/* ============================
   Helpers for GitHub Import/Export
============================ */

function inferLanguageFromPath(filePath = '') {
  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  const map = {
    py: 'python',
    js: 'javascript',
    jsx: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    cpp: 'cpp',
    cc: 'cpp',
    cxx: 'cpp',
    hpp: 'cpp',
    h: 'c',
    c: 'c',
    java: 'java',
    go: 'go',
    rs: 'rust',
    json: 'json',
    md: 'markdown',
    html: 'html',
    css: 'css',
    yml: 'yaml',
    yaml: 'yaml',
    sh: 'shell',
  };
  return map[ext] || 'plaintext';
}

function parseGitHubTarget(input = '') {
  const trimmed = input.trim().replace(/\.git$/, '');

  // PR URL: https://github.com/owner/repo/pull/123
  const prMatch = trimmed.match(/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/i);
  if (prMatch) {
    return { type: 'pr', owner: prMatch[1], repo: prMatch[2], prNumber: Number(prMatch[3]) };
  }

  // Repo tree URL: https://github.com/owner/repo/tree/branch
  const treeMatch = trimmed.match(/github\.com\/([^/]+)\/([^/]+)\/tree\/([^/]+)/i);
  if (treeMatch) {
    return { type: 'repo', owner: treeMatch[1], repo: treeMatch[2], branch: treeMatch[3] };
  }

  // Repo URL: https://github.com/owner/repo
  const repoUrlMatch = trimmed.match(/github\.com\/([^/]+)\/([^/]+)/i);
  if (repoUrlMatch) {
    return { type: 'repo', owner: repoUrlMatch[1], repo: repoUrlMatch[2] };
  }

  // Shorthand: owner/repo or owner/repo#123
  const shortPrMatch = trimmed.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)#(\d+)$/);
  if (shortPrMatch) {
    return {
      type: 'pr',
      owner: shortPrMatch[1],
      repo: shortPrMatch[2],
      prNumber: Number(shortPrMatch[3]),
    };
  }

  const shortRepoMatch = trimmed.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/);
  if (shortRepoMatch) {
    return { type: 'repo', owner: shortRepoMatch[1], repo: shortRepoMatch[2] };
  }

  return null;
}

function githubHeaders(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'CollaborativeCoder-App',
  };
  const resolvedToken = token || process.env.GITHUB_TOKEN;
  if (resolvedToken) {
    headers.Authorization = `Bearer ${resolvedToken}`;
  }
  return headers;
}

const TEXT_EXTENSIONS = new Set([
  'py', 'js', 'jsx', 'ts', 'tsx', 'cpp', 'cc', 'c', 'h', 'hpp', 'java',
  'go', 'rs', 'json', 'md', 'txt', 'yml', 'yaml', 'html', 'css', 'scss',
  'sh', 'env', 'toml', 'sql', 'rb', 'php',
]);

/* ============================
   Health
============================ */

app.get('/health', (_, res) => {
  res.json({
    status: 'ok',
    service: 'CollaborativeCoder API Running',
    executionProvider: resolveProvider() || 'unconfigured',
  });
});

/* ============================
   Submit Code
============================ */

app.post('/submit', submitLimiter, async (req, res) => {
  try {
    const { sourceCode, language, input, roomId } = req.body;

    if (!sourceCode || !language || !roomId) {
      return res.status(400).json({
        error: 'Missing fields',
      });
    }

    const job = {
      jobId: uuidv4(),
      sourceCode,
      language,
      input: input || '',
      roomId,
    };

    await redis.rpush('submission_queue', JSON.stringify(job));
    console.log(`📦 Queued Job ${job.jobId}`);

    res.status(202).json({
      success: true,
      jobId: job.jobId,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Submit failed' });
  }
});

/* ============================
   GitHub Import (Repo or PR)
============================ */

app.post('/github/import', githubLimiter, async (req, res) => {
  try {
    const { roomId, target, githubToken } = req.body;
    if (!roomId || !target) {
      return res.status(400).json({ error: 'roomId and target repository/PR URL are required' });
    }

    const parsed = parseGitHubTarget(target);
    if (!parsed) {
      return res.status(400).json({
        error: 'Invalid GitHub URL or slug. Use owner/repo, owner/repo#123, or a GitHub repo/PR URL.',
      });
    }

    const headers = githubHeaders(githubToken);
    let files = [];
    let githubContext = {
      owner: parsed.owner,
      repo: parsed.repo,
      branch: parsed.branch || 'main',
      importedAt: new Date(),
    };

    if (parsed.type === 'pr') {
      const [prRes, prFilesRes] = await Promise.all([
        axios.get(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}/pulls/${parsed.prNumber}`, {
          headers,
          timeout: 10000,
        }),
        axios.get(
          `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/pulls/${parsed.prNumber}/files?per_page=30`,
          { headers, timeout: 10000 }
        ),
      ]);

      const prData = prRes.data;
      githubContext = {
        ...githubContext,
        branch: prData.head?.ref || 'main',
        prNumber: parsed.prNumber,
        prTitle: prData.title,
        prUrl: prData.html_url,
      };

      const eligible = (prFilesRes.data || [])
        .filter(f => f.status !== 'removed' && f.changes < 2000)
        .slice(0, 20);

      files = await Promise.all(
        eligible.map(async f => {
          let content = '';
          try {
            if (f.raw_url) {
              const rawRes = await axios.get(f.raw_url, {
                headers: githubToken ? { Authorization: `Bearer ${githubToken}` } : {},
                responseType: 'text',
                transformResponse: [d => d],
                timeout: 10000,
              });
              content = typeof rawRes.data === 'string' ? rawRes.data : String(rawRes.data);
            }
          } catch {
            content = f.patch || '// Unable to fetch raw file content';
          }

          return {
            path: f.filename,
            content,
            originalContent: content,
            language: inferLanguageFromPath(f.filename),
            patch: f.patch || '',
            status: f.status || 'modified',
          };
        })
      );
    } else {
      const repoRes = await axios.get(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}`, {
        headers,
        timeout: 10000,
      });
      const branch = parsed.branch || repoRes.data.default_branch || 'main';
      githubContext.branch = branch;
      githubContext.prUrl = repoRes.data.html_url;

      const treeRes = await axios.get(
        `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/git/trees/${branch}?recursive=1`,
        { headers, timeout: 10000 }
      );

      const blobs = (treeRes.data.tree || [])
        .filter(item => {
          if (item.type !== 'blob') return false;
          if (item.size > 150000) return false;
          const ext = item.path.split('.').pop()?.toLowerCase() || '';
          return TEXT_EXTENSIONS.has(ext);
        })
        .slice(0, 25);

      files = await Promise.all(
        blobs.map(async item => {
          let content = '';
          try {
            const rawUrl = `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${branch}/${item.path}`;
            const rawRes = await axios.get(rawUrl, {
              headers: githubToken ? { Authorization: `Bearer ${githubToken}` } : {},
              responseType: 'text',
              transformResponse: [d => d],
              timeout: 10000,
            });
            content = typeof rawRes.data === 'string' ? rawRes.data : String(rawRes.data);
          } catch {
            content = '// Unable to fetch file content';
          }

          return {
            path: item.path,
            content,
            originalContent: content,
            language: inferLanguageFromPath(item.path),
            patch: '',
            status: 'unchanged',
          };
        })
      );
    }

    if (files.length === 0) {
      return res.status(404).json({ error: 'No readable source files found in this repository or PR.' });
    }

    const activeFile = files[0].path;
    const activeLang = files[0].language;
    const runnableLang = ['python', 'javascript', 'typescript', 'cpp', 'c', 'java', 'go', 'rust'].includes(activeLang)
      ? activeLang
      : 'python';

    await Room.findOneAndUpdate(
      { roomId },
      {
        files,
        githubContext,
        activeFile,
        code: files[0].content,
        language: runnableLang,
      },
      { upsert: true }
    );

    io.to(roomId).emit('files_updated', { files, githubContext, activeFile });

    res.json({ files, githubContext, activeFile });
  } catch (err) {
    console.error('GitHub import error:', err.response?.data || err.message);
    const status = err.response?.status || 500;
    const msg =
      err.response?.data?.message ||
      'Failed to import from GitHub. For private repos or rate limits, provide a GitHub Personal Access Token.';
    res.status(status === 404 ? 404 : 500).json({ error: msg });
  }
});

/* ============================
   GitHub Export (Gist or PR Review Comment)
============================ */

app.post('/github/export', githubLimiter, async (req, res) => {
  try {
    const { roomId, mode = 'gist', githubToken, description, files = [], reviewComments = [] } = req.body;
    const token = githubToken || process.env.GITHUB_TOKEN;
    if (!token) {
      return res.status(400).json({
        error: 'A GitHub Personal Access Token is required to export directly to GitHub Gist or PR comments.',
      });
    }

    const headers = githubHeaders(token);
    const room = await Room.findOne({ roomId });
    const ctx = room?.githubContext;

    if (mode === 'pr_comment') {
      if (!ctx?.owner || !ctx?.repo || !ctx?.prNumber) {
        return res.status(400).json({ error: 'This room is not linked to a GitHub Pull Request.' });
      }

      const commentsSection =
        reviewComments.length > 0
          ? reviewComments
              .map(c => `- **\`${c.filePath}:${c.line}\`** (${c.author}${c.resolved ? ' · Resolved' : ''}): ${c.body}`)
              .join('\n')
          : '_No inline review comments recorded._';

      const body = `### CollaborativeCoder Pair-Debugging & PR Review Summary\n\n${description ? `${description}\n\n` : ''}#### Review Notes\n${commentsSection}`;

      const commentRes = await axios.post(
        `https://api.github.com/repos/${ctx.owner}/${ctx.repo}/issues/${ctx.prNumber}/comments`,
        { body },
        { headers, timeout: 10000 }
      );

      return res.json({ url: commentRes.data.html_url, mode: 'pr_comment' });
    }

    // Default: Export as GitHub Gist
    const gistFiles = {};
    for (const f of files.slice(0, 20)) {
      const safeName = (f.path || 'snippet.txt').replace(/\//g, '__');
      gistFiles[safeName] = { content: f.content || '// empty file' };
    }

    if (reviewComments.length > 0) {
      gistFiles['REVIEW_NOTES.md'] = {
        content:
          `# Pair Debugging & PR Review Notes\n\n` +
          reviewComments
            .map(c => `- **${c.filePath}:${c.line}** (${c.author}, ${c.resolved ? 'Resolved' : 'Open'}): ${c.body}`)
            .join('\n'),
      };
    }

    if (Object.keys(gistFiles).length === 0 && room?.code) {
      gistFiles[room.activeFile || 'main.py'] = { content: room.code };
    }

    const gistRes = await axios.post(
      'https://api.github.com/gists',
      {
        description:
          description ||
          `CollaborativeCoder export${ctx?.repo ? ` (${ctx.owner}/${ctx.repo})` : ''}`,
        public: false,
        files: gistFiles,
      },
      { headers, timeout: 10000 }
    );

    return res.json({ url: gistRes.data.html_url, mode: 'gist' });
  } catch (err) {
    console.error('GitHub export error:', err.response?.data || err.message);
    res.status(500).json({
      error: err.response?.data?.message || 'Failed to export to GitHub',
    });
  }
});

/* ============================
   Room Fetch
============================ */

app.get('/room/:roomId', async (req, res) => {
  try {
    const { roomId } = req.params;
    let room = await Room.findOne({ roomId });

    if (!room) {
      room = await Room.create({
        roomId,
        code: '',
        language: 'python',
        activeFile: 'main.py',
        files: [],
        reviewComments: [],
      });
    }

    res.json(room);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Room fetch failed' });
  }
});

/* ============================
   Save Code
============================ */

app.post('/save', async (req, res) => {
  try {
    const { roomId, code, language, files, activeFile, githubContext, reviewComments } = req.body;

    const update = {
      code: code || '',
      language: language || 'python',
    };
    if (Array.isArray(files)) update.files = files;
    if (activeFile) update.activeFile = activeFile;
    if (githubContext) update.githubContext = githubContext;
    if (Array.isArray(reviewComments)) update.reviewComments = reviewComments;

    await Room.findOneAndUpdate({ roomId }, update, { upsert: true });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Save failed' });
  }
});

/* ============================
   Auth
============================ */

app.use('/auth', authLimiter, authRoutes);
app.use('/room', apiLimiter);
app.use('/save', apiLimiter);
app.use('/user-rooms', apiLimiter);

/* ============================
   Verify Room
============================ */

app.post('/verify-room', async (req, res) => {
  try {
    const { roomId, userId } = req.body;

    if (userId) {
      await User.findByIdAndUpdate(userId, {
        $addToSet: { visitedRooms: roomId },
      });
    }

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Verification failed' });
  }
});

/* ============================
   User Rooms
============================ */

app.get('/user-rooms/:userId', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    const visited = user?.visitedRooms || [];

    const roomDocs = await Room.find(
      { roomId: { $in: visited } },
      'roomId language githubContext files reviewComments'
    ).lean();

    const docMap = new Map(roomDocs.map(r => [r.roomId, r]));

    const roomDetails = visited.map(id => {
      const doc = docMap.get(id);
      const isGitHub = Boolean(doc?.githubContext?.repo || (doc?.files && doc.files.length > 0));
      return {
        roomId: id,
        type: isGitHub ? 'github' : 'cp',
        repo: doc?.githubContext?.repo
          ? `${doc.githubContext.owner}/${doc.githubContext.repo}`
          : null,
        prNumber: doc?.githubContext?.prNumber || null,
        prTitle: doc?.githubContext?.prTitle || null,
        language: doc?.language || 'python',
        fileCount: doc?.files?.length || 0,
        openNotes: (doc?.reviewComments || []).filter(c => !c.resolved).length,
      };
    });

    res.json({ rooms: visited, roomDetails });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fetch failed' });
  }
});

/* ============================
   Start Server
============================ */

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`🚀 Server running on ${PORT}`);
  if (process.env.DISABLE_EMBEDDED_WORKER !== 'true') {
    startWorker();
  }
});
