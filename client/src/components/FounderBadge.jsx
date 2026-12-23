import { useState } from 'react';
import { Sparkles } from 'lucide-react';

const FOUNDER_HIGHLIGHTS = [
  'Full-Stack Engineering',
  'Real-Time Systems',
  'MERN + Socket.IO + WebRTC',
];

export default function FounderBadge({ compact = false }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (compact) {
    return (
      <div className="inline-flex flex-col sm:flex-row items-center gap-3.5 rounded-2xl bg-white/[0.04] backdrop-blur-xl border border-white/10 hover:border-indigo-400/35 px-4 py-3 shadow-xl shadow-black/40 transition">
        <div className="relative shrink-0">
          <div className="rounded-xl p-[2px] bg-gradient-to-tr from-indigo-500 via-purple-500 to-cyan-400 shadow-md shadow-indigo-500/25">
            {!imgFailed ? (
              <img
                src="/founder-uday.jpg"
                alt="Uday Singh Rana"
                onError={() => setImgFailed(true)}
                className="h-11 w-11 rounded-[10px] object-cover object-top bg-[#0B0F1A]"
              />
            ) : (
              <div className="h-11 w-11 rounded-[10px] bg-[#0B0F1A] flex items-center justify-center text-xs font-bold tracking-wider text-white">
                USR
              </div>
            )}
          </div>
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 border-2 border-[#040711]"
          />
        </div>

        <div className="text-center sm:text-left leading-tight">
          <div className="flex items-center justify-center sm:justify-start gap-2">
            <p className="text-sm font-bold text-white tracking-tight">Uday Singh Rana</p>
            <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 text-[9px] font-mono uppercase tracking-wider text-indigo-300">
              Founder
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Final Year B.Tech Student • CSE (AI &amp; DS)
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto">
      <div className="relative rounded-3xl bg-white/[0.035] backdrop-blur-xl border border-white/10 hover:border-indigo-400/35 p-6 sm:p-10 shadow-2xl shadow-black/70 transition duration-300 overflow-hidden">
        {/* Top subtle shimmer highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/50 to-transparent"
        />

        <div className="flex flex-col md:flex-row items-center gap-8 md:gap-10 text-center md:text-left">
          {/* Left: Portrait Frame */}
          <div className="relative shrink-0">
            <div
              aria-hidden="true"
              className="animate-ring-glow absolute -inset-3 rounded-3xl bg-gradient-to-br from-indigo-500/35 via-violet-500/25 to-cyan-400/35 blur-xl"
            />
            <div className="relative rounded-2xl p-[2px] bg-gradient-to-br from-indigo-500/70 via-violet-500/40 to-cyan-400/60 shadow-2xl shadow-indigo-500/25">
              {!imgFailed ? (
                <img
                  src="/founder-uday.jpg"
                  alt="Uday Singh Rana"
                  onError={() => setImgFailed(true)}
                  className="w-44 h-44 sm:w-52 sm:h-52 rounded-[14px] object-cover object-top bg-[#0B0F1A]"
                />
              ) : (
                <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-[14px] bg-[#0B0F1A] flex items-center justify-center text-3xl font-bold tracking-wider text-white">
                  USR
                </div>
              )}
            </div>
          </div>

          {/* Right: Story & Credentials */}
          <div className="flex-1 min-w-0 space-y-3.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 py-1 text-[11px] font-mono font-semibold uppercase tracking-widest text-indigo-300">
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              Founder &amp; Creator
            </div>

            <div>
              <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Uday Singh Rana
              </h3>
              <p className="text-sm sm:text-base font-medium text-indigo-300/90 mt-1">
                Final Year B.Tech Student • Computer Science &amp; Engineering (AI &amp; DS)
              </p>
            </div>

            <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-2xl mx-auto md:mx-0">
              Passionate full-stack developer building real-time, low-latency developer platforms.
              CodeSync was crafted to make collaborative coding and technical interviews fast,
              focused, and distraction-free.
            </p>

            <div className="pt-1 flex flex-wrap items-center justify-center md:justify-start gap-2">
              {FOUNDER_HIGHLIGHTS.map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-mono text-slate-300"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
