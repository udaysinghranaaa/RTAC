export default function AnimatedBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-[#040711]"
    >
      {/* Perspective Dot-Grid Matrix with Radial Vignette */}
      <div className="absolute inset-0 bg-dev-matrix opacity-55" />

      {/* Subtle Scanning Light Beam across top hero region */}
      <div className="absolute inset-x-0 top-14 h-px overflow-hidden">
        <div className="animate-scan-beam h-full w-1/2 bg-gradient-to-r from-transparent via-indigo-400/50 to-transparent" />
      </div>

      {/* GPU-Accelerated Drifting Aurora Mesh Orbs */}
      <div
        className="animate-aurora-1 absolute -top-44 left-[6%] h-[540px] w-[540px] rounded-full blur-[135px]"
        style={{ background: 'radial-gradient(circle, rgba(99, 102, 241, 0.18), transparent 70%)' }}
      />
      <div
        className="animate-aurora-2 absolute top-[24%] right-[4%] h-[500px] w-[500px] rounded-full blur-[135px]"
        style={{ background: 'radial-gradient(circle, rgba(139, 92, 246, 0.16), transparent 70%)' }}
      />
      <div
        className="animate-aurora-3 absolute -bottom-40 left-[32%] h-[480px] w-[480px] rounded-full blur-[135px]"
        style={{ background: 'radial-gradient(circle, rgba(6, 182, 212, 0.13), transparent 70%)' }}
      />
    </div>
  );
}
