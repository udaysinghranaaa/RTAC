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
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center">
              <Code2 className="h-5 w-5 text-indigo-400" />
            </div>
            <span className="font-bold tracking-tight text-white text-lg">CodeSync</span>
          </div>

          <div className="flex items-center gap-4">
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
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 hover:border-slate-600 px-3.5 py-1.5 text-sm font-medium text-slate-200 transition cursor-pointer"
            >
              <LogOut className="h-4 w-4 text-slate-400" />
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Welcome Banner */}
        <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Welcome back, {user?.name}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Launch a live collaborative interview room or jump straight into an active session.
            </p>
          </div>
        </section>

        {/* Create & Join Room Cards */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Create New Room */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl shadow-black/40 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center">
                  <Sparkles className="h-5 w-5 text-indigo-400" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">Create New Room</h2>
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
                    className="w-full rounded-xl bg-slate-950/80 border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition"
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
                    className="w-full rounded-xl bg-slate-950/80 border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition"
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
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/60 transition cursor-pointer"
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
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl shadow-black/40 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                  <Hash className="h-5 w-5 text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">Join Room</h2>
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
                    className="w-full rounded-xl bg-slate-950/80 border border-slate-800 px-3.5 py-2.5 text-sm font-mono uppercase tracking-widest text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
                  />
                </div>

                <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-3.5 py-3 text-xs text-slate-400 leading-relaxed">
                  Real-time sync connects automatically once you enter the room. Your edits and
                  language selection stay persisted in MongoDB.
                </div>

                <button
                  type="submit"
                  disabled={joining}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-950/60 transition cursor-pointer"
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
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl shadow-black/40">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <FolderCode className="h-5 w-5 text-indigo-400" />
              <h2 className="text-lg font-semibold text-white">Your Recent Rooms</h2>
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
            <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 py-10 px-4 text-center">
              <p className="text-sm text-slate-400">
                You haven&apos;t created any interview rooms yet. Create one above to get started.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {rooms.map((room) => (
                <div
                  key={room.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-sm font-semibold text-white">{room.title}</h3>
                      <span className="rounded-md bg-slate-800 border border-slate-700 px-2 py-0.5 text-xs font-mono text-indigo-300">
                        {room.roomId}
                      </span>
                      <span className="rounded-md bg-slate-950 border border-slate-800 px-2 py-0.5 text-xs font-mono text-slate-300 uppercase">
                        {room.language}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        Created {new Date(room.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/room/${room.roomId}`)}
                    className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 border border-slate-700 hover:border-indigo-500 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:text-white transition cursor-pointer"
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
    </div>
  );
}
