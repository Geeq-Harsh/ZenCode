import React, { useState, useEffect, useRef } from 'react';
import { collection, query, orderBy, limit, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile, ChatMessage } from '../types';
import { Send, User as UserIcon, Loader2, MessageSquare, Video, ExternalLink } from 'lucide-react';
import { motion } from 'motion/react';

interface Props {
  projectId: string;
  user: any;
  profile: UserProfile;
}

export default function Chat({ projectId, user, profile }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'projects', projectId, 'messages'),
      orderBy('timestamp', 'asc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChatMessage));
      setMessages(msgs);
      setLoading(false);
      setTimeout(() => {
        scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `projects/${projectId}/messages`);
    });

    return () => unsubscribe();
  }, [projectId]);

  const sendMessage = async (text: string) => {
    if (!text.trim()) return;

    const messageData = {
      projectId,
      senderId: user.uid,
      senderName: profile.displayName,
      text: text,
      timestamp: serverTimestamp()
    };

    try {
      await addDoc(collection(db, 'projects', projectId, 'messages'), messageData);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `projects/${projectId}/messages`);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(newMessage);
    setNewMessage('');
  };

  const startGoogleMeet = () => {
    const meetUrl = 'https://meet.google.com/new';
    window.open(meetUrl, '_blank');
    sendMessage(`🚀 I've started a Google Meet! Join here: ${meetUrl}`);
  };

  return (
    <div className="flex-1 flex flex-col bg-transparent">
      {/* Chat Header with Google Meet Button */}
      <div className="px-4 py-3 border-b border-white/5 flex items-center justify-between bg-white/5 backdrop-blur-md">
        <div className="flex items-center space-x-2">
          <MessageSquare className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Room Chat</span>
        </div>
        <button 
          onClick={startGoogleMeet}
          className="flex items-center space-x-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold transition-all hover:scale-105 active:scale-95 shadow-lg shadow-blue-600/20"
        >
          <Video className="w-3 h-3" />
          <span>Start Google Meet</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {loading ? (
          <div className="h-full flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-gray-500 space-y-2">
            <MessageSquare className="w-8 h-8 opacity-20" />
            <p className="text-sm">No messages yet. Start the conversation!</p>
          </div>
        ) : (
          messages.map((msg) => (
            <motion.div 
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              key={msg.id} 
              className={`flex flex-col ${msg.senderId === user.uid ? 'items-end' : 'items-start'}`}
            >
              <div className="flex items-center space-x-2 mb-1 px-2">
                <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">{msg.senderName}</span>
              </div>
              <div 
                className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm shadow-lg ${
                  msg.senderId === user.uid 
                    ? 'bg-blue-600/90 text-white rounded-tr-none border border-blue-400/20' 
                    : 'bg-white/5 text-gray-200 rounded-tl-none border border-white/10 backdrop-blur-md'
                }`}
              >
                {msg.text.includes('https://meet.google.com') ? (
                  <div className="flex flex-col space-y-2">
                    <span>{msg.text.split('https://')[0]}</span>
                    <a 
                      href={msg.text.match(/https:\/\/[^\s]+/)?.[0]} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="flex items-center space-x-2 p-2 bg-white/10 rounded-xl border border-white/10 hover:bg-white/20 transition-all text-blue-300 font-bold"
                    >
                      <Video className="w-4 h-4" />
                      <span>Join Google Meet</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ) : (
                  msg.text
                )}
              </div>
            </motion.div>
          ))
        )}
        <div ref={scrollRef} />
      </div>

      <form onSubmit={handleFormSubmit} className="p-4 border-t border-white/5 bg-white/5 backdrop-blur-md">
        <div className="relative">
          <input 
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type a message..."
            className="w-full bg-black/40 border border-white/10 rounded-2xl pl-6 pr-12 py-3 text-sm focus:border-blue-500 outline-none transition-all placeholder:text-gray-600"
          />
          <button 
            type="submit"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-blue-600 hover:bg-blue-700 rounded-xl text-white transition-all hover:scale-110 active:scale-95 shadow-lg shadow-blue-600/20"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
