import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Code2,
  Copy,
  Loader2,
  Play,
  Terminal,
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

const getInitials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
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
  const [connectionStatus, setConnectionStatus] = useState('connecting'); // connecting | connected | disconnected
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [roomError, setRoomError] = useState('');
  const [copied, setCopied] = useState(false);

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
        // 1. Validate room exists via REST API
        const { data } = await api.get(`/rooms/${normalizedRoomId}`);
        if (!isMounted) return;

        const fetchedRoom = data.room;
        setRoomTitle(fetchedRoom.title || 'Untitled Interview Room');
        setLanguage(fetchedRoom.language || 'javascript');
        latestCodeRef.current = fetchedRoom.code || '';
        setCode(fetchedRoom.code || '');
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

    // Prevent feedback loop when applying remote Socket.io updates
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

      {/* Split Workspace: Monaco Editor + Phase 3 Execution Console Placeholder */}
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

        {/* Right / Bottom Panel Reserved for Phase 3: Code Execution & Console */}
        <aside className="h-56 lg:h-auto lg:w-96 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800 bg-slate-900/80 flex flex-col">
          <div className="h-11 px-4 border-b border-slate-800 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <Terminal className="h-4 w-4 text-emerald-400" />
              Console &amp; Execution
            </div>
            <button
              type="button"
              disabled
              title="Code execution will be enabled in Phase 3"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/30 border border-emerald-500/30 px-2.5 py-1 text-xs font-semibold text-emerald-300/70 cursor-not-allowed"
            >
              <Play className="h-3 w-3" />
              Run Code
            </button>
          </div>

          <div className="flex-1 p-4 flex flex-col justify-between gap-4 overflow-y-auto">
            <div className="space-y-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                Standard Input (stdin)
              </span>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs font-mono text-slate-500">
                Custom input panel coming in Phase 3...
              </div>
            </div>

            <div className="flex-1 flex flex-col space-y-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                Output
              </span>
              <div className="flex-1 rounded-xl border border-dashed border-slate-800 bg-slate-950/70 p-4 flex flex-col items-center justify-center text-center">
                <Terminal className="h-6 w-6 text-slate-600 mb-2" />
                <p className="text-xs font-medium text-slate-300">
                  Phase 3: Code Execution &amp; Console
                </p>
                <p className="text-[11px] text-slate-500 mt-1 max-w-[230px]">
                  Sandboxed execution output, runtime metrics, and submission history will appear
                  here.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
