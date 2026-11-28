import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import io, { Socket } from 'socket.io-client';
import MonacoEditor from '@monaco-editor/react';
import axios from 'axios';
import {
  Code2,
  Play,
  Home,
  Copy,
  Check,
  Terminal,
  FileInput,
  Loader2,
  Users,
  Save,
  MessageSquare,
  Send,
} from 'lucide-react';
import type * as Monaco from 'monaco-editor';
import type { RoomData, Collaborator, ChatMessage, CodeResult, RemoteCursor } from './types';
import { API_BASE_URL } from './config';
import { applyRemoteCursorDecorations } from './utils/remoteCursors';
import { getDisplayUsername } from './utils/guestName';

const RUNNABLE_LANGUAGES = [
  { id: 'python', label: 'Python' },
  { id: 'javascript', label: 'JavaScript (Node)' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'cpp', label: 'C++ (GCC)' },
  { id: 'c', label: 'C (GCC)' },
  { id: 'java', label: 'Java' },
  { id: 'go', label: 'Go' },
  { id: 'rust', label: 'Rust' },
];

const DEFAULT_SNIPPET = "# Write your Python code here\nprint('Hello, CollaborativeCoder!')\n";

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

function Editor() {
  const socketRef = useRef<Socket | null>(null);
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();

  const username = useMemo(() => getDisplayUsername(), []);

  const [code, setCode] = useState(DEFAULT_SNIPPET);
  const [language, setLanguage] = useState('python');
  const [userInput, setUserInput] = useState('');
  const [output, setOutput] = useState('');
  const [status, setStatus] = useState('');
  const [execMeta, setExecMeta] = useState<{
    time?: string | null;
    memory?: string | null;
    provider?: string;
  } | null>(null);

  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [remoteCursors, setRemoteCursors] = useState<Record<string, RemoteCursor>>({});
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const decorationIdsRef = useRef<string[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [rightTab, setRightTab] = useState<'console' | 'chat'>('console');

  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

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
        if (response.data) {
          setCode(response.data.code || DEFAULT_SNIPPET);
          setLanguage(response.data.language || 'python');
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
      (payload: string | { code: string }) => {
        setCode(typeof payload === 'string' ? payload : payload.code);
      }
    );

    socketRef.current.on('language_update', (newLang: string) => {
      setLanguage(newLang);
    });

    socketRef.current.on('receive_message', (msg: ChatMessage) => {
      setChatMessages(prev => [...prev, msg]);
    });

    socketRef.current.on('code_result', (result: CodeResult) => {
      setOutput(result.output || '');
      setExecMeta({
        time: result.time,
        memory: result.memory,
        provider: result.provider,
      });
      setStatus(
        result.status === 'success'
          ? 'Execution Finished'
          : `Error: ${result.status || 'failed'}`
      );
    });

    return () => {
      socketRef.current?.removeAllListeners();
      socketRef.current?.disconnect();
    };
  }, [roomId]);

  useEffect(() => {
    decorationIdsRef.current = applyRemoteCursorDecorations(
      editorRef.current,
      monacoRef.current,
      Object.values(remoteCursors),
      decorationIdsRef.current
    );
  }, [remoteCursors]);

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
        saveCode();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        runCode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleEditorChange = (value: string | undefined) => {
    if (value === undefined) return;
    setCode(value);
    socketRef.current?.emit('code_change', { roomId, code: value });
  };

  const handleLanguageChange = (newLang: string) => {
    setLanguage(newLang);
    socketRef.current?.emit('language_change', { roomId, language: newLang });
  };

  const saveCode = async () => {
    if (!roomId) return;
    setSaving(true);
    try {
      await axios.post(`${API_BASE_URL}/save`, {
        roomId,
        code,
        language,
      });
    } catch (e) {
      console.error('Save failed:', e);
    } finally {
      setSaving(false);
    }
  };

  const runCode = async () => {
    if (!roomId) return;

    setRightTab('console');
    setStatus('Running...');
    setOutput('');
    setExecMeta(null);

    try {
      await saveCode();
      await axios.post(`${API_BASE_URL}/submit`, {
        roomId,
        sourceCode: code,
        language,
        input: userInput,
      });
    } catch (error) {
      console.error(error);
      setStatus('Error sending code');
      setOutput('Failed to enqueue execution job. Check API connection.');
    }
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
      navigator.clipboard.writeText(`${window.location.origin}/editor/${roomId}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[#0d1117] text-[#e6edf3] overflow-hidden">
      <header className="bg-[#161b22] border-b border-[#30363d] px-4 py-2 flex items-center justify-between flex-shrink-0 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => navigate('/')}
            className="p-1.5 text-[#8b949e] hover:text-[#e6edf3] hover:bg-[#21262d] rounded-md transition-colors"
            title="Back to Home"
          >
            <Home className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-[#30363d]" />

          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[#58a6ff]" />
            <span className="text-xs font-medium text-[#e6edf3]">CP / Pair Programming</span>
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
                  <span>Invite</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-shrink-0">
          <div className="hidden md:flex items-center -space-x-1.5 mr-1">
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

          <select
            value={language}
            onChange={e => handleLanguageChange(e.target.value)}
            className="bg-[#21262d] border border-[#30363d] rounded-md px-2.5 py-1.5 text-xs text-[#e6edf3] outline-none cursor-pointer"
          >
            {RUNNABLE_LANGUAGES.map(l => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>

          <button
            onClick={saveCode}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-[#e6edf3] rounded-md text-xs font-medium disabled:opacity-50 transition-colors"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>Save</span>
          </button>

          <button
            onClick={runCode}
            disabled={status === 'Running...'}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#238636] hover:bg-[#2ea043] disabled:opacity-50 text-white rounded-md text-xs font-medium transition-colors"
          >
            {status === 'Running...' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Running...
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                Run Code
              </>
            )}
          </button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        <main className="flex-1 flex flex-col min-w-0">
          <MonacoEditor
            height="100%"
            language={language}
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
              padding: { top: 14 },
            }}
          />
        </main>

        <aside className="w-80 xl:w-96 border-l border-[#30363d] bg-[#161b22] flex flex-col flex-shrink-0">
          <div className="flex border-b border-[#30363d] bg-[#0d1117]">
            <button
              onClick={() => setRightTab('console')}
              className={`flex-1 py-2.5 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                rightTab === 'console'
                  ? 'border-[#58a6ff] text-[#e6edf3] bg-[#161b22]'
                  : 'border-transparent text-[#8b949e] hover:text-[#e6edf3]'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              Run & I/O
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

          {rightTab === 'console' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="h-44 flex flex-col border-b border-[#30363d]">
                <div className="px-3 py-2 border-b border-[#30363d] flex items-center gap-2 text-xs font-medium text-[#8b949e]">
                  <FileInput className="w-3.5 h-3.5" />
                  <span>Standard Input (stdin)</span>
                </div>
                <textarea
                  value={userInput}
                  onChange={e => setUserInput(e.target.value)}
                  className="flex-1 bg-[#0d1117] text-[#e6edf3] p-3 text-xs font-mono resize-none focus:outline-none"
                  placeholder="Enter program input..."
                />
              </div>

              <div className="flex-1 flex flex-col overflow-hidden">
                <div className="px-3 py-2 border-b border-[#30363d] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#8b949e]">
                    <Terminal className="w-3.5 h-3.5" />
                    <span>Output</span>
                  </div>
                  {status && (
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                        status === 'Running...'
                          ? 'bg-[#1f6feb]/20 text-[#58a6ff]'
                          : status === 'Execution Finished'
                          ? 'bg-[#238636]/20 text-[#3fb950]'
                          : 'bg-[#f85149]/20 text-[#ff7b72]'
                      }`}
                    >
                      {status}
                    </span>
                  )}
                </div>

                {execMeta && (execMeta.provider || execMeta.time || execMeta.memory) && (
                  <div className="px-3 py-1.5 bg-[#0d1117] border-b border-[#30363d] flex items-center gap-3 text-[11px] text-[#8b949e]">
                    {execMeta.provider && (
                      <span>
                        Engine: <strong className="text-[#e6edf3]">{execMeta.provider}</strong>
                      </span>
                    )}
                    {execMeta.time && <span>Time: {execMeta.time}</span>}
                    {execMeta.memory && <span>Mem: {execMeta.memory}</span>}
                  </div>
                )}

                <div className="flex-1 overflow-auto bg-[#0d1117] p-3">
                  {output ? (
                    <pre className="text-xs font-mono text-[#e6edf3] whitespace-pre-wrap break-words">
                      {output}
                    </pre>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full text-[#6e7681]">
                      <Terminal className="w-7 h-7 mb-2 opacity-40" />
                      <p className="text-xs">Run code (Ctrl+Enter) to see output</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {rightTab === 'chat' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {chatMessages.length === 0 ? (
                  <div className="text-center py-10 text-[#6e7681] text-xs">
                    <MessageSquare className="w-7 h-7 mx-auto mb-2 opacity-40" />
                    <p>No messages yet. Discuss your solution!</p>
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
                  placeholder="Message teammates..."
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

      <footer className="bg-[#161b22] border-t border-[#30363d] px-4 py-1.5 flex items-center justify-between text-[11px] text-[#8b949e] flex-shrink-0">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#58a6ff]" />
            CP / Pair Programming · <strong className="text-[#e6edf3]">{username}</strong>
          </span>
          <span>·</span>
          <span>{collaborators.length} online</span>
        </div>
        <div>Ctrl+S Save · Ctrl+Enter Run</div>
      </footer>
    </div>
  );
}

export default Editor;
