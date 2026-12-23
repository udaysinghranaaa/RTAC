import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Code2,
  FolderCode,
  Hash,
  Loader2,
  LogOut,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../utils/api.js';
import AnimatedBackdrop from '../components/AnimatedBackdrop.jsx';
import FounderBadge from '../components/FounderBadge.jsx';

const LANGUAGE_OPTIONS = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'python', label: 'Python' },
  { value: 'java', label: 'Java' },
  { value: 'cpp', label: 'C++' },
];

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Create room form state
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState('javascript');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // Join room form state
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  // Recent rooms state
  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState('');

  const isInterviewer = user?.role === 'INTERVIEWER';

  const fetchRooms = useCallback(async () => {
    setLoadingRooms(true);
    setRoomsError('');
    try {
      const { data } = await api.get('/rooms');
      if (data?.success && Array.isArray(data.rooms)) {
        setRooms(data.rooms);
      }
    } catch (err) {
      setRoomsError(err.response?.data?.message || 'Could not load your recent rooms.');
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    setCreateError('');
    setCreating(true);

    try {
      const { data } = await api.post('/rooms', {
        title: title.trim() || undefined,
        language,
      });

      if (data?.success && data.room?.roomId) {
        navigate(`/room/${data.room.roomId}`);
      }
    } catch (err) {
      setCreateError(err.response?.data?.message || 'Failed to create room.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    setJoinError('');

    const normalizedCode = joinCode.trim().toUpperCase();
    if (!normalizedCode) {
      setJoinError('Please enter a 6-character room code.');
      return;
    }

    setJoining(true);
    try {
      const { data } = await api.get(`/rooms/${normalizedCode}`);
      if (data?.success && data.room?.roomId) {
        navigate(`/room/${data.room.roomId}`);
      }
    } catch (err) {
      setJoinError(
        err.response?.data?.message || `Room "${normalizedCode}" could not be found.`
      );
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen text-slate-100 flex flex-col relative overflow-x-hidden">
      <AnimatedBackdrop />

      {/* Top Navbar */}
      <header className="border-b border-white/10 bg-[#0B0F1A]/80 backdrop-blur-xl sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-600 flex items-center justify-center shadow-md shadow-indigo-500/25 ring-1 ring-white/20">
              <Code2 className="h-5 w-5 text-white" />
            </div>
            <span className="font-display font-bold tracking-tight text-white text-lg">
              CodeSync
            </span>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <div className="hidden sm:flex items-center gap-2.5">
              <span className="text-sm text-slate-300 font-medium">{user?.name}</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-mono font-medium border ${
                  isInterviewer
                    ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                    : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                {user?.role}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] hover:border-white/20 px-3.5 py-1.5 text-sm font-medium text-slate-200 transition cursor-pointer"
            >
              <LogOut className="h-4 w-4 text-slate-400" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Welcome Banner */}
        <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Welcome back, {user?.name}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Launch a live collaborative interview room or jump straight into an active session.
            </p>
          </div>
          <span
            className={`sm:hidden self-start inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-mono font-medium border ${
              isInterviewer
                ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
            }`}
          >
            <ShieldCheck className="h-3 w-3" />
            {user?.role}
          </span>
        </section>

        {/* Create & Join Room Cards */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Create New Room */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-6 shadow-2xl shadow-black/50 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-5">
                <div className="h-10 w-10 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center shrink-0">
                  <Sparkles className="h-5 w-5 text-indigo-400" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-white">Create New Room</h2>
                  <p className="text-xs text-slate-400">
                    Start a shared editor and generate a 6-character invite code
                  </p>
                </div>
              </div>

              {createError && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-sm text-rose-300"
                >
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}

              <form onSubmit={handleCreateRoom} className="space-y-4">
                <div>
                  <label
                    htmlFor="room-title"
                    className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
                  >
                    Room Title (Optional)
                  </label>
                  <input
                    id="room-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Senior Frontend Round 1"
                    maxLength={80}
                    className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A]/90 border border-white/10 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-400/70 focus:ring-2 focus:ring-indigo-500/25 transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="room-language"
                    className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
                  >
                    Default Language
                  </label>
                  <select
                    id="room-language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A]/90 border border-white/10 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-indigo-400/70 focus:ring-2 focus:ring-indigo-500/25 transition"
                  >
                    {LANGUAGE_OPTIONS.map((lang) => (
                      <option key={lang.value} value={lang.value}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={creating}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-purple-600 hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 transition cursor-pointer"
                >
                  {creating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating room...
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Create New Room
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* Join Existing Room */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-6 shadow-2xl shadow-black/50 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-5">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
                  <Hash className="h-5 w-5 text-emerald-400" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-white">Join Room</h2>
                  <p className="text-xs text-slate-400">
                    Paste a 6-character room code shared by your interviewer or peer
                  </p>
                </div>
              </div>

              {joinError && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-sm text-rose-300"
                >
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{joinError}</span>
                </div>
              )}

              <form onSubmit={handleJoinRoom} className="space-y-4">
                <div>
                  <label
                    htmlFor="join-code"
                    className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
                  >
                    Room Code
                  </label>
                  <input
                    id="join-code"
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="e.g. AB12CD"
                    maxLength={12}
                    className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A]/90 border border-white/10 px-3.5 py-2.5 text-sm font-mono uppercase tracking-widest text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-500/25 transition"
                  />
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B0F1A]/60 px-3.5 py-3 text-xs text-slate-400 leading-relaxed">
                  Real-time sync connects automatically once you enter the room. Your edits and
                  language selection stay persisted in MongoDB.
                </div>

                <button
                  type="submit"
                  disabled={joining}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-950/60 transition cursor-pointer"
                >
                  {joining ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Joining room...
                    </>
                  ) : (
                    <>
                      Join Room
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* Recent Rooms List */}
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-6 shadow-2xl shadow-black/50">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <FolderCode className="h-5 w-5 text-indigo-400" />
              <h2 className="font-display text-lg font-bold text-white">Your Recent Rooms</h2>
            </div>
            <span className="text-xs font-mono text-slate-400">
              {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}
            </span>
          </div>

          {roomsError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-300">
              {roomsError}
            </div>
          )}

          {loadingRooms ? (
            <div className="py-10 flex items-center justify-center gap-2.5 text-sm text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
              Loading your rooms...
            </div>
          ) : rooms.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-[#0B0F1A]/50 py-10 px-4 text-center">
              <p className="text-sm text-slate-400">
                You haven&apos;t created any interview rooms yet. Create one above to get started.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {rooms.map((room) => (
                <div
                  key={room.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-sm font-semibold text-white">{room.title}</h3>
                      <span className="rounded-md bg-indigo-500/15 border border-indigo-400/25 px-2 py-0.5 text-xs font-mono text-indigo-300">
                        {room.roomId}
                      </span>
                      <span className="rounded-md bg-[#0B0F1A] border border-white/10 px-2 py-0.5 text-xs font-mono text-slate-300 uppercase">
                        {room.language}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Created {new Date(room.createdAt).toLocaleString()}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/room/${room.roomId}`)}
                    className="self-start sm:self-auto min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] hover:bg-indigo-600 border border-white/10 hover:border-indigo-500 px-4 py-2 text-xs font-semibold text-slate-200 hover:text-white transition cursor-pointer"
                  >
                    Rejoin
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Compact Founder Footer */}
      <footer className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-6 pt-2 flex justify-center">
        <FounderBadge compact />
      </footer>
    </div>
  );
}
