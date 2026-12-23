import { Code2, Cpu, Users, Video } from 'lucide-react';

const FEATURE_PILLS = [
  { label: 'Real-Time Code Sync', icon: Users },
  { label: 'Integrated Video Call', icon: Video },
  { label: 'Multi-Language Runner', icon: Cpu },
];

export default function AuthShowcase() {
  return (
    <div className="flex flex-col items-center lg:items-start text-center lg:text-left space-y-5 lg:space-y-7">
      {/* Brand Lockup */}
      <div className="animate-fade-in-up inline-flex items-center gap-3">
        <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/30 ring-1 ring-white/25">
          <Code2 className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
        </div>
        <div className="flex items-center gap-2">
          <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            CodeSync
          </span>
          <span className="hidden sm:inline-flex items-center rounded-full border border-indigo-400/25 bg-indigo-500/10 px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-indigo-300">
            Workspace
          </span>
        </div>
      </div>

      {/* Hero Headline & Subheading */}
      <div className="animate-fade-in-up delay-75 space-y-3 max-w-xl">
        <h1 className="font-display text-2xl sm:text-4xl xl:text-[2.75rem] font-extrabold tracking-tight text-white leading-[1.14]">
          Real-Time Collaborative Coding &amp; Technical Interviews.
        </h1>
        <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-lg mx-auto lg:mx-0">
          Low-latency Monaco editing, sandboxed multi-language execution, AI code reviews, and
          peer-to-peer video calling—unified in one distraction-free room.
        </p>
      </div>

      {/* Feature Pills */}
      <div className="animate-fade-in-up delay-150 flex flex-wrap items-center justify-center lg:justify-start gap-2">
        {FEATURE_PILLS.map((item) => {
          const Icon = item.icon;
          return (
            <span
              key={item.label}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] backdrop-blur-md border border-white/10 hover:border-indigo-400/35 px-3 py-1.5 text-xs font-medium text-slate-300 transition"
            >
              <Icon className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
              {item.label}
            </span>
          );
        })}
      </div>

      {/* Floating Mock-Editor Preview Card (Tablet & Desktop; hidden on <640px so Auth form stays above fold) */}
      <div className="animate-fade-in-up delay-225 hidden sm:block w-full max-w-lg lg:max-w-xl pt-1">
        <div className="group relative rounded-2xl p-[1px] bg-gradient-to-br from-indigo-500/35 via-white/10 to-cyan-400/25 shadow-2xl shadow-black/70 transition duration-300 hover:-translate-y-1 hover:from-indigo-400/60 hover:via-violet-400/35 hover:to-cyan-400/50">
          <div className="rounded-[15px] bg-[#0B0F1A]/95 backdrop-blur-xl overflow-hidden text-left">
            {/* Mock Window Header */}
            <div className="h-9 px-4 border-b border-white/10 bg-white/[0.02] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                <span className="ml-2 text-[11px] font-mono text-slate-400">
                  solution.js · room/AB12CD
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-mono text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live Sync
              </div>
            </div>

            {/* 5-Line Syntax-Highlighted Code Snippet + Animated Blinking Caret */}
            <div className="p-4 font-mono text-xs sm:text-[13px] leading-6 overflow-x-auto">
              <div className="flex gap-4">
                <span className="select-none text-slate-600 w-4 text-right">1</span>
                <span>
                  <span className="text-violet-400">function</span>{' '}
                  <span className="text-sky-300">twoSum</span>
                  <span className="text-slate-300">(nums, target) {'{'}</span>
                </span>
              </div>
              <div className="flex gap-4">
                <span className="select-none text-slate-600 w-4 text-right">2</span>
                <span className="pl-4">
                  <span className="text-violet-400">const</span>{' '}
                  <span className="text-indigo-200">seen</span>{' '}
                  <span className="text-slate-400">=</span>{' '}
                  <span className="text-violet-400">new</span>{' '}
                  <span className="text-amber-300">Map</span>
                  <span className="text-slate-300">();</span>
                </span>
              </div>
              <div className="flex gap-4">
                <span className="select-none text-slate-600 w-4 text-right">3</span>
                <span className="pl-4">
                  <span className="text-violet-400">for</span>{' '}
                  <span className="text-slate-300">(</span>
                  <span className="text-violet-400">let</span>{' '}
                  <span className="text-indigo-200">i</span>{' '}
                  <span className="text-slate-400">=</span>{' '}
                  <span className="text-emerald-300">0</span>
                  <span className="text-slate-300">; i &lt; nums.length; i++) {'{'}</span>
                </span>
              </div>
              <div className="flex gap-4">
                <span className="select-none text-slate-600 w-4 text-right">4</span>
                <span className="pl-8">
                  <span className="text-violet-400">if</span>{' '}
                  <span className="text-slate-300">(seen.has(target - nums[i]))</span>{' '}
                  <span className="text-violet-400">return</span>{' '}
                  <span className="text-slate-300">[seen.get(target - nums[i]), i];</span>
                </span>
              </div>
              <div className="flex gap-4">
                <span className="select-none text-slate-600 w-4 text-right">5</span>
                <span className="pl-4 inline-flex items-center text-slate-300">
                  seen.set(nums[i], i);{' '}
                  <span className="text-slate-500 ml-1.5">{'// O(n) time'}</span>
                  <span
                    aria-hidden="true"
                    className="animate-caret ml-1 inline-block h-4 w-[2px] rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)]"
                  />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
