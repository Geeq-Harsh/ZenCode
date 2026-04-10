import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile } from '../types';
import { User as UserIcon, Check, Loader2 } from 'lucide-react';

interface Props {
  user: User;
  onComplete: (profile: UserProfile) => void;
}

export default function ProfileSetup({ user, onComplete }: Props) {
  const [displayName, setDisplayName] = useState(user.displayName || '');
  const [expertise, setExpertise] = useState('Intermediate');
  const [skills, setSkills] = useState('');
  const [likes, setLikes] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    const profile: UserProfile = {
      uid: user.uid,
      displayName,
      email: user.email || '',
      photoURL: user.photoURL || undefined,
      expertise,
      skills: skills.split(',').map(s => s.trim()).filter(s => s),
      likes: likes.split(',').map(s => s.trim()).filter(s => s),
      bio: `I am a ${expertise} developer interested in ${likes}.`
    };

    try {
      await setDoc(doc(db, 'users', user.uid), profile);
      onComplete(profile);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen w-screen flex items-center justify-center bg-[#0a0a0a] text-white p-4">
      <div className="max-w-md w-full bg-[#111] border border-white/10 rounded-2xl p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 bg-blue-600/20 rounded-full flex items-center justify-center mx-auto border border-blue-500/30">
            <UserIcon className="w-8 h-8 text-blue-500" />
          </div>
          <h2 className="text-2xl font-bold">Complete Your Profile</h2>
          <p className="text-gray-400">Tell us about your skills to find the best projects.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-400">Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full bg-black border border-white/10 rounded-lg px-4 py-2 focus:border-blue-500 outline-none transition-colors"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-400">Expertise Level</label>
            <select
              value={expertise}
              onChange={(e) => setExpertise(e.target.value)}
              className="w-full bg-black border border-white/10 rounded-lg px-4 py-2 focus:border-blue-500 outline-none transition-colors"
            >
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
              <option>Expert</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-400">Skills (comma separated)</label>
            <input
              type="text"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              placeholder="React, TypeScript, Node.js"
              className="w-full bg-black border border-white/10 rounded-lg px-4 py-2 focus:border-blue-500 outline-none transition-colors"
            />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-400">Interests / Likes</label>
            <input
              type="text"
              value={likes}
              onChange={(e) => setLikes(e.target.value)}
              placeholder="Web3, AI, Open Source"
              className="w-full bg-black border border-white/10 rounded-lg px-4 py-2 focus:border-blue-500 outline-none transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold rounded-lg flex items-center justify-center space-x-2 transition-all"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
            <span>Finish Setup</span>
          </button>
        </form>
      </div>
    </div>
  );
}
