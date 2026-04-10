import { useState, useEffect, useRef } from 'react';
import { Video, Mic, MicOff, VideoOff, PhoneOff, User, Loader2 } from 'lucide-react';
import * as Y from 'yjs';
import { WebrtcProvider } from 'y-webrtc';
import { motion } from 'motion/react';

interface Props {
  projectId: string;
  user: any;
  isFloating?: boolean;
}

export default function VideoCall({ projectId, user, isFloating }: Props) {
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isIframe, setIsIframe] = useState(false);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, { stream: MediaStream, name: string }>>(new Map());
  
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const providerRef = useRef<WebrtcProvider | null>(null);

  useEffect(() => {
    setIsIframe(window.self !== window.top);
  }, []);

  const createPeerConnection = (peerId: string, isInitiator: boolean) => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && providerRef.current) {
        providerRef.current.awareness.setLocalStateField(`signal-${peerId}`, {
          type: 'candidate',
          candidate: event.candidate,
          from: providerRef.current.awareness.clientID
        });
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams[0];
      const peerInfo = providerRef.current?.awareness.getStates().get(parseInt(peerId))?.user;
      setRemoteStreams(prev => {
        const next = new Map(prev);
        next.set(peerId, { stream, name: peerInfo?.name || 'Remote Peer' });
        return next;
      });
    };

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }

    peersRef.current.set(peerId, pc);
    return pc;
  };

  const setupMedia = async () => {
    setLoading(true);
    setError(null);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Your browser does not support media devices or is restricting access. Try opening the app in a new tab.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: { ideal: 640 }, height: { ideal: 360 } }, 
        audio: true 
      });
      
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      // Setup Yjs for signaling
      const ydoc = new Y.Doc();
      const provider = new WebrtcProvider(`zencode-video-${projectId}`, ydoc);
      providerRef.current = provider;

      provider.awareness.setLocalStateField('user', {
        name: user.displayName || user.email?.split('@')[0] || 'Anonymous',
        id: provider.awareness.clientID
      });

      provider.awareness.on('change', async () => {
        const states = provider.awareness.getStates();
        const myId = provider.awareness.clientID;

        states.forEach((state: any, clientId: number) => {
          if (clientId === myId) return;
          const peerId = clientId.toString();

          // If new peer, initiate connection if my ID is smaller (simple tie-breaker)
          if (!peersRef.current.has(peerId)) {
            if (myId < clientId) {
              const pc = createPeerConnection(peerId, true);
              pc.createOffer().then(offer => {
                pc.setLocalDescription(offer);
                provider.awareness.setLocalStateField(`signal-${peerId}`, {
                  type: 'offer',
                  offer,
                  from: myId
                });
              });
            } else {
              createPeerConnection(peerId, false);
            }
          }

          // Handle signaling messages
          const signal = state[`signal-${myId}`];
          if (signal && signal.from === clientId) {
            const pc = peersRef.current.get(peerId);
            if (pc) {
              if (signal.type === 'offer' && pc.signalingState === 'stable') {
                pc.setRemoteDescription(new RTCSessionDescription(signal.offer)).then(() => {
                  pc.createAnswer().then(answer => {
                    pc.setLocalDescription(answer);
                    provider.awareness.setLocalStateField(`signal-${peerId}`, {
                      type: 'answer',
                      answer,
                      from: myId
                    });
                  });
                });
              } else if (signal.type === 'answer' && pc.signalingState === 'have-local-offer') {
                pc.setRemoteDescription(new RTCSessionDescription(signal.answer));
              } else if (signal.type === 'candidate') {
                pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(e => console.error(e));
              }
            }
          }
        });

        // Cleanup disconnected peers
        peersRef.current.forEach((_, peerId) => {
          if (!states.has(parseInt(peerId))) {
            peersRef.current.get(peerId)?.close();
            peersRef.current.delete(peerId);
            setRemoteStreams(prev => {
              const next = new Map(prev);
              next.delete(peerId);
              return next;
            });
          }
        });
      });

      setLoading(false);
    } catch (err: any) {
      console.error("ZenCode Video: Failed to get media devices:", err);
      setError(err.message || "Failed to access camera/mic.");
      setLoading(false);
    }
  };

  useEffect(() => {
    setupMedia();

    return () => {
      localStreamRef.current?.getTracks().forEach(track => track.stop());
      peersRef.current.forEach(pc => pc.close());
      providerRef.current?.destroy();
    };
  }, []);

  useEffect(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach(track => track.enabled = !isMuted);
      localStreamRef.current.getVideoTracks().forEach(track => track.enabled = !isVideoOff);
    }
  }, [isMuted, isVideoOff]);

  const RemoteVideo = ({ stream, name }: { stream: MediaStream, name: string }) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    useEffect(() => {
      if (videoRef.current) videoRef.current.srcObject = stream;
    }, [stream]);
    return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.9, rotateY: -10 }}
        animate={{ opacity: 1, scale: 1, rotateY: 0 }}
        className="relative aspect-video bg-[#111] rounded-2xl overflow-hidden border border-white/10 shadow-xl card-3d"
      >
        <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
        <div className="absolute bottom-2 left-2 px-2 py-0.5 bg-black/50 backdrop-blur-md rounded text-[9px] font-bold border border-white/10">
          {name}
        </div>
      </motion.div>
    );
  };

  if (isFloating) {
    return (
      <div className="flex-1 flex flex-col bg-transparent relative overflow-hidden">
        <div className="flex-1 relative grid grid-cols-1 gap-2 overflow-y-auto p-2 perspective-container">
          {/* Local Video */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative aspect-video bg-gray-900 rounded-xl overflow-hidden border border-white/5 shadow-lg card-3d"
          >
            {loading ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
              </div>
            ) : isVideoOff ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <User className="w-6 h-6 text-gray-700" />
              </div>
            ) : (
              <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-full object-cover mirror" />
            )}
            <div className="absolute bottom-1 left-1 px-1.5 py-0.5 bg-black/50 backdrop-blur-md rounded text-[8px] font-bold border border-white/5">You</div>
          </motion.div>

          {/* Remote Videos */}
          {Array.from(remoteStreams.entries()).map(([id, { stream, name }]) => (
            <RemoteVideo key={id} stream={stream} name={name} />
          ))}
          
          {remoteStreams.size === 0 && !loading && (
            <div className="flex-1 flex items-center justify-center p-4 text-center opacity-40">
              <p className="text-[9px] text-gray-500 uppercase tracking-widest font-bold">Waiting for others...</p>
            </div>
          )}
        </div>
        
        <div className="h-12 flex items-center justify-center space-x-3 bg-white/5 backdrop-blur-md border-t border-white/5 shrink-0">
          <button onClick={() => setIsMuted(!isMuted)} className={`p-2 rounded-xl transition-all hover:scale-110 active:scale-95 ${isMuted ? 'bg-red-600 shadow-lg shadow-red-600/20' : 'bg-white/10 hover:bg-white/20'}`}>
            {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>
          <button onClick={() => setIsVideoOff(!isVideoOff)} className={`p-2 rounded-xl transition-all hover:scale-110 active:scale-95 ${isVideoOff ? 'bg-red-600 shadow-lg shadow-red-600/20' : 'bg-white/10 hover:bg-white/20'}`}>
            {isVideoOff ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
          </button>
          <button onClick={() => setError("Call ended")} className="p-2 bg-red-600 rounded-xl hover:scale-110 active:scale-95 shadow-lg shadow-red-600/20">
            <PhoneOff className="w-3.5 h-3.5" />
          </button>
        </div>
        <style>{`.mirror { transform: rotateY(180deg); }`}</style>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-transparent p-6 relative perspective-container">
      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 overflow-y-auto">
        {/* Local Video */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.9, rotateY: 10 }}
          animate={{ opacity: 1, scale: 1, rotateY: 0 }}
          className="relative aspect-video bg-[#111] rounded-3xl overflow-hidden border border-white/10 shadow-2xl card-3d"
        >
          {loading ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
            </div>
          ) : isVideoOff ? (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
              <User className="w-12 h-12 text-gray-700" />
            </div>
          ) : (
            <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-full object-cover mirror" />
          )}
          <div className="absolute bottom-4 left-4 px-3 py-1 bg-black/50 backdrop-blur-md rounded-lg text-xs font-bold border border-white/10">You</div>
        </motion.div>

        {/* Remote Videos */}
        {Array.from(remoteStreams.entries()).map(([id, { stream, name }]) => (
          <RemoteVideo key={id} stream={stream} name={name} />
        ))}

        {remoteStreams.size === 0 && !loading && (
          <div className="aspect-video bg-white/5 backdrop-blur-sm rounded-3xl border border-dashed border-white/10 flex flex-col items-center justify-center space-y-3 opacity-30">
            <User className="w-10 h-10" />
            <p className="text-sm font-bold uppercase tracking-widest">Waiting for others...</p>
          </div>
        )}
      </div>

      <div className="h-24 flex items-center justify-center space-x-6 shrink-0">
        <button onClick={() => setIsMuted(!isMuted)} className={`p-4 rounded-2xl transition-all hover:scale-110 active:scale-95 shadow-xl ${isMuted ? 'bg-red-600 shadow-red-600/20' : 'bg-white/5 hover:bg-white/10 border border-white/10'}`}>
          {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>
        <button onClick={() => setIsVideoOff(!isVideoOff)} className={`p-4 rounded-2xl transition-all hover:scale-110 active:scale-95 shadow-xl ${isVideoOff ? 'bg-red-600 shadow-red-600/20' : 'bg-white/5 hover:bg-white/10 border border-white/10'}`}>
          {isVideoOff ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
        </button>
        <button onClick={() => setError("Call ended")} className="p-4 bg-red-600 rounded-2xl hover:scale-110 active:scale-95 shadow-xl shadow-red-600/20 transition-all">
          <PhoneOff className="w-6 h-6" />
        </button>
      </div>
      <style>{`.mirror { transform: rotateY(180deg); }`}</style>
    </div>
  );
}
