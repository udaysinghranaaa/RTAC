import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Code2,
  KeyRound,
  Layers,
  MessageSquare,
  ShieldCheck,
  Terminal,
  Video,
} from 'lucide-react';
import AnimatedBackdrop from './AnimatedBackdrop.jsx';
import AuthShowcase from './AuthShowcase.jsx';
import FounderBadge from './FounderBadge.jsx';

const CAPABILITIES = [
  {
    title: 'Real-Time Collaborative Editor',
    description:
      'Low-latency Socket.IO-powered Monaco editor with instant synchronization and language switching.',
    icon: Code2,
    accent: 'text-indigo-400 bg-indigo-500/15 border-indigo-400/25',
  },
  {
    title: 'Sandboxed Code Execution',
    description:
      'Run and test code across JavaScript, Python, Java, and C++ with live stdout/stderr right inside the room.',
    icon: Terminal,
    accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-400/25',
  },
  {
    title: 'Peer-to-Peer Video & Audio',
    description:
      'Built-in WebRTC calling with mic/camera controls so interviewers and candidates never leave the tab.',
    icon: Video,
    accent: 'text-cyan-400 bg-cyan-500/15 border-cyan-400/25',
  },
  {
    title: 'In-Room Live Chat & Notes',
    description:
      'Share hints, edge cases, ratings, and AI-assisted code review summaries beside the editor.',
    icon: MessageSquare,
    accent: 'text-violet-400 bg-violet-500/15 border-violet-400/25',
  },
  {
    title: 'Instant Room Architecture',
    description:
      'Spin up isolated, shareable interview rooms with unique 6-character room codes in seconds.',
    icon: Layers,
    accent: 'text-amber-400 bg-amber-500/15 border-amber-400/25',
  },
  {
    title: 'Secure Auth & Persistent Sessions',
    description:
      'JWT-backed access with clean role-based workflows for interviewers and candidates persisted in MongoDB.',
    icon: ShieldCheck,
    accent: 'text-rose-400 bg-rose-500/15 border-rose-400/25',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Create or Join Room',
    description:
      'Generate a unique 6-character room code or paste an invite code to enter an isolated session.',
  },
  {
    step: '02',
    title: 'Code & Communicate Live',
    description:
      'Collaborate in the Monaco editor with live room chat and 1-on-1 WebRTC audio/video calling.',
  },
  {
    step: '03',
    title: 'Execute, Review & Decide',
    description:
      'Run code against custom stdin, inspect submission history, save ratings, and generate an AI review.',
  },
];

