import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  Check,
  Clock,
  Code2,
  Copy,
  History,
  Loader2,
  MessageSquare,
  Play,
  Save,
  Send,
  Sparkles,
  Star,
  Terminal,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../utils/api.js';
import { createSocket } from '../utils/socket.js';
import VideoCall from '../components/VideoCall.jsx';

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

const appendUniqueChatMessage = (prev, nextMessage) => {
  if (!nextMessage?.id) return prev;
  if (prev.some((msg) => msg.id === nextMessage.id)) return prev;
  return [...prev, nextMessage].slice(-50);
};

function FormattedReviewText({ text }) {
  if (!text) return null;
  const lines = text.split('\n');

  return (
    <div className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={index} className="h-1" />;
        }

        const headingMatch = trimmed.match(/^(?:\d+\.\s*)?\*\*(.+?)\*\*:?(.*)$/);
        if (headingMatch) {
          return (
            <p key={index} className="text-slate-200">
              <span className="font-semibold text-indigo-300">{headingMatch[1]}</span>
              {headingMatch[2] ? `:${headingMatch[2]}` : ''}
            </p>
          );
        }

        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <p key={index} className="pl-3 relative text-slate-300">
              <span className="absolute left-0 text-indigo-400">•</span>
              {trimmed.slice(2)}
            </p>
          );
        }

        return <p key={index}>{trimmed}</p>;
      })}
    </div>
  );
}

