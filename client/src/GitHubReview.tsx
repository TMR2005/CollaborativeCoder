import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import io, { Socket } from 'socket.io-client';
import MonacoEditor, { DiffEditor } from '@monaco-editor/react';
import axios from 'axios';
import {
  GitBranch,
  GitPullRequest,
  Home,
  Copy,
  Check,
  Loader2,
  Users,
  Save,
  FolderGit2,
  FileCode2,
  Plus,
  MessageSquare,
  MessageSquareCode,
  Download,
  Share2,
  X,
  GitCompare,
  CheckCircle2,
  Circle,
  Send,
  PanelLeftClose,
  PanelLeftOpen,
  ExternalLink,
} from 'lucide-react';
import type * as Monaco from 'monaco-editor';
import type {
  RoomData,
  RoomFile,
  GitHubContext,
  ReviewComment,
  Collaborator,
  ChatMessage,
  RemoteCursor,
} from './types';
import { API_BASE_URL } from './config';
import { FileTree } from './components/FileTree';
import { applyRemoteCursorDecorations } from './utils/remoteCursors';
import { getDisplayUsername } from './utils/guestName';

const DEFAULT_README = '# GitHub Pair Debugging & PR Review\nImport a repository or Pull Request using the button above to start reviewing together.\n';

function avatarColor(name: string) {
  const colors = [
    'bg-[#1f6feb]',
    'bg-[#238636]',
    'bg-[#8957e5]',
    'bg-[#d29922]',
    'bg-[#da3633]',
    'bg-[#0969da]',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

function GitHubReview() {
  const socketRef = useRef<Socket | null>(null);
  const { roomId } = useParams<{ roomId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const username = useMemo(() => getDisplayUsername(), []);

  const [files, setFiles] = useState<RoomFile[]>([
    {
      path: 'README.md',
      content: DEFAULT_README,
      originalContent: DEFAULT_README,
      language: 'markdown',
      status: 'unchanged',
    },
  ]);
  const [activeFilePath, setActiveFilePath] = useState<string>('README.md');
  const [githubContext, setGithubContext] = useState<GitHubContext | null>(null);
  const [viewMode, setViewMode] = useState<'code' | 'diff'>('diff');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);

  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [remoteCursors, setRemoteCursors] = useState<Record<string, RemoteCursor>>({});
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const decorationIdsRef = useRef<string[]>([]);
  const activeFilePathRef = useRef<string>(activeFilePath);
  const pendingJumpRef = useRef<{ filePath: string; line: number } | null>(null);
  activeFilePathRef.current = activeFilePath;
  const [reviewComments, setReviewComments] = useState<ReviewComment[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [rightTab, setRightTab] = useState<'review' | 'chat'>('review');

  const [commentLine, setCommentLine] = useState<number>(1);
  const [commentBody, setCommentBody] = useState<string>('');

  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showNewFileInput, setShowNewFileInput] = useState(false);
  const [newFileName, setNewFileName] = useState('');

  const [importTarget, setImportTarget] = useState('');
  const [githubToken, setGithubToken] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');

  const [exportDescription, setExportDescription] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportResultUrl, setExportResultUrl] = useState('');
  const [exportError, setExportError] = useState('');

  const activeFile = useMemo(
    () => files.find(f => f.path === activeFilePath) || files[0],
    [files, activeFilePath]
  );

  const code = activeFile?.content ?? '';

  useEffect(() => {
    if (!roomId) return;

    socketRef.current = io(API_BASE_URL);
    const userId = localStorage.getItem('userId');

    if (userId) {
      axios
        .post(`${API_BASE_URL}/verify-room`, { roomId, userId })
        .catch(err => console.error('Verification failed:', err));
    }

    const fetchRoomData = async () => {
      try {
        const response = await axios.get<RoomData>(`${API_BASE_URL}/room/${roomId}`);
        const data = response.data;
        if (data) {
          if (data.files && data.files.length > 0) {
            setFiles(data.files);
            setActiveFilePath(data.activeFile || data.files[0].path);
          }
          if (data.githubContext?.repo) {
            setGithubContext(data.githubContext);
          }
          if (data.reviewComments) {
            setReviewComments(data.reviewComments);
          }
        }
      } catch (err) {
        console.error('Failed to load room data:', err);
      }
    };

    fetchRoomData();

    const handleJoin = () => {
      socketRef.current?.emit('join_room', { roomId, username });
    };

    socketRef.current.on('connect', handleJoin);
    if (socketRef.current.connected) {
      handleJoin();
    }

    socketRef.current.on('joined', ({ clients }: { clients: Collaborator[] }) => {
      setCollaborators(clients || []);
    });

    socketRef.current.on(
      'disconnected',
      ({ socketId, clients }: { socketId: string; clients?: Collaborator[] }) => {
        setCollaborators(prev =>
          clients ? clients : prev.filter(c => c.socketId !== socketId)
        );
        setRemoteCursors(prev => {
          const next = { ...prev };
          delete next[socketId];
          return next;
        });
      }
    );

    socketRef.current.on('cursor_update', (cursor: RemoteCursor) => {
      setRemoteCursors(prev => ({
        ...prev,
        [cursor.socketId]: cursor,
      }));
    });

    socketRef.current.on(
      'code_update',
      (payload: string | { code: string; filePath?: string }) => {
        if (typeof payload === 'string') {
          setFiles(prev =>
            prev.map((f, idx) => (idx === 0 ? { ...f, content: payload } : f))
          );
        } else {
          setFiles(prev =>
            prev.map(f =>
              f.path === (payload.filePath || activeFilePath)
                ? { ...f, content: payload.code }
                : f
            )
          );
        }
      }
    );

    socketRef.current.on('file_selected', (filePath: string) => {
      setActiveFilePath(filePath);
    });

    socketRef.current.on(
      'files_updated',
      (payload: { files: RoomFile[]; githubContext?: GitHubContext; activeFile?: string }) => {
        if (payload.files?.length) {
          setFiles(payload.files);
          setActiveFilePath(payload.activeFile || payload.files[0].path);
        }
        if (payload.githubContext) {
          setGithubContext(payload.githubContext);
        }
      }
    );

    socketRef.current.on('review_comment_added', (comment: ReviewComment) => {
      setReviewComments(prev =>
        prev.some(c => c.id === comment.id) ? prev : [...prev, comment]
      );
    });

    socketRef.current.on(
      'review_comment_toggled',
      ({ id, resolved }: { id: string; resolved: boolean }) => {
        setReviewComments(prev =>
          prev.map(c => (c.id === id ? { ...c, resolved } : c))
        );
      }
    );

    socketRef.current.on('receive_message', (msg: ChatMessage) => {
      setChatMessages(prev => [...prev, msg]);
    });

    return () => {
      socketRef.current?.removeAllListeners();
      socketRef.current?.disconnect();
    };
  }, [roomId]);

  useEffect(() => {
    const initialImport = searchParams.get('import');
    if (initialImport && roomId) {
      setImportTarget(initialImport);
      handleGitHubImport(initialImport);
      setSearchParams({}, { replace: true });
    }
  }, [roomId]);

  useEffect(() => {
    decorationIdsRef.current = applyRemoteCursorDecorations(
      editorRef.current,
      monacoRef.current,
      Object.values(remoteCursors),
      decorationIdsRef.current,
      activeFilePath
    );
  }, [remoteCursors, activeFilePath, viewMode]);

  useEffect(() => {
    const pending = pendingJumpRef.current;
    if (pending && pending.filePath === activeFilePath && editorRef.current) {
      const line = Math.max(1, pending.line);
      setTimeout(() => {
        editorRef.current?.revealLineInCenter(line);
        editorRef.current?.setPosition({ lineNumber: line, column: 1 });
        editorRef.current?.focus();
      }, 60);
      pendingJumpRef.current = null;
    }
  }, [activeFilePath, viewMode]);

  const jumpToReviewLocation = (filePath: string, line: number) => {
    const targetFile = files.find(f => f.path === filePath);
    if (!targetFile) return;

    if (activeFilePath === filePath && editorRef.current) {
      const safeLine = Math.max(1, line);
      editorRef.current.revealLineInCenter(safeLine);
      editorRef.current.setPosition({ lineNumber: safeLine, column: 1 });
      editorRef.current.focus();
    } else {
      pendingJumpRef.current = { filePath, line };
      selectFile(targetFile);
    }
  };

  const attachCursorListeners = (
    editor: Monaco.editor.IStandaloneCodeEditor,
    monaco: typeof Monaco
  ) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    decorationIdsRef.current = [];

    const emitCursor = () => {
      const pos = editor.getPosition();
      const sel = editor.getSelection();
      if (!pos || !roomId) return;
      socketRef.current?.emit('cursor_change', {
        roomId,
        filePath: activeFilePathRef.current,
        lineNumber: pos.lineNumber,
        column: pos.column,
        selection: sel
          ? {
              startLineNumber: sel.startLineNumber,
              startColumn: sel.startColumn,
              endLineNumber: sel.endLineNumber,
              endColumn: sel.endColumn,
            }
          : undefined,
        username,
      });
    };

    editor.onDidChangeCursorPosition(emitCursor);
    editor.onDidChangeCursorSelection(emitCursor);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveRoom();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleEditorChange = (value: string | undefined) => {
    if (value === undefined || !activeFile) return;
    setFiles(prev =>
      prev.map(f => (f.path === activeFile.path ? { ...f, content: value } : f))
    );
    socketRef.current?.emit('code_change', {
      roomId,
      code: value,
      filePath: activeFile.path,
    });
  };

  const selectFile = (file: RoomFile) => {
    setActiveFilePath(file.path);
    socketRef.current?.emit('file_select', { roomId, filePath: file.path });
  };

  const saveRoom = async () => {
    if (!roomId) return;
    setSaving(true);
    try {
      await axios.post(`${API_BASE_URL}/save`, {
        roomId,
        code,
        language: activeFile?.language || 'plaintext',
        files,
        activeFile: activeFilePath,
        githubContext,
        reviewComments,
      });
    } catch (e) {
      console.error('Save failed:', e);
    } finally {
      setSaving(false);
    }
  };

  const handleGitHubImport = async (overrideTarget?: string) => {
    const targetToUse = (overrideTarget ?? importTarget).trim();
    if (!targetToUse || !roomId) return;

    setImporting(true);
    setImportError('');
    try {
      const res = await axios.post<{
        files: RoomFile[];
        githubContext: GitHubContext;
        activeFile: string;
      }>(`${API_BASE_URL}/github/import`, {
        roomId,
        target: targetToUse,
        githubToken: githubToken.trim() || undefined,
      });

      setFiles(res.data.files);
      setGithubContext(res.data.githubContext);
      setActiveFilePath(res.data.activeFile);
      setShowImportModal(false);
      setViewMode(res.data.githubContext.prNumber ? 'diff' : 'code');
    } catch (err: any) {
      setImportError(
        err.response?.data?.error || 'Failed to import repository or Pull Request.'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleCreateNewFile = () => {
    const trimmed = newFileName.trim();
    if (!trimmed || files.some(f => f.path === trimmed)) return;
    const ext = trimmed.split('.').pop()?.toLowerCase() || '';
    const langMap: Record<string, string> = {
      py: 'python',
      js: 'javascript',
      ts: 'typescript',
      tsx: 'typescript',
      jsx: 'javascript',
      cpp: 'cpp',
      c: 'c',
      java: 'java',
      go: 'go',
      rs: 'rust',
      md: 'markdown',
      json: 'json',
    };
    const newFile: RoomFile = {
      path: trimmed,
      content: '',
      originalContent: '',
      language: langMap[ext] || 'plaintext',
      status: 'added',
    };
    const updated = [...files, newFile];
    setFiles(updated);
    setActiveFilePath(trimmed);
    setNewFileName('');
    setShowNewFileInput(false);
    socketRef.current?.emit('files_sync', {
      roomId,
      files: updated,
      githubContext,
      activeFile: trimmed,
    });
  };

  const addReviewComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim() || !roomId || !activeFile) return;

    const comment: ReviewComment = {
      id: crypto.randomUUID(),
      filePath: activeFile.path,
      line: Math.max(1, Number(commentLine) || 1),
      author: username,
      body: commentBody.trim(),
      resolved: false,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    socketRef.current?.emit('add_review_comment', { roomId, comment });
    setCommentBody('');
  };

  const toggleCommentResolved = (id: string, current: boolean) => {
    socketRef.current?.emit('toggle_review_comment', {
      roomId,
      id,
      resolved: !current,
    });
  };

  const sendChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !roomId) return;
    socketRef.current?.emit('send_message', {
      roomId,
      message: chatInput.trim(),
      username,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    setChatInput('');
  };

  const copyInviteLink = () => {
    if (roomId) {
      const inviteUrl = `${window.location.origin}/review/${roomId}`;
      navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const downloadTextFile = (filename: string, text: string) => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadPatchBundle = () => {
    const changed = files.filter(f => f.content !== f.originalContent || f.patch);
    const targetFiles = changed.length > 0 ? changed : files;
    const patchText = targetFiles
      .map(
        f =>
          `=== File: ${f.path} (${f.status || 'modified'}) ===\n` +
          (f.patch ? `--- GitHub PR Patch ---\n${f.patch}\n` : '') +
          `--- Current Workspace Content ---\n${f.content}\n`
      )
      .join('\n\n');
    downloadTextFile(
      `${githubContext?.repo || 'workspace'}-pair-debug.patch`,
      patchText
    );
  };

  const downloadReviewMarkdown = () => {
    const header = `# Pair Debugging & PR Review Report\n\n- **Room:** \`${roomId}\`\n${
      githubContext?.repo
        ? `- **Repository:** \`${githubContext.owner}/${githubContext.repo}\` (${githubContext.branch})\n`
        : ''
    }${githubContext?.prNumber ? `- **Pull Request:** #${githubContext.prNumber} — ${githubContext.prTitle}\n` : ''}\n`;

    const commentsMd =
      reviewComments.length > 0
        ? `## Review Comments (${reviewComments.length})\n\n` +
          reviewComments
            .map(
              c =>
                `- [${c.resolved ? 'x' : ' '}] **\`${c.filePath}:${c.line}\`** — *${c.author}* (${c.createdAt}): ${c.body}`
            )
            .join('\n')
        : '## Review Comments\n\n_No review comments recorded._';

    downloadTextFile(
      `${githubContext?.repo || 'workspace'}-review.md`,
      `${header}\n${commentsMd}\n`
    );
  };

  const handleGitHubExport = async (mode: 'gist' | 'pr_comment') => {
    if (!roomId) return;
    setExporting(true);
    setExportError('');
    setExportResultUrl('');
    try {
      const res = await axios.post<{ url: string }>(`${API_BASE_URL}/github/export`, {
        roomId,
        mode,
        githubToken: githubToken.trim() || undefined,
        description: exportDescription.trim() || undefined,
        files,
        reviewComments,
      });
      setExportResultUrl(res.data.url);
    } catch (err: any) {
      setExportError(err.response?.data?.error || 'GitHub export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[#0d1117] text-[#e6edf3] overflow-hidden">
      <header className="bg-[#161b22] border-b border-[#30363d] px-3 py-2 flex items-center justify-between flex-shrink-0 gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => navigate('/')}
            className="p-1.5 text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#21262d] rounded-md transition-colors"
            title="Back to Home"
          >
            <Home className="w-4 h-4" />
          </button>

          <button
            onClick={() => setSidebarOpen(v => !v)}
            className="p-1.5 text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#21262d] rounded-md transition-colors"
            title={sidebarOpen ? 'Hide Explorer' : 'Show Explorer'}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <div className="h-5 w-px bg-[#30363d]" />

          {githubContext?.repo ? (
            <div className="flex items-center gap-2 min-w-0">
              <FolderGit2 className="w-4 h-4 text-[#a371f7] flex-shrink-0" />
              <span className="text-sm font-medium text-[#58a6ff] truncate">
                {githubContext.owner}/{githubContext.repo}
              </span>
              {githubContext.branch && (
                <span className="hidden md:inline-flex items-center gap-1 text-[11px] bg-[#21262d] border border-[#30363d] px-2 py-0.5 rounded-full text-[#8b949e]">
                  <GitBranch className="w-3 h-3" />
                  {githubContext.branch}
                </span>
              )}
              {githubContext.prNumber && (
                <a
                  href={githubContext.prUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] bg-[#238636]/20 border border-[#238636]/50 text-[#3fb950] px-2 py-0.5 rounded-full font-medium hover:bg-[#238636]/30"
                >
                  <GitPullRequest className="w-3 h-3" />
                  PR #{githubContext.prNumber}
                </a>
              )}
              <button
                onClick={copyInviteLink}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded text-[11px] text-[#e6edf3] transition-colors flex-shrink-0"
                title={`Copy invite link (Room: ${roomId})`}
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-[#3fb950]" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-[#8b949e]" />
                    <span>Invite</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <GitPullRequest className="w-4 h-4 text-[#a371f7]" />
              <span className="text-xs font-medium text-[#e6edf3]">PR Review Room</span>
              <code className="text-xs font-mono text-[#e6edf3] bg-[#21262d] border border-[#30363d] px-2 py-0.5 rounded tracking-wider">
                {roomId && roomId.length <= 12 ? roomId : `${roomId?.substring(0, 8)}...`}
              </code>
              <button
                onClick={copyInviteLink}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded text-[11px] text-[#e6edf3] transition-colors"
                title={`Copy invite link (Room: ${roomId})`}
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-[#3fb950]" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-[#8b949e]" />
                    <span>Copy Invite</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="hidden lg:flex items-center -space-x-1.5 mr-1">
            {collaborators.slice(0, 5).map(c => (
              <div
                key={c.socketId}
                title={c.username}
                className={`w-6 h-6 rounded-full ${avatarColor(
                  c.username
                )} border-2 border-[#161b22] flex items-center justify-center text-[10px] font-bold text-white`}
              >
                {c.username.slice(0, 2).toUpperCase()}
              </div>
            ))}
          </div>

          <button
            onClick={() => setShowImportModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#1f6feb] hover:bg-[#388bfd] text-white rounded-md text-xs font-medium transition-colors"
          >
            <GitPullRequest className="w-3.5 h-3.5" />
            <span>Import Repo/PR</span>
          </button>

          <button
            onClick={() => setViewMode(m => (m === 'code' ? 'diff' : 'code'))}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 border rounded-md text-xs font-medium transition-colors ${
              viewMode === 'diff'
                ? 'bg-[#a371f7]/20 border-[#a371f7] text-[#d2a8ff]'
                : 'bg-[#21262d] hover:bg-[#30363d] border-[#30363d] text-[#e6edf3]'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>{viewMode === 'diff' ? 'Diff View' : 'Code View'}</span>
          </button>

          <button
            onClick={() => setShowExportModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-[#e6edf3] rounded-md text-xs font-medium transition-colors"
          >
            <Share2 className="w-3.5 h-3.5 text-[#58a6ff]" />
            <span>Export</span>
          </button>

          <button
            onClick={saveRoom}
            disabled={saving}
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#238636] hover:bg-[#2ea043] text-white rounded-md text-xs font-medium disabled:opacity-50 transition-colors"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>Save</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {sidebarOpen && (
          <aside className="w-64 bg-[#161b22] border-r border-[#30363d] flex flex-col flex-shrink-0">
            <div className="px-3 py-2.5 border-b border-[#30363d] flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8b949e]">
                Repository ({files.length})
              </span>
              <button
                onClick={() => setShowNewFileInput(v => !v)}
                className="p-1 text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#21262d] rounded"
                title="New File"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {showNewFileInput && (
              <div className="p-2 border-b border-[#30363d] flex gap-1.5">
                <input
                  type="text"
                  value={newFileName}
                  onChange={e => setNewFileName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleCreateNewFile()}
                  placeholder="src/utils.ts"
                  className="flex-1 min-w-0 px-2 py-1 text-xs bg-[#0d1117] border border-[#30363d] rounded text-[#e6edf3] focus:outline-none focus:border-[#58a6ff]"
                  autoFocus
                />
                <button
                  onClick={handleCreateNewFile}
                  className="px-2 py-1 text-xs bg-[#238636] text-white rounded"
                >
                  Add
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto">
              <FileTree
                files={files}
                activeFilePath={activeFile?.path || ''}
                onSelectFile={selectFile}
              />
            </div>

            <div className="border-t border-[#30363d] p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8b949e] mb-2">
                <Users className="w-3.5 h-3.5" />
                <span>Reviewers ({collaborators.length})</span>
              </div>
              <div className="space-y-1.5 max-h-28 overflow-y-auto">
                {collaborators.map(c => {
                  const cursor = remoteCursors[c.socketId];
                  return (
                    <div key={c.socketId} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-[#3fb950] flex-shrink-0" />
                        <span className="truncate text-[#e6edf3]">{c.username}</span>
                      </div>
                      {cursor && (
                        <span className="text-[10px] font-mono text-[#8b949e] truncate">
                          {(cursor.filePath || '').split('/').pop()}:{cursor.lineNumber}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        )}

        <main className="flex-1 flex flex-col min-w-0 bg-[#0d1117]">
          <div className="h-9 bg-[#161b22] border-b border-[#30363d] px-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <FileCode2 className="w-3.5 h-3.5 text-[#58a6ff] flex-shrink-0" />
              <span className="font-mono text-[#e6edf3] truncate">{activeFile?.path}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#21262d] text-[#8b949e] border border-[#30363d]">
                {activeFile?.language || 'plaintext'}
              </span>
            </div>
            <span className="text-[11px] text-[#8b949e]">
              {reviewComments.filter(c => c.filePath === activeFile?.path && !c.resolved).length}{' '}
              open notes
            </span>
          </div>

          <div className="flex-1 overflow-hidden">
            {viewMode === 'diff' ? (
              <DiffEditor
                height="100%"
                language={activeFile?.language || 'plaintext'}
                theme="vs-dark"
                original={activeFile?.originalContent ?? ''}
                modified={code}
                onMount={(diffEditor, monaco) => {
                  const modifiedEditor = diffEditor.getModifiedEditor();
                  attachCursorListeners(modifiedEditor, monaco);
                  modifiedEditor.onDidChangeModelContent(() => {
                    handleEditorChange(modifiedEditor.getValue());
                  });
                }}
                options={{
                  readOnly: false,
                  renderSideBySide: true,
                  minimap: { enabled: false },
                  fontSize: 13,
                  fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                  automaticLayout: true,
                }}
              />
            ) : (
              <MonacoEditor
                height="100%"
                language={activeFile?.language || 'plaintext'}
                theme="vs-dark"
                value={code}
                onChange={handleEditorChange}
                onMount={(editor, monaco) => attachCursorListeners(editor, monaco)}
                options={{
                  minimap: { enabled: true },
                  fontSize: 14,
                  fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                  lineNumbers: 'on',
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: 2,
                  wordWrap: 'on',
                  padding: { top: 12 },
                }}
              />
            )}
          </div>
        </main>

        <aside className="w-80 xl:w-96 border-l border-[#30363d] bg-[#161b22] flex flex-col flex-shrink-0">
          <div className="flex border-b border-[#30363d] bg-[#0d1117]">
            <button
              onClick={() => setRightTab('review')}
              className={`flex-1 py-2.5 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                rightTab === 'review'
                  ? 'border-[#a371f7] text-[#e6edf3] bg-[#161b22]'
                  : 'border-transparent text-[#8b949e] hover:text-[#e6edf3]'
              }`}
            >
              <MessageSquareCode className="w-3.5 h-3.5" />
              Review Notes ({reviewComments.filter(c => !c.resolved).length})
            </button>
            <button
              onClick={() => setRightTab('chat')}
              className={`flex-1 py-2.5 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                rightTab === 'chat'
                  ? 'border-[#3fb950] text-[#e6edf3] bg-[#161b22]'
                  : 'border-transparent text-[#8b949e] hover:text-[#e6edf3]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Chat ({chatMessages.length})
            </button>
          </div>

          {rightTab === 'review' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {reviewComments.length === 0 ? (
                  <div className="text-center py-10 text-[#6e7681] text-xs">
                    <MessageSquareCode className="w-7 h-7 mx-auto mb-2 opacity-40" />
                    <p>No PR review notes yet.</p>
                    <p className="mt-1">Add line-level feedback below while pair reviewing.</p>
                  </div>
                ) : (
                  reviewComments.map(c => (
                    <div
                      key={c.id}
                      className={`p-3 rounded-lg border text-xs ${
                        c.resolved
                          ? 'bg-[#0d1117]/50 border-[#30363d]/60 opacity-65'
                          : 'bg-[#0d1117] border-[#30363d]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <button
                          type="button"
                          onClick={() => jumpToReviewLocation(c.filePath, c.line)}
                          className="font-mono text-[11px] text-[#58a6ff] hover:underline truncate text-left"
                          title={`Jump to ${c.filePath}:${c.line}`}
                        >
                          {c.filePath}:{c.line}
                        </button>
                        <button
                          onClick={() => toggleCommentResolved(c.id, c.resolved)}
                          className="flex items-center gap-1 text-[11px] text-[#8b949e] hover:text-[#3fb950]"
                        >
                          {c.resolved ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#3fb950]" />
                              Resolved
                            </>
                          ) : (
                            <>
                              <Circle className="w-3.5 h-3.5" />
                              Resolve
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-[#e6edf3] leading-relaxed mb-1.5">{c.body}</p>
                      <div className="text-[10px] text-[#8b949e]">
                        {c.author} · {c.createdAt}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={addReviewComment}
                className="p-3 border-t border-[#30363d] bg-[#0d1117] space-y-2"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#8b949e] truncate flex-1 font-mono">
                    {activeFile?.path}
                  </span>
                  <label className="text-[11px] text-[#8b949e] flex items-center gap-1">
                    Line
                    <input
                      type="number"
                      min={1}
                      value={commentLine}
                      onChange={e => setCommentLine(Number(e.target.value))}
                      className="w-14 px-1.5 py-0.5 bg-[#161b22] border border-[#30363d] rounded text-xs text-[#e6edf3]"
                    />
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={commentBody}
                  onChange={e => setCommentBody(e.target.value)}
                  placeholder="Leave a PR review note or bug observation..."
                  className="w-full p-2 bg-[#161b22] border border-[#30363d] rounded-md text-xs text-[#e6edf3] placeholder-[#6e7681] focus:outline-none focus:border-[#a371f7] resize-none"
                />
                <button
                  type="submit"
                  disabled={!commentBody.trim()}
                  className="w-full py-1.5 bg-[#8957e5] hover:bg-[#a371f7] disabled:opacity-40 text-white text-xs font-medium rounded-md transition-colors"
                >
                  Add Review Note
                </button>
              </form>
            </div>
          )}

          {rightTab === 'chat' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {chatMessages.length === 0 ? (
                  <div className="text-center py-10 text-[#6e7681] text-xs">
                    <MessageSquare className="w-7 h-7 mx-auto mb-2 opacity-40" />
                    <p>No messages yet. Discuss the PR or debug together!</p>
                  </div>
                ) : (
                  chatMessages.map((m, idx) => (
                    <div key={idx} className="bg-[#0d1117] border border-[#30363d] rounded-lg p-2.5">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-semibold text-[#58a6ff]">{m.username}</span>
                        <span className="text-[#6e7681]">{m.time}</span>
                      </div>
                      <p className="text-xs text-[#e6edf3] break-words">{m.message}</p>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={sendChatMessage}
                className="p-2.5 border-t border-[#30363d] bg-[#0d1117] flex gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  placeholder="Message reviewers..."
                  className="flex-1 px-2.5 py-1.5 bg-[#161b22] border border-[#30363d] rounded-md text-xs text-[#e6edf3] placeholder-[#6e7681] focus:outline-none focus:border-[#3fb950]"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  className="px-3 py-1.5 bg-[#238636] hover:bg-[#2ea043] disabled:opacity-40 text-white rounded-md"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </aside>
      </div>

      <footer className="bg-[#161b22] border-t border-[#30363d] px-3 py-1.5 flex items-center justify-between text-[11px] text-[#8b949e] flex-shrink-0">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#a371f7]" />
            GitHub Review Mode · <strong className="text-[#e6edf3]">{username}</strong>
          </span>
          <span>·</span>
          <span>{collaborators.length} online</span>
        </div>
        <div>Ctrl+S Save</div>
      </footer>

      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <GitPullRequest className="w-5 h-5 text-[#a371f7]" />
                <h3 className="text-base font-semibold">Import GitHub Repo or PR</h3>
              </div>
              <button
                onClick={() => setShowImportModal(false)}
                className="text-[#8b949e] hover:text-[#e6edf3]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {importError && (
              <div className="mb-4 p-3 bg-[#f85149]/10 border border-[#f85149]/40 rounded-lg text-xs text-[#ff7b72]">
                {importError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#8b949e] mb-1.5">
                  Repository or Pull Request URL
                </label>
                <input
                  type="text"
                  value={importTarget}
                  onChange={e => setImportTarget(e.target.value)}
                  placeholder="owner/repo or https://github.com/owner/repo/pull/123"
                  className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-sm font-mono text-[#e6edf3] focus:outline-none focus:border-[#58a6ff]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#8b949e] mb-1.5">
                  GitHub Personal Access Token (optional, for private repos)
                </label>
                <input
                  type="password"
                  value={githubToken}
                  onChange={e => setGithubToken(e.target.value)}
                  placeholder="ghp_..."
                  className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-sm font-mono text-[#e6edf3] focus:outline-none focus:border-[#58a6ff]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 text-xs font-medium bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleGitHubImport()}
                  disabled={importing || !importTarget.trim()}
                  className="px-4 py-2 text-xs font-medium bg-[#1f6feb] hover:bg-[#388bfd] disabled:opacity-50 text-white rounded-lg flex items-center gap-1.5"
                >
                  {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {importing ? 'Importing...' : 'Import into Room'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showExportModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Share2 className="w-5 h-5 text-[#58a6ff]" />
                <h3 className="text-base font-semibold">Export for Pair Debugging & PR Review</h3>
              </div>
              <button
                onClick={() => setShowExportModal(false)}
                className="text-[#8b949e] hover:text-[#e6edf3]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={downloadPatchBundle}
                  className="p-3 bg-[#0d1117] hover:bg-[#21262d] border border-[#30363d] rounded-lg text-left transition-colors"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#e6edf3] mb-1">
                    <Download className="w-4 h-4 text-[#58a6ff]" />
                    Download .patch
                  </div>
                  <p className="text-[11px] text-[#8b949e]">
                    Export modified files & diffs locally
                  </p>
                </button>

                <button
                  onClick={downloadReviewMarkdown}
                  className="p-3 bg-[#0d1117] hover:bg-[#21262d] border border-[#30363d] rounded-lg text-left transition-colors"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#e6edf3] mb-1">
                    <Download className="w-4 h-4 text-[#a371f7]" />
                    Review Report .md
                  </div>
                  <p className="text-[11px] text-[#8b949e]">
                    Export all review notes as Markdown
                  </p>
                </button>
              </div>

              <div className="border-t border-[#30363d] pt-4 space-y-3">
                <p className="text-xs font-semibold text-[#8b949e] uppercase tracking-wider">
                  Direct GitHub Export
                </p>

                {exportError && (
                  <div className="p-2.5 bg-[#f85149]/10 border border-[#f85149]/40 rounded-lg text-xs text-[#ff7b72]">
                    {exportError}
                  </div>
                )}

                {exportResultUrl && (
                  <div className="p-2.5 bg-[#238636]/15 border border-[#238636]/40 rounded-lg text-xs text-[#3fb950] flex items-center justify-between">
                    <span>Exported successfully!</span>
                    <a
                      href={exportResultUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 underline font-medium"
                    >
                      Open on GitHub
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}

                <input
                  type="password"
                  value={githubToken}
                  onChange={e => setGithubToken(e.target.value)}
                  placeholder="GitHub Token (ghp_...) for Gist / PR Comment"
                  className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-xs font-mono text-[#e6edf3] focus:outline-none focus:border-[#58a6ff]"
                />

                <input
                  type="text"
                  value={exportDescription}
                  onChange={e => setExportDescription(e.target.value)}
                  placeholder="Optional summary / description..."
                  className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-lg text-xs text-[#e6edf3] focus:outline-none focus:border-[#58a6ff]"
                />

                <div className="flex gap-2">
                  <button
                    onClick={() => handleGitHubExport('gist')}
                    disabled={exporting}
                    className="flex-1 py-2 px-3 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-lg text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    {exporting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Create GitHub Gist
                  </button>
                  {githubContext?.prNumber && (
                    <button
                      onClick={() => handleGitHubExport('pr_comment')}
                      disabled={exporting}
                      className="flex-1 py-2 px-3 bg-[#238636] hover:bg-[#2ea043] text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1.5"
                    >
                      {exporting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Post to PR #{githubContext.prNumber}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default GitHubReview;