export default function AuthLandingLayout({ mode = 'login', children }) {
  const isLogin = mode === 'login';

  return (
    <div id="top" className="relative min-h-screen text-slate-100 overflow-x-hidden flex flex-col">
      <AnimatedBackdrop />

      {/* Sticky Translucent Mini-Navbar */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#040711]/65 border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 h-14 flex items-center justify-between gap-4">
          <a href="#top" className="inline-flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-600 flex items-center justify-center shadow-md shadow-indigo-500/25 ring-1 ring-white/20">
              <Code2 className="h-4 w-4 text-white" />
            </div>
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white">
              CodeSync
            </span>
          </a>

          <nav
            aria-label="Landing sections"
            className="hidden sm:flex items-center gap-6 text-xs sm:text-sm font-medium text-slate-400"
          >
            <a href="#capabilities" className="hover:text-white transition">
              Capabilities
            </a>
            <a href="#workflow" className="hover:text-white transition">
              Workflow
            </a>
            <a href="#founder" className="hover:text-white transition">
              Founder
            </a>
          </nav>

          <Link
            to={isLogin ? '/register' : '/login'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] hover:border-white/20 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
          >
            <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
            {isLogin ? 'Create Account' : 'Sign In'}
          </Link>
        </div>
      </header>

      {/* SECTION 1: Hero + Auth (Above the fold, min-h-screen feel) */}
      <section className="relative z-10 min-h-[calc(100vh-3.5rem)] w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 flex flex-col justify-between">
        <div className="flex-1 flex items-center">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Showcase */}
            <div className="lg:col-span-7">
              <AuthShowcase />
            </div>

            {/* Right Auth Card */}
            <div id="auth-card" className="lg:col-span-5 w-full max-w-lg mx-auto lg:max-w-none">
              {children}
            </div>
          </div>
        </div>

        {/* Scroll Indicator */}
        <div className="pt-8 flex justify-center">
          <a
            href="#capabilities"
            className="animate-gentle-float inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] hover:bg-white/[0.06] hover:border-indigo-400/35 px-4 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition"
          >
            <span>Scroll to explore capabilities</span>
            <ArrowDown className="h-3.5 w-3.5 text-indigo-400" />
          </a>
        </div>
      </section>

      {/* SECTION 2: Platform Capabilities (6-Card Bento Grid) */}
      <section
        id="capabilities"
        className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-16 sm:py-24 scroll-mt-16"
      >
        <div className="max-w-2xl mx-auto text-center mb-12 sm:mb-14 space-y-3">
          <span className="inline-flex items-center rounded-full border border-indigo-400/25 bg-indigo-500/10 px-3 py-1 text-[11px] font-mono font-semibold uppercase tracking-widest text-indigo-300">
            Capabilities
          </span>
          <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
            Everything you need to run seamless technical interviews.
          </h2>
          <p className="text-sm sm:text-base text-slate-400">
            Purpose-built tools for real-time evaluation, execution, and structured feedback.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.title}
                className="group relative rounded-2xl bg-white/[0.03] backdrop-blur-xl border border-white/10 hover:border-indigo-500/40 p-6 shadow-xl shadow-black/40 transition-all duration-300 hover:-translate-y-1 overflow-hidden"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 group-hover:via-indigo-400/50 to-transparent transition"
                />
                <div
                  className={`h-10 w-10 rounded-xl border flex items-center justify-center mb-4 ${cap.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-display text-base sm:text-lg font-bold text-white mb-2">
                  {cap.title}
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">{cap.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 3: How It Works (3-Step Horizontal Flow) */}
      <section
        id="workflow"
        className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-20 scroll-mt-16"
      >
        <div className="max-w-2xl mx-auto text-center mb-12 space-y-3">
          <span className="inline-flex items-center rounded-full border border-cyan-400/25 bg-cyan-500/10 px-3 py-1 text-[11px] font-mono font-semibold uppercase tracking-widest text-cyan-300">
            Workflow
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            From invite to decision in three steps.
          </h2>
        </div>

        <div className="relative">
          {/* Glowing horizontal connector line on desktop */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-11 left-[16%] right-[16%] h-px bg-gradient-to-r from-indigo-500/20 via-violet-400/60 to-cyan-400/20"
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="relative rounded-2xl bg-white/[0.03] backdrop-blur-xl border border-white/10 p-6 text-center lg:text-left shadow-xl shadow-black/40"
              >
                <div className="inline-flex items-center justify-center h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500/25 to-cyan-500/20 border border-indigo-400/35 font-mono text-sm font-bold text-indigo-200 mb-4">
                  {item.step}
                </div>
                <h3 className="font-display text-lg font-bold text-white mb-2">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 4: Editorial Founder Section */}
      <section
        id="founder"
        className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-20 scroll-mt-16"
      >
        <div className="text-center mb-10 space-y-2">
          <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-mono font-semibold uppercase tracking-widest text-slate-300">
            Meet the Founder
          </span>
        </div>
        <FounderBadge />
      </section>

      {/* Minimal Footer */}
      <footer className="relative z-10 border-t border-white/5 bg-[#040711]/70 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-600 flex items-center justify-center">
              <Code2 className="h-3.5 w-3.5 text-white" />
            </div>
            <span className="font-display font-semibold text-white">CodeSync</span>
            <span className="text-slate-600">•</span>
            <span>© 2026 CodeSync</span>
          </div>

          <div className="flex items-center gap-5">
            <Link
              to={isLogin ? '/register' : '/login'}
              className="hover:text-white transition"
            >
              {isLogin ? 'Create Account' : 'Sign In'}
            </Link>
            <a
              href="#top"
              className="inline-flex items-center gap-1 hover:text-white transition"
            >
              <span>Back to top</span>
              <ArrowUp className="h-3.5 w-3.5 text-indigo-400" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