export default function Room() {
  const { roomId } = useParams();
  const normalizedRoomId = String(roomId || '').trim().toUpperCase();
  const navigate = useNavigate();
  const { user, token } = useAuth();

  const [roomTitle, setRoomTitle] = useState('Interview Room');
  const [roomHostId, setRoomHostId] = useState(null);
  const [language, setLanguage] = useState('javascript');
  const [code, setCode] = useState('');
  const [participants, setParticipants] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [roomError, setRoomError] = useState('');
  const [copied, setCopied] = useState(false);

  // Panel Tabs: 'console' | 'history' | 'chat' | 'feedback'
  const [activeTab, setActiveTab] = useState('console');

  // Phase 3: Execution & Console state
  const [stdin, setStdin] = useState('');
  const [running, setRunning] = useState(false);
  const [activeResult, setActiveResult] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [execError, setExecError] = useState('');

  // Phase 4: Live Chat state
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  // Phase 4: Feedback & AI Summary state
  const [rating, setRating] = useState(0);
  const [interviewerNote, setInterviewerNote] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [savingFeedback, setSavingFeedback] = useState(false);
  const [feedbackSavedMsg, setFeedbackSavedMsg] = useState('');
  const [feedbackError, setFeedbackError] = useState('');
  const [generatingAi, setGeneratingAi] = useState(false);

  // Phase 5: WebRTC Video Call state
  const [socketInstanceState, setSocketInstanceState] = useState(null);
  const [isCallOpen, setIsCallOpen] = useState(false);
  const [callStatus, setCallStatus] = useState({ inCall: false, hasWaitingPeer: false });

  const socketRef = useRef(null);
  const isRemoteUpdateRef = useRef(false);
  const latestCodeRef = useRef('');
  const activeTabRef = useRef(activeTab);
  const chatEndRef = useRef(null);

  const canEditFeedback = user?.role === 'INTERVIEWER' || (roomHostId && user?.id === roomHostId);

  useEffect(() => {
    activeTabRef.current = activeTab;
    if (activeTab === 'chat') {
      setUnreadChatCount(0);
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, activeTab]);

  useEffect(() => {
    let isMounted = true;
    let socketInstance = null;

    const initializeRoom = async () => {
      setLoadingRoom(true);
      setRoomError('');

      try {
        // 1. Validate room, fetch submissions & feedback in parallel
        const [roomRes, submissionsRes, feedbackRes] = await Promise.all([
          api.get(`/rooms/${normalizedRoomId}`),
          api.get(`/execute/submissions/${normalizedRoomId}`).catch(() => ({
            data: { success: true, submissions: [] },
          })),
          api.get(`/feedback/${normalizedRoomId}`).catch(() => ({
            data: { success: true, feedback: null },
          })),
        ]);
        if (!isMounted) return;

        const fetchedRoom = roomRes.data.room;
        setRoomTitle(fetchedRoom.title || 'Untitled Interview Room');
        setRoomHostId(fetchedRoom.hostId || null);
        setLanguage(fetchedRoom.language || 'javascript');
        latestCodeRef.current = fetchedRoom.code || '';
        setCode(fetchedRoom.code || '');

        const initialSubmissions = submissionsRes.data?.submissions || [];
        setSubmissions(initialSubmissions);
        if (initialSubmissions.length > 0) {
          setActiveResult(initialSubmissions[0]);
        }

        const existingFeedback = feedbackRes.data?.feedback;
        if (existingFeedback) {
          setRating(existingFeedback.rating || 0);
          setInterviewerNote(existingFeedback.interviewerNote || '');
          setAiSummary(existingFeedback.aiSummary || '');
        }

        setLoadingRoom(false);

        // 2. Connect authenticated Socket.io client
        socketInstance = createSocket(token);
        socketRef.current = socketInstance;
        setSocketInstanceState(socketInstance);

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

        socketInstance.on('chat:history', (historyList) => {
          if (!isMounted || !Array.isArray(historyList)) return;
          setChatMessages(historyList);
        });

        socketInstance.on('chat:message', (message) => {
          if (!isMounted || !message) return;
          setChatMessages((prev) => appendUniqueChatMessage(prev, message));
          if (activeTabRef.current !== 'chat' && message.userId !== user?.id) {
            setUnreadChatCount((count) => count + 1);
          }
        });

        socketInstance.on('feedback:updated', ({ feedback }) => {
          if (!isMounted || !feedback) return;
          setRating(feedback.rating || 0);
          setInterviewerNote(feedback.interviewerNote || '');
          setAiSummary(feedback.aiSummary || '');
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
      setSocketInstanceState(null);
    };
  }, [normalizedRoomId, token, user?.id]);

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

  const handleSendChat = (e) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || !socketRef.current?.connected) return;

    socketRef.current.emit('chat:send', {
      roomId: normalizedRoomId,
      text: trimmed,
    });
    setChatInput('');
  };

  const handleSaveFeedback = async (e) => {
    e.preventDefault();
    if (!canEditFeedback || savingFeedback) return;

    setFeedbackError('');
    setFeedbackSavedMsg('');
    setSavingFeedback(true);

    try {
      const { data } = await api.put(`/feedback/${normalizedRoomId}`, {
        interviewerNote,
        rating: rating >= 1 && rating <= 5 ? rating : null,
      });

      if (data?.success && data.feedback) {
        setRating(data.feedback.rating || 0);
        setInterviewerNote(data.feedback.interviewerNote || '');
        setAiSummary(data.feedback.aiSummary || '');
        setFeedbackSavedMsg('Feedback saved');
        setTimeout(() => setFeedbackSavedMsg(''), 2500);
      }
    } catch (err) {
      setFeedbackError(err.response?.data?.message || 'Failed to save feedback.');
    } finally {
      setSavingFeedback(false);
    }
  };

  const handleGenerateAiReview = async () => {
    if (generatingAi) return;
    setFeedbackError('');
    setGeneratingAi(true);

    try {
      const { data } = await api.post(`/feedback/${normalizedRoomId}/ai-summary`);
      if (data?.success && data.feedback) {
        setAiSummary(data.feedback.aiSummary || '');
      }
    } catch (err) {
      setFeedbackError(err.response?.data?.message || 'Failed to generate AI review.');
    } finally {
      setGeneratingAi(false);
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

          <div className="hidden md:flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/80 px-2.5 py-1 text-xs">
            <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
            <span className={`font-medium ${statusMeta.text}`}>{statusMeta.label}</span>
          </div>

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

          {/* Call / Video Toggle */}
          <button
            type="button"
            onClick={() => setIsCallOpen((prev) => !prev)}
            title="Toggle Audio / Video Call"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              callStatus.inCall
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : isCallOpen
                ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25'
                : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Video className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {callStatus.inCall ? 'In Call' : 'Call'}
            </span>
            {!callStatus.inCall && callStatus.hasWaitingPeer && (
              <span className="h-2 w-2 rounded-full bg-sky-400 animate-pulse" />
            )}
          </button>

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

      {/* Split Workspace: Monaco Editor + Console/History/Chat/Feedback Panel */}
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

        {/* Right / Bottom Panel */}
        <aside className="h-96 lg:h-auto lg:w-[440px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800 bg-slate-900/90 flex flex-col min-h-0">
          {/* Panel Header + Run Button */}
          <div className="h-11 px-3.5 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Interview Panel
            </span>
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

          {/* 4 Compact Tabs: Console | History | Chat | Feedback */}
          <div className="px-2.5 py-2 border-b border-slate-800 bg-slate-950/50 grid grid-cols-4 gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('console')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition cursor-pointer ${
                activeTab === 'console'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <Terminal className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Console</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <History className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
              <span className="truncate">History</span>
              <span className="rounded-full bg-slate-900 px-1.5 text-[10px] font-mono text-slate-300">
                {submissions.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition cursor-pointer ${
                activeTab === 'chat'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5 text-sky-400 shrink-0" />
              <span className="truncate">Chat</span>
              {unreadChatCount > 0 && (
                <span className="rounded-full bg-sky-500 px-1.5 text-[10px] font-mono font-bold text-slate-950">
                  {unreadChatCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('feedback')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition cursor-pointer ${
                activeTab === 'feedback'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span className="truncate">Feedback</span>
            </button>
          </div>

          {/* Tab Content */}
          {activeTab === 'console' && (
            <div className="flex-1 p-3.5 flex flex-col gap-3.5 min-h-0 overflow-y-auto">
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
          )}

          {activeTab === 'history' && (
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

          {activeTab === 'chat' && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 p-3.5 overflow-y-auto space-y-3">
                {chatMessages.length === 0 ? (
                  <div className="h-full rounded-xl border border-dashed border-slate-800 bg-slate-950/60 p-6 flex flex-col items-center justify-center text-center">
                    <MessageSquare className="h-6 w-6 text-slate-600 mb-2" />
                    <p className="text-xs font-medium text-slate-300">No messages yet</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Send a message to discuss hints, constraints, or edge cases live.
                    </p>
                  </div>
                ) : (
                  chatMessages.map((msg) => {
                    const isSelf = msg.userId === user?.id;
                    const isInterviewerMsg = msg.role === 'INTERVIEWER';

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 px-1">
                          <span className="text-[11px] font-semibold text-slate-300">
                            {isSelf ? 'You' : msg.name}
                          </span>
                          <span
                            className={`rounded-full border px-1.5 py-0 text-[9px] font-mono uppercase ${
                              isInterviewerMsg
                                ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                            }`}
                          >
                            {msg.role}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {msg.createdAt
                              ? new Date(msg.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                          </span>
                        </div>

                        <div
                          className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed break-words ${
                            isSelf
                              ? 'bg-indigo-600 text-white rounded-br-sm'
                              : 'bg-slate-800/90 border border-slate-700/80 text-slate-100 rounded-bl-sm'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={handleSendChat}
                className="p-3 border-t border-slate-800 bg-slate-950/60 flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  maxLength={500}
                  placeholder="Type a message (Enter to send)..."
                  className="flex-1 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 transition"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || connectionStatus !== 'connected'}
                  className="inline-flex items-center justify-center rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 disabled:cursor-not-allowed p-2 text-white transition cursor-pointer"
                  title="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}

          {activeTab === 'feedback' && (
            <div className="flex-1 p-3.5 overflow-y-auto space-y-4">
              {feedbackError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2.5 text-xs text-rose-300"
                >
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{feedbackError}</span>
                </div>
              )}

              {/* Interviewer Feedback & Star Rating */}
              <form
                onSubmit={handleSaveFeedback}
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Interviewer Evaluation
                  </h3>
                  {!canEditFeedback && (
                    <span className="rounded-md bg-slate-800 border border-slate-700 px-2 py-0.5 text-[10px] font-mono text-slate-400">
                      Read-only
                    </span>
                  )}
                </div>

                {/* 1-5 Star Rating */}
                <div>
                  <span className="block text-[11px] font-mono text-slate-400 mb-1.5">
                    Rating ({rating > 0 ? `${rating}/5` : 'Not rated'})
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((starValue) => {
                      const filled = starValue <= rating;
                      return (
                        <button
                          key={starValue}
                          type="button"
                          disabled={!canEditFeedback}
                          onClick={() => setRating(starValue)}
                          className={`p-1 rounded-md transition ${
                            canEditFeedback ? 'cursor-pointer hover:bg-slate-800' : 'cursor-default'
                          }`}
                          title={`${starValue} star${starValue > 1 ? 's' : ''}`}
                        >
                          <Star
                            className={`h-5 w-5 ${
                              filled
                                ? 'text-amber-400 fill-amber-400'
                                : 'text-slate-600'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label
                    htmlFor="interviewer-note"
                    className="block text-[11px] font-mono text-slate-400 mb-1.5"
                  >
                    Interviewer Notes
                  </label>
                  <textarea
                    id="interviewer-note"
                    rows={4}
                    readOnly={!canEditFeedback}
                    value={interviewerNote}
                    onChange={(e) => setInterviewerNote(e.target.value)}
                    placeholder={
                      canEditFeedback
                        ? 'Record problem-solving approach, communication, and next-step recommendation...'
                        : 'No interviewer feedback saved yet.'
                    }
                    className="w-full resize-none rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>

                {canEditFeedback && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-emerald-400">
                      {feedbackSavedMsg}
                    </span>
                    <button
                      type="submit"
                      disabled={savingFeedback}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                    >
                      {savingFeedback ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Save className="h-3.5 w-3.5" />
                          Save Feedback
                        </>
                      )}
                    </button>
                  </div>
                )}
              </form>

              {/* AI Code Review Summary Card */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bot className="h-4 w-4 text-indigo-400" />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      AI Code Review
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateAiReview}
                    disabled={generatingAi}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 hover:bg-indigo-500/25 disabled:opacity-60 disabled:cursor-not-allowed px-2.5 py-1.5 text-xs font-semibold text-indigo-200 transition cursor-pointer"
                  >
                    {generatingAi ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        Generate AI Review
                      </>
                    )}
                  </button>
                </div>

                {aiSummary ? (
                  <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
                    <FormattedReviewText text={aiSummary} />
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-4 text-center">
                    <p className="text-xs text-slate-400">
                      Click <span className="text-indigo-300 font-medium">Generate AI Review</span>{' '}
                      to evaluate correctness, time/space complexity, code quality, and improvements.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Phase 5: Floating Collapsible WebRTC Audio/Video Call Dock */}
      <VideoCall
        socket={socketInstanceState}
        roomId={normalizedRoomId}
        currentUser={user}
        isOpen={isCallOpen}
        onClose={() => setIsCallOpen(false)}
        onCallStatusChange={setCallStatus}
      />
    </div>
  );
}
