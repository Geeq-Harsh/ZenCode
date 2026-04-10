import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI } from "@google/genai";
import { Send, Bot, Sparkles, Loader2, Code2, Terminal } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

import { FileNode } from '../types';

interface Props {
  projectId: string;
  user: any;
  files: FileNode[];
  activeFileId?: string;
}

export default function AISidebar({ projectId, user, files, activeFileId }: Props) {
  const [messages, setMessages] = useState<{ role: 'user' | 'ai', text: string }[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userText = input;
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: userText }]);
    setLoading(true);

    try {
      // Prepare code context with all files
      let codeContext = "PROJECT FILES:\n\n";
      
      files.filter(f => f.type === 'file').forEach(f => {
        const isActive = f.id === activeFileId;
        codeContext += `FILE: ${f.name} ${isActive ? '(CURRENTLY OPEN)' : ''}\n`;
        codeContext += `\`\`\`${f.language}\n${f.content}\n\`\`\`\n\n`;
      });

      const systemInstruction = `You are an expert coding assistant for ZenCode IDE. Help the user with code snippets, debugging, and architectural advice. 
Keep responses concise and use markdown for code blocks. Refer to the IDE as ZenCode.
You have COMPLETE access to the user's project files provided below. 
Analyze the code to provide accurate help without asking the user to paste it.

${codeContext}`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [{ role: 'user', parts: [{ text: userText }] }],
        config: {
          systemInstruction: systemInstruction,
        },
      });

      const aiText = response.text || "I couldn't generate a response.";
      setMessages(prev => [...prev, { role: 'ai', text: aiText }]);
    } catch (error: any) {
      console.error("AI Error:", error);
      const errorMessage = error.message?.includes('API key') 
        ? "Invalid API key. Please check your settings." 
        : "Sorry, I encountered an error. Please try again.";
      setMessages(prev => [...prev, { role: 'ai', text: errorMessage }]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  return (
    <div className="h-full flex flex-col glass-panel border-l border-white/5 z-10">
      <div className="p-4 border-b border-white/5 flex items-center space-x-2 bg-white/5">
        <div className="w-6 h-6 bg-purple-600/20 rounded flex items-center justify-center border border-purple-500/30">
          <Sparkles className="w-3 h-3 text-purple-400" />
        </div>
        <span className="font-bold text-sm tracking-tight">AI Assistant</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-4 px-4">
            <Bot className="w-12 h-12 text-blue-500/20" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-gray-400">How can I help you today?</p>
              <p className="text-xs text-gray-600">Ask me to explain code, write functions, or debug errors.</p>
            </div>
            <div className="grid grid-cols-1 gap-2 w-full">
              {["Explain this function", "Refactor for performance", "Add error handling"].map((suggestion) => (
                <button 
                  key={suggestion}
                  onClick={() => setInput(suggestion)}
                  className="text-left px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/5 rounded-lg text-[10px] text-gray-400 transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div className={`max-w-full px-3 py-2 rounded-xl text-xs leading-relaxed ${
              msg.role === 'user' 
                ? 'bg-blue-600 text-white' 
                : 'bg-white/5 text-gray-300 border border-white/10'
            }`}>
              <div className="markdown-body prose prose-invert prose-xs">
                <ReactMarkdown>{msg.text}</ReactMarkdown>
              </div>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex items-center space-x-2 text-gray-500">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span className="text-[10px] uppercase tracking-widest font-bold">Thinking...</span>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      <form onSubmit={handleSend} className="p-4 border-t border-white/10">
        <div className="relative">
          <textarea 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend(e);
              }
            }}
            placeholder="Ask AI..."
            rows={1}
            className="w-full bg-black border border-white/10 rounded-xl pl-4 pr-10 py-2.5 text-xs focus:border-blue-500 outline-none resize-none transition-all"
          />
          <button 
            type="submit"
            disabled={loading}
            className="absolute right-2 bottom-2 p-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg text-white transition-colors"
          >
            <Send className="w-3 h-3" />
          </button>
        </div>
      </form>
    </div>
  );
}
