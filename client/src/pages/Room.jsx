import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  Code2,
  Copy,
  History,
  Loader2,
  Play,
  Terminal,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../utils/api.js';
import { createSocket } from '../utils/socket.js';

const LANGUAGE_OPTIONS = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'python', label: 'Python' },
  { value: 'java', label: 'Java' },
  { value: 'cpp', label: 'C++' },
];

const STATUS_BADGE_STYLES = {
  ACCEPTED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  ERROR: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  TIMEOUT: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
};

const getInitials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const prependUniqueSubmission = (prev, nextSubmission) => {
  if (!nextSubmission?.id) return prev;
  const filtered = prev.filter((item) => item.id !== nextSubmission.id);
  return [nextSubmission, ...filtered].slice(0, 20);
};

export default function Room() {
  const { roomId } = useParams();
  const normalizedRoomId = String(roomId || '').trim().toUpperCase();
  const navigate = useNavigate();
  const { user, token } = useAuth();

  const [roomTitle, setRoomTitle] = useState('Interview Room');
  const [language, setLanguage] = useState('javascript');
  const [code, setCode] = useState('');
  const [participants, setParticipants] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [roomError, setRoomError] = useState('');
  const [copied, setCopied] = useState(false);

  // Phase 3: Execution & Console state
  const [stdin, setStdin] = useState('');
  const [running, setRunning] = useState(false);
  const [activeTab, setActiveTab] = useState('console'); // 'console' | 'history'
  const [activeResult, setActiveResult] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [execError, setExecError] = useState('');

  const socketRef = useRef(null);
  const isRemoteUpdateRef = useRef(false);
  const latestCodeRef = useRef('');

  useEffect(() => {
    let isMounted = true;
    let socketInstance = null;

    const initializeRoom = async () => {
      setLoadingRoom(true);
      setRoomError('');

      try {
        // 1. Validate room & fetch recent submissions in parallel
        const [roomRes, submissionsRes] = await Promise.all([
          api.get(`/rooms/${normalizedRoomId}`),
          api.get(`/execute/submissions/${normalizedRoomId}`).catch(() => ({
            data: { success: true, submissions: [] },
          })),
        ]);
        if (!isMounted) return;

        const fetchedRoom = roomRes.data.room;
        setRoomTitle(fetchedRoom.title || 'Untitled Interview Room');
        setLanguage(fetchedRoom.language || 'javascript');
        latestCodeRef.current = fetchedRoom.code || '';
        setCode(fetchedRoom.code || '');

        const initialSubmissions = submissionsRes.data?.submissions || [];
        setSubmissions(initialSubmissions);
        if (initialSubmissions.length > 0) {
          setActiveResult(initialSubmissions[0]);
        }

        setLoadingRoom(false);

        // 2. Connect authenticated Socket.io client
        socketInstance = createSocket(token);
        socketRef.current = socketInstance;

        socketInstance.on('connect', () => {
          if (!isMounted) return;
          setConnectionStatus('connected');
          socketInstance.emit('room:join', { roomId: normalizedRoomId });
        });

        socketInstance.on('disconnect', () => {
          if (!isMounted) return;
          setConnectionStatus('disconnected');
        });

        socketInstance.on('connect_error', (err) => {
          if (!isMounted) return;
          setConnectionStatus('disconnected');
          setRoomError(err.message || 'Real-time connection failed.');
        });

        socketInstance.on('room:sync', ({ title, code: syncedCode, language: syncedLang }) => {
          if (!isMounted) return;
          if (title) setRoomTitle(title);
          if (syncedLang) setLanguage(syncedLang);
          if (typeof syncedCode === 'string' && syncedCode !== latestCodeRef.current) {
            isRemoteUpdateRef.current = true;
            latestCodeRef.current = syncedCode;
            setCode(syncedCode);
          }
        });

        socketInstance.on('room:users', (usersList) => {
          if (!isMounted || !Array.isArray(usersList)) return;
          setParticipants(usersList);
        });

        socketInstance.on('code:update', ({ code: remoteCode }) => {
          if (!isMounted || typeof remoteCode !== 'string') return;
          if (remoteCode === latestCodeRef.current) return;

          isRemoteUpdateRef.current = true;
          latestCodeRef.current = remoteCode;
          setCode(remoteCode);
        });

        socketInstance.on('language:update', ({ language: remoteLanguage }) => {
          if (!isMounted || !remoteLanguage) return;
          setLanguage(remoteLanguage);
        });

        socketInstance.on('execution:result', ({ submission }) => {
          if (!isMounted || !submission) return;
          setExecError('');
          setActiveResult(submission);
          setSubmissions((prev) => prependUniqueSubmission(prev, submission));
        });

        socketInstance.on('room:error', ({ message }) => {
          if (!isMounted) return;
          setRoomError(message || 'Room error occurred.');
        });

        socketInstance.connect();
      } catch (err) {
        if (!isMounted) return;
        setRoomError(
          err.response?.data?.message || `Unable to load room "${normalizedRoomId}".`
        );
        setLoadingRoom(false);
      }
    };

    if (normalizedRoomId && token) {
      initializeRoom();
    }

    return () => {
      isMounted = false;
      if (socketInstance) {
        socketInstance.emit('room:leave', { roomId: normalizedRoomId });
        socketInstance.disconnect();
      }
      socketRef.current = null;
    };
  }, [normalizedRoomId, token]);

  const handleEditorChange = (value) => {
    const nextCode = value ?? '';

    if (isRemoteUpdateRef.current) {
      isRemoteUpdateRef.current = false;
      latestCodeRef.current = nextCode;
      return;
    }

    if (nextCode === latestCodeRef.current) {
      return;
    }

    latestCodeRef.current = nextCode;
    setCode(nextCode);

    if (socketRef.current?.connected) {
      socketRef.current.emit('code:change', {
        roomId: normalizedRoomId,
        code: nextCode,
      });
    }
  };

  const handleLanguageChange = (e) => {
    const nextLang = e.target.value;
    setLanguage(nextLang);

    if (socketRef.current?.connected) {
      socketRef.current.emit('language:change', {
        roomId: normalizedRoomId,
        language: nextLang,
      });
    }
  };

  const handleRunCode = async () => {
    if (running) return;
    setExecError('');

    const codeToRun = latestCodeRef.current;
    if (!codeToRun.trim()) {
      setExecError('Cannot execute empty code.');
      setActiveTab('console');
      return;
    }

    setRunning(true);
    setActiveTab('console');

    try {
      const { data } = await api.post('/execute', {
        roomId: normalizedRoomId,
        language,
        code: codeToRun,
        stdin,
      });

      if (data?.success && data.submission) {
        setActiveResult(data.submission);
        setSubmissions((prev) => prependUniqueSubmission(prev, data.submission));
      }
    } catch (err) {
      setExecError(
        err.response?.data?.message || 'Failed to execute code. Please try again.'
      );
    } finally {
      setRunning(false);
    }
  };

  const handleSelectSubmission = (submission) => {
    setExecError('');
    setActiveResult(submission);
    setActiveTab('console');
  };

  const handleClearOutput = () => {
    setExecError('');
    setActiveResult(null);
  };

  const handleCopyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(normalizedRoomId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleLeaveRoom = () => {
    if (socketRef.current) {
      socketRef.current.emit('room:leave', { roomId: normalizedRoomId });
      socketRef.current.disconnect();
    }
    navigate('/dashboard');
  };

  if (loadingRoom) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
        <p className="text-sm font-mono">Joining room {normalizedRoomId}...</p>
      </div>
    );
  }

  if (roomError && !code && participants.length === 0) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900/80 p-6 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center">
            <AlertCircle className="h-6 w-6 text-rose-400" />
          </div>
          <h1 className="text-lg font-bold text-white">Room Unavailable</h1>
          <p className="text-sm text-slate-400">{roomError}</p>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const statusMeta = {
    connected: {
      dot: 'bg-emerald-400',
      text: 'text-emerald-300',
      label: 'Connected',
    },
    connecting: {
      dot: 'bg-amber-400 animate-pulse',
      text: 'text-amber-300',
      label: 'Connecting...',
    },
    disconnected: {
      dot: 'bg-rose-400',
      text: 'text-rose-300',
      label: 'Disconnected',
    },
  }[connectionStatus];

  return (
    <div className="h-screen bg-slate-950 text-slate-100 flex flex-col overflow-hidden">
      {/* IDE Header Bar */}
      <header className="h-14 shrink-0 border-b border-slate-800 bg-slate-900/90 px-3 sm:px-5 flex items-center justify-between gap-3">
        {/* Left: Brand, Title & Copyable Room Code */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
            <Code2 className="h-4 w-4 text-indigo-400" />
          </div>

          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-white truncate max-w-[160px] sm:max-w-xs">
              {roomTitle}
            </h1>
          </div>

          <button
            type="button"
            onClick={handleCopyRoomCode}
            title="Copy room invite code"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-2.5 py-1 text-xs font-mono text-indigo-300 transition cursor-pointer shrink-0"
          >
            <span>{normalizedRoomId}</span>
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-400" />
            )}
          </button>
        </div>

        {/* Center / Right Controls */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Language Dropdown */}
          <select
            aria-label="Programming language"
            value={language}
            onChange={handleLanguageChange}
            className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 transition cursor-pointer"
          >
            {LANGUAGE_OPTIONS.map((lang) => (
              <option key={lang.value} value={lang.value}>
                {lang.label}
              </option>
            ))}
          </select>

          {/* Connection Status Indicator */}
          <div className="hidden md:flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/80 px-2.5 py-1 text-xs">
            <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
            <span className={`font-medium ${statusMeta.text}`}>{statusMeta.label}</span>
          </div>

          {/* Active Participants */}
          <div className="hidden sm:flex items-center gap-1.5 pl-1">
            <Users className="h-3.5 w-3.5 text-slate-500 mr-0.5" />
            <div className="flex items-center -space-x-1.5">
              {participants.slice(0, 5).map((participant) => {
                const isSelf = participant.userId === user?.id;
                const isInterviewer = participant.role === 'INTERVIEWER';
                return (
                  <div
                    key={participant.socketId}
                    title={`${participant.name} (${participant.role})${isSelf ? ' • You' : ''}`}
                    className={`h-7 w-7 rounded-full border-2 border-slate-900 flex items-center justify-center text-[10px] font-bold tracking-tight ${
                      isInterviewer
                        ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                        : 'bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-500/40'
                    }`}
                  >
                    {getInitials(participant.name)}
                  </div>
                );
              })}
              {participants.length > 5 && (
                <div className="h-7 w-7 rounded-full border-2 border-slate-900 bg-slate-800 flex items-center justify-center text-[10px] font-mono text-slate-300">
                  +{participants.length - 5}
                </div>
              )}
            </div>
            <span className="text-xs font-mono text-slate-400 ml-1">
              {participants.length}
            </span>
          </div>

          {/* Leave Room */}
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-300 transition cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Leave Room</span>
          </button>
        </div>
      </header>

      {/* Non-blocking socket warning banner */}
      {roomError && (
        <div className="bg-rose-500/10 border-b border-rose-500/30 px-4 py-2 text-xs text-rose-300 flex items-center gap-2 shrink-0">
          <AlertCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
          <span>{roomError}</span>
        </div>
      )}

      {/* Split Workspace: Monaco Editor + Console & Execution Panel */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Collaborative Monaco Editor */}
        <section className="flex-1 min-h-0 min-w-0 bg-[#1e1e1e]">
          <Editor
            height="100%"
            language={language}
            value={code}
            theme="vs-dark"
            onChange={handleEditorChange}
            options={{
              fontSize: 14,
              minimap: { enabled: false },
              automaticLayout: true,
              scrollBeyondLastLine: false,
              tabSize: 2,
              wordWrap: 'on',
              padding: { top: 14, bottom: 14 },
              fontFamily:
                '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            }}
          />
        </section>

        {/* Right / Bottom Panel: Code Execution, STDIN, Output & Submission History */}
        <aside className="h-80 lg:h-auto lg:w-[420px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800 bg-slate-900/90 flex flex-col min-h-0">
          {/* Panel Header + Run Button */}
          <div className="h-12 px-3.5 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1 rounded-lg bg-slate-950/90 p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab('console')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  activeTab === 'console'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                Console
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  activeTab === 'history'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <History className="h-3.5 w-3.5 text-indigo-400" />
                History
                <span className="rounded-full bg-slate-900 px-1.5 py-0.2 text-[10px] font-mono text-slate-300">
                  {submissions.length}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleRunCode}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-emerald-950/60 transition cursor-pointer"
            >
              {running ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Running...
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Run Code
                </>
              )}
            </button>
          </div>

          {/* Panel Body */}
          {activeTab === 'console' ? (
            <div className="flex-1 p-3.5 flex flex-col gap-3.5 min-h-0 overflow-y-auto">
              {/* STDIN Input */}
              <div className="space-y-1.5 shrink-0">
                <label
                  htmlFor="stdin-input"
                  className="block text-[11px] font-mono uppercase tracking-wider text-slate-400"
                >
                  Standard Input (stdin)
                </label>
                <textarea
                  id="stdin-input"
                  rows={3}
                  value={stdin}
                  onChange={(e) => setStdin(e.target.value)}
                  placeholder="Enter custom input passed to stdin..."
                  className="w-full resize-none rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition"
                />
              </div>

              {/* Output Terminal */}
              <div className="flex-1 flex flex-col min-h-[160px] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                      Output
                    </span>
                    {activeResult?.status && (
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-mono font-semibold ${
                          STATUS_BADGE_STYLES[activeResult.status] ||
                          'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {activeResult.status}
                      </span>
                    )}
                    {typeof activeResult?.execTimeMs === 'number' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                        <Clock className="h-3 w-3 text-slate-500" />
                        {activeResult.execTimeMs} ms
                      </span>
                    )}
                  </div>

                  {(activeResult || execError) && (
                    <button
                      type="button"
                      onClick={handleClearOutput}
                      title="Clear output"
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-300 transition cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Clear
                    </button>
                  )}
                </div>

                {execError ? (
                  <div className="flex-1 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-mono text-rose-300 whitespace-pre-wrap overflow-auto">
                    {execError}
                  </div>
                ) : activeResult ? (
                  <div className="flex-1 rounded-xl border border-slate-800 bg-slate-950 p-3 flex flex-col min-h-0">
                    {activeResult.user?.name && (
                      <div className="pb-2 mb-2 border-b border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                        <span>
                          Run by <span className="text-slate-300">{activeResult.user.name}</span> (
                          {activeResult.language})
                        </span>
                        {activeResult.createdAt && (
                          <span>{new Date(activeResult.createdAt).toLocaleTimeString()}</span>
                        )}
                      </div>
                    )}
                    <pre className="flex-1 text-xs font-mono text-slate-200 whitespace-pre-wrap break-words overflow-auto">
                      {activeResult.output || '(Program exited with no output)'}
                    </pre>
                  </div>
                ) : (
                  <div className="flex-1 rounded-xl border border-dashed border-slate-800 bg-slate-950/70 p-4 flex flex-col items-center justify-center text-center">
                    <Terminal className="h-6 w-6 text-slate-600 mb-2" />
                    <p className="text-xs font-medium text-slate-300">Ready to Execute</p>
                    <p className="text-[11px] text-slate-500 mt-1 max-w-[240px]">
                      Click <span className="text-emerald-400 font-medium">Run Code</span> to
                      execute in the sandbox and broadcast output to everyone in this room.
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Submission History Tab */
            <div className="flex-1 p-3.5 overflow-y-auto space-y-2.5">
              {submissions.length === 0 ? (
                <div className="h-full rounded-xl border border-dashed border-slate-800 bg-slate-950/60 p-6 flex flex-col items-center justify-center text-center">
                  <History className="h-6 w-6 text-slate-600 mb-2" />
                  <p className="text-xs font-medium text-slate-300">No submissions yet</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Run code from the Console tab to record room execution history.
                  </p>
                </div>
              ) : (
                submissions.map((sub) => {
                  const isSelected = activeResult?.id === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => handleSelectSubmission(sub)}
                      className={`w-full text-left rounded-xl border p-3 transition cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-500/10 border-indigo-500/50'
                          : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-semibold text-white truncate">
                          {sub.user?.name || 'Participant'}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-mono font-semibold ${
                            STATUS_BADGE_STYLES[sub.status] ||
                            'bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          {sub.status}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                        <span className="uppercase">{sub.language}</span>
                        <span>
                          {sub.execTimeMs} ms ·{' '}
                          {sub.createdAt
                            ? new Date(sub.createdAt).toLocaleTimeString()
                            : ''}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
