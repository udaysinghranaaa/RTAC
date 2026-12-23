import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  User,
  Video,
  VideoOff,
  X,
} from 'lucide-react';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const getInitials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export default function VideoCall({
  socket,
  roomId,
  currentUser,
  isOpen = true,
  onClose,
  onCallStatusChange,
}) {
  const [inCall, setInCall] = useState(false);
  const [joining, setJoining] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [remotePeer, setRemotePeer] = useState(null);
  const [peerWaiting, setPeerWaiting] = useState(null);
  const [mediaError, setMediaError] = useState('');

  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteSocketIdRef = useRef(null);
  const pendingIceCandidatesRef = useRef([]);
  const inCallRef = useRef(false);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  useEffect(() => {
    inCallRef.current = inCall;
    onCallStatusChange?.({ inCall, hasWaitingPeer: Boolean(peerWaiting) });
  }, [inCall, peerWaiting, onCallStatusChange]);

  // Keep <video> elements bound to streams across collapse/expand
  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream || null;
    }
  }, [localStream, isCollapsed, isOpen]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream || null;
    }
  }, [remoteStream, isCollapsed, isOpen]);

  const closePeerConnection = useCallback(() => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.onicecandidate = null;
      peerConnectionRef.current.ontrack = null;
      peerConnectionRef.current.onconnectionstatechange = null;
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    remoteSocketIdRef.current = null;
    pendingIceCandidatesRef.current = [];
    setRemoteStream(null);
    setRemotePeer(null);
  }, []);

  const stopLocalMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setIsMuted(false);
    setIsCameraOff(false);
  }, []);

  const flushPendingIceCandidates = useCallback(async (pc) => {
    if (!pc || !pc.remoteDescription) return;
    const queued = [...pendingIceCandidatesRef.current];
    pendingIceCandidatesRef.current = [];

    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('[WebRTC] Failed to add queued ICE candidate:', err);
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    (targetSocketId) => {
      closePeerConnection();

      const pc = new RTCPeerConnection(ICE_SERVERS);
      peerConnectionRef.current = pc;
      remoteSocketIdRef.current = targetSocketId;

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      const incomingStream = new MediaStream();

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          setRemoteStream(event.streams[0]);
        } else if (event.track) {
          incomingStream.addTrack(event.track);
          setRemoteStream(new MediaStream(incomingStream.getTracks()));
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && socket && targetSocketId) {
          socket.emit('webrtc:ice-candidate', {
            to: targetSocketId,
            candidate: event.candidate,
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === 'failed' ||
          pc.connectionState === 'closed'
        ) {
          closePeerConnection();
        }
      };

      return pc;
    },
    [closePeerConnection, socket]
  );

  // Register Socket.io WebRTC signaling listeners
  useEffect(() => {
    if (!socket) return undefined;

    const handlePeerReady = async ({ socketId, userId, name, role }) => {
      if (!socketId || socketId === socket.id) return;

      // Remember that a peer is waiting in the call even if we haven't joined yet
      setPeerWaiting({ socketId, userId, name, role });

      if (!inCallRef.current || !localStreamRef.current) {
        return;
      }

      try {
        setRemotePeer({ socketId, userId, name, role });
        const pc = createPeerConnection(socketId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        socket.emit('webrtc:offer', {
          to: socketId,
          offer,
        });
      } catch (err) {
        console.error('[WebRTC] Failed to create offer:', err);
        setMediaError('Failed to initiate peer video connection.');
      }
    };

    const handleOffer = async ({ from, user, offer }) => {
      if (!from || !offer) return;

      setPeerWaiting({ socketId: from, ...user });

      if (!inCallRef.current || !localStreamRef.current) {
        return;
      }

      try {
        setRemotePeer({ socketId: from, ...user });
        const pc = createPeerConnection(from);
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        await flushPendingIceCandidates(pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        socket.emit('webrtc:answer', {
          to: from,
          answer,
        });
      } catch (err) {
        console.error('[WebRTC] Failed to handle offer:', err);
        setMediaError('Failed to answer peer call.');
      }
    };

    const handleAnswer = async ({ from, user, answer }) => {
      if (!from || !answer || !peerConnectionRef.current) return;
      if (remoteSocketIdRef.current && remoteSocketIdRef.current !== from) return;

      try {
        if (user) {
          setRemotePeer({ socketId: from, ...user });
        }
        await peerConnectionRef.current.setRemoteDescription(
          new RTCSessionDescription(answer)
        );
        await flushPendingIceCandidates(peerConnectionRef.current);
      } catch (err) {
        console.error('[WebRTC] Failed to handle answer:', err);
      }
    };

    const handleIceCandidate = async ({ from, candidate }) => {
      if (!candidate || !peerConnectionRef.current) return;
      if (remoteSocketIdRef.current && from && remoteSocketIdRef.current !== from) return;

      if (!peerConnectionRef.current.remoteDescription) {
        pendingIceCandidatesRef.current.push(candidate);
        return;
      }

      try {
        await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('[WebRTC] Error adding ICE candidate:', err);
      }
    };

    const handlePeerLeft = ({ socketId }) => {
      setPeerWaiting((prev) => (prev?.socketId === socketId ? null : prev));
      if (!socketId || remoteSocketIdRef.current === socketId) {
        closePeerConnection();
      }
    };

    socket.on('webrtc:ready', handlePeerReady);
    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice-candidate', handleIceCandidate);
    socket.on('webrtc:peer-left', handlePeerLeft);

    return () => {
      socket.off('webrtc:ready', handlePeerReady);
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice-candidate', handleIceCandidate);
      socket.off('webrtc:peer-left', handlePeerLeft);
    };
  }, [socket, createPeerConnection, closePeerConnection, flushPendingIceCandidates]);

  // Cleanup media & peer connection on unmount
  useEffect(() => {
    return () => {
      if (inCallRef.current && socket?.connected) {
        socket.emit('webrtc:hangup', { roomId });
      }
      closePeerConnection();
      stopLocalMedia();
    };
  }, [socket, roomId, closePeerConnection, stopLocalMedia]);

  const acquireUserMedia = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Your browser does not support camera/microphone access.');
    }

    try {
      return await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    } catch (primaryErr) {
      // Fallback to audio-only if camera is missing/unavailable (still fail on permission denied)
      if (
        primaryErr.name === 'NotFoundError' ||
        primaryErr.name === 'DevicesNotFoundError' ||
        primaryErr.name === 'OverconstrainedError'
      ) {
        try {
          return await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
        } catch {
          throw primaryErr;
        }
      }
      throw primaryErr;
    }
  };

  const handleJoinCall = async () => {
    if (joining || inCall) return;
    setMediaError('');

    if (!socket?.connected) {
      setMediaError('Real-time socket is disconnected. Wait for reconnection.');
      return;
    }

    setJoining(true);
    try {
      const stream = await acquireUserMedia();
      localStreamRef.current = stream;
      setLocalStream(stream);

      const hasVideoTrack = stream.getVideoTracks().length > 0;
      setIsCameraOff(!hasVideoTrack);
      setIsMuted(false);
      setInCall(true);
      inCallRef.current = true;
      setIsCollapsed(false);

      socket.emit('webrtc:ready', { roomId });
    } catch (err) {
      let friendlyMessage = err.message || 'Unable to access camera or microphone.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        friendlyMessage =
          'Camera/microphone permission was denied. Allow access in your browser settings and try again.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        friendlyMessage =
          'No microphone or camera device was detected on this machine.';
      } else if (err.name === 'NotReadableError') {
        friendlyMessage =
          'Camera or microphone is already in use by another application.';
      }
      setMediaError(friendlyMessage);
    } finally {
      setJoining(false);
    }
  };

  const handleEndCall = () => {
    if (socket?.connected) {
      socket.emit('webrtc:hangup', { roomId });
    }
    closePeerConnection();
    stopLocalMedia();
    setInCall(false);
    inCallRef.current = false;
  };

  const handleToggleMute = () => {
    if (!localStreamRef.current) return;
    const nextMuted = !isMuted;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  };

  const handleToggleCamera = () => {
    if (!localStreamRef.current) return;
    const videoTracks = localStreamRef.current.getVideoTracks();
    if (videoTracks.length === 0) return;

    const nextCameraOff = !isCameraOff;
    videoTracks.forEach((track) => {
      track.enabled = !nextCameraOff;
    });
    setIsCameraOff(nextCameraOff);
  };

  if (!isOpen) {
    return null;
  }

  const hasRemoteVideo = Boolean(
    remoteStream && remoteStream.getVideoTracks().some((t) => t.enabled)
  );
  const hasLocalVideo = Boolean(
    localStream && localStream.getVideoTracks().length > 0 && !isCameraOff
  );

  return (
    <div className="fixed bottom-4 left-4 z-30 w-80 sm:w-96 rounded-2xl border border-slate-700/90 bg-slate-900/95 backdrop-blur-md shadow-2xl shadow-black/70 overflow-hidden">
      {/* Header Bar */}
      <div className="h-10 px-3 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`h-2 w-2 rounded-full shrink-0 ${
              inCall
                ? remoteStream
                  ? 'bg-emerald-400'
                  : 'bg-amber-400 animate-pulse'
                : peerWaiting
                ? 'bg-sky-400 animate-pulse'
                : 'bg-slate-500'
            }`}
          />
          <span className="text-xs font-semibold text-slate-200 truncate">
            {inCall
              ? remotePeer
                ? `In Call · ${remotePeer.name}`
                : 'In Call · Waiting for peer'
              : peerWaiting
              ? `${peerWaiting.name} is in call`
              : 'Audio / Video Call'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            title={isCollapsed ? 'Expand call panel' : 'Minimize call panel'}
            className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            {isCollapsed ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Hide call dock"
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      {!isCollapsed && (
        <div className="p-3 space-y-3">
          {mediaError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-2.5 py-2 text-[11px] text-rose-300"
            >
              <AlertCircle className="h-3.5 w-3.5 text-rose-400 shrink-0 mt-0.5" />
              <span>{mediaError}</span>
            </div>
          )}

          {/* Video Tiles */}
          <div className="grid grid-cols-2 gap-2">
            {/* Remote Peer Tile */}
            <div className="relative aspect-video rounded-xl border border-slate-800 bg-slate-950 overflow-hidden flex items-center justify-center">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className={`h-full w-full object-cover ${
                  hasRemoteVideo ? 'block' : 'hidden'
                }`}
              />

              {!hasRemoteVideo && (
                <div className="flex flex-col items-center justify-center text-center px-2">
                  <div className="h-9 w-9 rounded-full bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-xs font-bold text-indigo-200 mb-1">
                    {remotePeer ? getInitials(remotePeer.name) : <User className="h-4 w-4" />}
                  </div>
                  <span className="text-[10px] font-medium text-slate-400 truncate max-w-[120px]">
                    {remotePeer
                      ? remotePeer.name
                      : inCall
                      ? 'Waiting for peer...'
                      : 'Remote Peer'}
                  </span>
                </div>
              )}

              <span className="absolute bottom-1.5 left-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-mono text-slate-200">
                {remotePeer ? remotePeer.name.split(' ')[0] : 'Peer'}
              </span>
            </div>

            {/* Local Self Tile (Always Muted) */}
            <div className="relative aspect-video rounded-xl border border-slate-800 bg-slate-950 overflow-hidden flex items-center justify-center">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`h-full w-full object-cover scale-x-[-1] ${
                  hasLocalVideo ? 'block' : 'hidden'
                }`}
              />

              {!hasLocalVideo && (
                <div className="flex flex-col items-center justify-center text-center px-2">
                  <div className="h-9 w-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-slate-200 mb-1">
                    {getInitials(currentUser?.name || 'You')}
                  </div>
                  <span className="text-[10px] font-medium text-slate-400">
                    {inCall ? 'Camera Off' : 'Preview Off'}
                  </span>
                </div>
              )}

              <span className="absolute bottom-1.5 left-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-mono text-slate-200">
                You {isMuted ? '(Muted)' : ''}
              </span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-between gap-2">
            {!inCall ? (
              <button
                type="button"
                onClick={handleJoinCall}
                disabled={joining}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed px-3 py-2 text-xs font-semibold text-white transition cursor-pointer"
              >
                <Phone className="h-3.5 w-3.5" />
                {joining ? 'Connecting media...' : 'Join Call'}
              </button>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition cursor-pointer ${
                      isMuted
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {isMuted ? (
                      <MicOff className="h-3.5 w-3.5" />
                    ) : (
                      <Mic className="h-3.5 w-3.5" />
                    )}
                    <span>{isMuted ? 'Unmute' : 'Mute'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleCamera}
                    disabled={!localStream || localStream.getVideoTracks().length === 0}
                    title={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer ${
                      isCameraOff
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {isCameraOff ? (
                      <VideoOff className="h-3.5 w-3.5" />
                    ) : (
                      <Video className="h-3.5 w-3.5" />
                    )}
                    <span>Cam</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleEndCall}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3 py-2 text-xs font-semibold text-white transition cursor-pointer"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                  End Call
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
