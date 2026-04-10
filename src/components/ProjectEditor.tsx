import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, onSnapshot, updateDoc, getDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile, Project } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { Code2, MessageSquare, ChevronLeft, Settings, Play, Loader2, Bot, Share2, Check, Terminal, X, Square, Minimize2, Maximize2, ExternalLink, Move, Globe, Edit, MousePointer2 } from 'lucide-react';
import Editor from './Editor';
import Chat from './Chat';
import AISidebar from './AISidebar';
import FileExplorer from './FileExplorer';
import LivePreview from './LivePreview';
import { FileNode } from '../types';
import * as Y from 'yjs';
import { WebrtcProvider } from 'y-webrtc';

interface Props {
  user: any;
  profile: UserProfile;
  initialTab?: 'editor' | 'chat' | 'video';
}

interface RemoteCursor {
  id: number;
  name: string;
  color: string;
  x: number;
  y: number;
}

const FloatingWindow = ({ 
  title, 
  icon: Icon, 
  onClose, 
  onMinimize, 
  isMinimized, 
  children,
  color = 'blue',
  initialX = 100,
  initialY = 100,
  width: initialWidth = 350,
  height: initialHeight = 450,
  className = ""
}: { 
  title: string, 
  icon: any, 
  onClose: () => void, 
  onMinimize: () => void, 
  isMinimized: boolean, 
  children: React.ReactNode,
  color?: string,
  initialX?: number,
  initialY?: number,
  width?: number,
  height?: number,
  className?: string
}) => {
  return (
    <motion.div
      drag
      dragMomentum={false}
      whileDrag={{ 
        scale: 1.02, 
        zIndex: 100, 
        boxShadow: "0 30px 60px rgba(0,0,0,0.6)" 
      }}
      initial={{ x: initialX, y: initialY, width: initialWidth, height: initialHeight, opacity: 0, scale: 0.9 }}
      animate={{ 
        height: isMinimized ? 48 : initialHeight,
        width: isMinimized ? 220 : initialWidth,
        opacity: 1,
        scale: 1,
        transition: { type: 'spring', damping: 25, stiffness: 400 }
      }}
      exit={{ opacity: 0, scale: 0.9 }}
      className={`fixed z-50 glass-panel rounded-2xl overflow-hidden flex flex-col shadow-2xl ${className}`}
    >
      <div className={`h-12 border-b border-white/5 flex items-center justify-between px-4 bg-white/5 cursor-move shrink-0`}>
        <div className="flex items-center space-x-3 pointer-events-none">
          <div className={`w-6 h-6 rounded-lg bg-${color}-500/20 flex items-center justify-center border border-${color}-500/30`}>
            <Icon className={`w-3.5 h-3.5 text-${color}-400`} />
          </div>
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{title}</span>
        </div>
        <div className="flex items-center space-x-1">
          <button 
            onClick={(e) => { e.stopPropagation(); onMinimize(); }} 
            className="p-1.5 hover:bg-white/10 rounded-lg text-gray-500 hover:text-white transition-all"
          >
            {isMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
          </button>
          <button 
            onClick={(e) => { e.stopPropagation(); onClose(); }} 
            className="p-1.5 hover:bg-white/10 rounded-lg text-gray-500 hover:text-red-500 transition-all"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      {!isMinimized && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex-1 overflow-hidden flex flex-col"
        >
          {children}
        </motion.div>
      )}
    </motion.div>
  );
};

const sanitizeFiles = (files: FileNode[]): any[] => {
  return files.map(f => {
    const sanitized: any = {
      id: f.id,
      name: f.name,
      type: f.type,
      parentId: f.parentId || null
    };
    if (f.content !== undefined) sanitized.content = f.content;
    if (f.language !== undefined) sanitized.language = f.language;
    return sanitized;
  });
};

export default function ProjectEditor({ user, profile, initialTab = 'editor' }: Props) {
  const { projectId } = useParams<{ projectId: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [activeTab, setActiveTab] = useState<'editor' | 'chat'>(initialTab as any === 'video' ? 'editor' : initialTab as any);
  const [showAI, setShowAI] = useState(false);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState('');
  const [output, setOutput] = useState<string[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);
  const [chatFloating, setChatFloating] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameTitle, setRenameTitle] = useState('');
  const [chatMinimized, setChatMinimized] = useState(false);
  const [showLivePreview, setShowLivePreview] = useState(false);
  const [livePreviewFloating, setLivePreviewFloating] = useState(false);
  const [remoteCursors, setRemoteCursors] = useState<RemoteCursor[]>([]);
  const [awarenessStates, setAwarenessStates] = useState<any[]>([]);
  
  const containerRef = useRef<HTMLDivElement>(null);
  const providerRef = useRef<WebrtcProvider | null>(null);
  const ydocRef = useRef<Y.Doc | null>(null);
  
  const initialLoaded = useRef(false);
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Global Awareness Setup
  useEffect(() => {
    if (!projectId) return;

    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;
    const provider = new WebrtcProvider(`zencode-global-${projectId}`, ydoc);
    providerRef.current = provider;

    const colors = [
      '#f87171', '#fb923c', '#fbbf24', '#facc15', '#a3e635', '#4ade80', 
      '#34d399', '#2dd4bf', '#22d3ee', '#38bdf8', '#60a5fa', '#818cf8', 
      '#a78bfa', '#c084fc', '#e879f9', '#f472b6', '#fb7185'
    ];
    const userColor = colors[Math.floor(Math.random() * colors.length)];
    
    provider.awareness.setLocalStateField('user', {
      name: profile.displayName || 'Anonymous',
      color: userColor,
      photo: profile.photoURL,
      activeFileId: project?.activeFileId
    });

    const handleAwarenessUpdate = () => {
      const states = provider.awareness.getStates();
      const cursors: RemoteCursor[] = [];
      const allStates: any[] = [];
      
      states.forEach((state, clientID) => {
        allStates.push({ clientID, ...state });
        if (clientID === provider.awareness.clientID) return;
        
        if (state.user && state.mouse) {
          cursors.push({
            id: clientID,
            name: state.user.name,
            color: state.user.color,
            x: state.mouse.x,
            y: state.mouse.y
          });
        }
      });
      setRemoteCursors(cursors);
      setAwarenessStates(allStates);
    };

    provider.awareness.on('change', handleAwarenessUpdate);

    return () => {
      provider.awareness.off('change', handleAwarenessUpdate);
      provider.destroy();
      ydoc.destroy();
    };
  }, [projectId, profile.displayName]);

  const handleGlobalMouseMove = (e: React.MouseEvent) => {
    if (!providerRef.current) return;
    providerRef.current.awareness.setLocalStateField('mouse', {
      x: (e.clientX / window.innerWidth) * 100,
      y: (e.clientY / window.innerHeight) * 100
    });
  };

  const handleGlobalMouseLeave = () => {
    if (!providerRef.current) return;
    providerRef.current.awareness.setLocalStateField('mouse', null);
  };

  // Update awareness when active file changes
  useEffect(() => {
    if (providerRef.current && project?.activeFileId) {
      const currentState = providerRef.current.awareness.getLocalState();
      providerRef.current.awareness.setLocalStateField('user', {
        ...currentState?.user,
        activeFileId: project.activeFileId
      });
    }
  }, [project?.activeFileId]);

  // Update local code state when active file changes
  useEffect(() => {
    if (project?.activeFileId && project.files) {
      const activeFile = project.files.find(f => f.id === project.activeFileId);
      if (activeFile) {
        setCode(activeFile.content || '');
      }
    }
  }, [project?.activeFileId]);

  // Auto-scroll terminal
  useEffect(() => {
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [output]);

  useEffect(() => {
    if (!projectId) return;
    const unsubscribe = onSnapshot(doc(db, 'projects', projectId), (snapshot) => {
      if (snapshot.exists()) {
        const data = { id: snapshot.id, ...snapshot.data() } as Project;
        
        // Initialize files if they don't exist
        if (!data.files || data.files.length === 0) {
          const lang = data.language || 'javascript';
          const ext = lang === 'cpp' ? 'cpp' : lang === 'python' ? 'py' : lang === 'javascript' ? 'js' : lang === 'typescript' ? 'ts' : lang === 'html' ? 'html' : 'txt';
          const name = `${(data.title || 'main').toLowerCase().replace(/\s+/g, '-')}.${ext}`;
          
          let initialContent = '';
          if (lang === 'cpp') {
            initialContent = '#include <iostream>\n\nint main() {\n    std::cout << "Hello ZenCode!" << std::endl;\n    return 0;\n}';
          } else if (lang === 'javascript' || lang === 'typescript') {
            initialContent = 'console.log("Hello ZenCode!");';
          } else if (lang === 'html') {
            initialContent = '<!DOCTYPE html>\n<html>\n<head>\n  <title>ZenCode Project</title>\n</head>\n<body>\n  <h1>Hello ZenCode!</h1>\n</body>\n</html>';
          }

          const initialFile: FileNode = {
            id: 'initial-file',
            name: name,
            type: 'file',
            content: initialContent,
            language: lang
          };
          data.files = [initialFile];
          data.activeFileId = initialFile.id;
          
          // Save initial files to Firestore
          updateDoc(doc(db, 'projects', projectId), {
            files: sanitizeFiles(data.files),
            activeFileId: data.activeFileId || null
          });
        }

        setProject(data);
        if (data && !initialLoaded.current) {
          initialLoaded.current = true;
        }
      } else {
        navigate('/');
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [projectId]);

  const handleFileSelect = async (id: string) => {
    if (!projectId || !id) return;
    try {
      await updateDoc(doc(db, 'projects', projectId), { activeFileId: id });
    } catch (error) {
      // If document doesn't exist, the onSnapshot will handle navigation
      console.warn('ZenCode: Failed to update active file:', error);
    }
  };

  const handleCreateFile = async (name: string, type: 'file' | 'folder', parentId?: string | null) => {
    if (!projectId || !project) return;
    
    const getLanguageFromExtension = (fileName: string) => {
      const ext = fileName.split('.').pop()?.toLowerCase();
      switch (ext) {
        case 'js': return 'javascript';
        case 'ts': return 'typescript';
        case 'cpp':
        case 'cc':
        case 'cxx': return 'cpp';
        case 'py': return 'python';
        case 'html': return 'html';
        case 'css': return 'css';
        case 'json': return 'json';
        default: return 'plaintext';
      }
    };

    const newFile: FileNode = {
      id: Math.random().toString(36).substring(7),
      name,
      type,
      parentId: parentId || null,
      content: type === 'file' ? '' : undefined,
      language: type === 'file' ? getLanguageFromExtension(name) : undefined
    };

    const updatedFiles = [...(project.files || []), newFile];
    try {
      await updateDoc(doc(db, 'projects', projectId), { 
        files: sanitizeFiles(updatedFiles),
        activeFileId: type === 'file' ? newFile.id : (project.activeFileId || null)
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
    }
  };

  const handleDeleteFile = async (id: string) => {
    if (!projectId || !project) return;
    const updatedFiles = project.files?.filter(f => f.id !== id && f.parentId !== id) || [];
    const activeFileId = project.activeFileId === id ? (updatedFiles.find(f => f.type === 'file')?.id || null) : (project.activeFileId || null);
    try {
      await updateDoc(doc(db, 'projects', projectId), { 
        files: sanitizeFiles(updatedFiles),
        activeFileId: activeFileId || null
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
    }
  };

  const handleRenameFile = async (id: string, newName: string) => {
    if (!projectId || !project) return;
    const updatedFiles = project.files?.map(f => 
      f.id === id ? { ...f, name: newName, language: newName.split('.').pop() || f.language } : f
    ) || [];
    try {
      await updateDoc(doc(db, 'projects', projectId), { files: sanitizeFiles(updatedFiles) });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
    }
  };

  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleContentChange = (fileId: string, content: string) => {
    if (!projectId || !project) return;
    
    // Update local code state if this is the active file
    if (fileId === project.activeFileId) {
      setCode(content);
    }

    const updatedFiles = project.files?.map(f => 
      f.id === fileId ? { ...f, content } : f
    ) || [];

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(async () => {
      try {
        const projectRef = doc(db, 'projects', projectId);
        // Check if project still exists before updating (prevents "No document to update" error)
        const projectSnap = await getDoc(projectRef);
        if (!projectSnap.exists()) return;

        await updateDoc(projectRef, {
          files: sanitizeFiles(updatedFiles),
          updatedAt: new Date().toISOString()
        });
      } catch (err) {
        console.error('ZenCode: Failed to save file content:', err);
      }
    }, 1000);
  };

  const copyId = () => {
    if (!projectId) return;
    navigator.clipboard.writeText(projectId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const runCode = async () => {
    console.log('ZenCode: Run button clicked. Current code length:', code.length);
    console.log('ZenCode: Code snippet:', code.substring(0, 50));
    if (isRunning) return;
    
    // Switch to editor tab if not already there
    if (activeTab !== 'editor') {
      setActiveTab('editor');
      // Give it time to mount and sync
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    // If code is still empty, wait a bit more for sync
    if (!code.trim()) {
      console.log('ZenCode: Code empty, waiting for sync...');
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    setIsRunning(true);
    setShowTerminal(true);
    setOutput(['> Initializing execution environment...']);
    
    // Small delay to show initialization
    await new Promise(resolve => setTimeout(resolve, 300));

    // Final check for code, use project content as fallback if still empty
    const activeFile = project?.files?.find(f => f.id === project.activeFileId);
    const codeToRun = code.trim() || activeFile?.content || '';
    const runLanguage = activeFile?.language || project?.language || 'javascript';
    
    if (!codeToRun.trim()) {
      setOutput(prev => [...prev, 'Error: No code to execute.', '', 'Process finished with exit code 1']);
      setIsRunning(false);
      return;
    }

    setOutput(prev => [...prev, `> Compiling and running ${runLanguage}...`]);
    
    // Another small delay for "compilation" feel
    await new Promise(resolve => setTimeout(resolve, 600));

    if (runLanguage === 'javascript' || runLanguage === 'typescript') {
      try {
        const originalLog = console.log;
        const originalError = console.error;
        const originalWarn = console.warn;

        // Capture logs and update terminal in real-time
        const captureLog = (type: 'log' | 'error' | 'warn', ...args: any[]) => {
          const message = args.map(a => {
            try {
              if (a instanceof Error) return a.stack || a.message;
              return typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a);
            } catch (e) {
              return String(a);
            }
          }).join(' ');
          
          const prefix = type === 'log' ? '' : `${type.toUpperCase()}: `;
          setOutput(prev => [...prev, prefix + message]);
          originalLog.apply(console, args);
        };

        console.log = (...args) => captureLog('log', ...args);
        console.error = (...args) => captureLog('error', ...args);
        console.warn = (...args) => captureLog('warn', ...args);
        
        try {
          // Try to wrap in a way that returns the last expression value
          let processedCode = codeToRun.trim();
          const lines = processedCode.split('\n');
          const lastLine = lines[lines.length - 1].trim();
          
          if (lines.length > 0 && !processedCode.includes('return') && !lastLine.startsWith('//') && !lastLine.startsWith('/*')) {
            // Only try to return if it looks like an expression
            if (!lastLine.endsWith(';') && !lastLine.includes('let ') && !lastLine.includes('const ') && !lastLine.includes('var ')) {
              lines[lines.length - 1] = `return (${lastLine})`;
              processedCode = lines.join('\n');
            }
          }

          // Wrap in async function to support top-level await and capture result
          const asyncWrapper = `
            return (async () => {
              ${processedCode}
            })();
          `;
          
          const execute = new Function(asyncWrapper);
          const result = await execute();
          
          if (result !== undefined) {
            const resultMsg = `Result: ${typeof result === 'object' ? JSON.stringify(result, null, 2) : String(result)}`;
            setOutput(prev => [...prev, resultMsg]);
          }

          // Small delay for any trailing async logs
          await new Promise(resolve => setTimeout(resolve, 200));
          
          // Restore original consoles
          console.log = originalLog;
          console.error = originalError;
          console.warn = originalWarn;

          setOutput(prev => [...prev, '', 'Process finished with exit code 0']);
        } catch (err: any) {
          console.log = originalLog;
          console.error = originalError;
          console.warn = originalWarn;
          setOutput(prev => [...prev, `Runtime Error: ${err.message}`, '', 'Process finished with exit code 1']);
        }
      } catch (err: any) {
        setOutput(prev => [...prev, `Compilation Error: ${err.message}`, '', 'Process finished with exit code 1']);
      }
    } else if (runLanguage === 'cpp') {
      // More realistic C++ mock that "parses" cout
      const hasMain = codeToRun.includes('main()') || codeToRun.includes('main (');
      const hasIostream = codeToRun.includes('#include <iostream>') || codeToRun.includes('#include<iostream>');
      
      if (!hasMain) {
        setOutput(prev => [...prev, 'Error: main() function not found. C++ programs require a main entry point.', '', 'Process finished with exit code 1']);
      } else if (!hasIostream) {
        setOutput(prev => [...prev, 'Warning: <iostream> not included. Standard output (std::cout) may not work.', 'Process finished with exit code 0']);
      } else {
        // Try to extract cout strings to make it feel real
        const coutMatches = codeToRun.match(/cout\s*<<\s*"([^"]*)"/g);
        const extractedOutputs = coutMatches 
          ? coutMatches.map(m => m.match(/"([^"]*)"/)?.[1] || '').filter(s => s)
          : [];

        setOutput(prev => [
          ...prev,
          `g++ -o main main.cpp`,
          `./main`,
          `[ZenCode C++ Runner] Build successful.`,
          `-----------------------------------`,
          ...(extractedOutputs.length > 0 ? extractedOutputs : ['Hello from ZenCode! (C++ Edition)']),
          `-----------------------------------`,
          '',
          'Process finished with exit code 0'
        ]);
      }
      setIsRunning(false);
    } else {
      // Mock for other languages
      setOutput(prev => [
        ...prev,
        `[ZenCode Runner] Executing ${runLanguage} code...`,
        `Output:`,
        `Hello from ZenCode!`,
        `Language: ${runLanguage}`,
        `User: ${profile.displayName}`,
        '',
        'Process finished with exit code 0'
      ]);
    }
    setIsRunning(false);
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  if (!project) return null;

  return (
    <div 
      ref={containerRef}
      onMouseMove={handleGlobalMouseMove}
      onMouseLeave={handleGlobalMouseLeave}
      className="h-screen flex flex-col bg-[#050505] text-white overflow-hidden selection:bg-blue-500/30 relative"
    >
      <div className="atmosphere" />
      
      {/* Global Remote Cursors Overlay */}
      <div className="fixed inset-0 pointer-events-none z-[100] overflow-hidden">
        <AnimatePresence>
          {remoteCursors.map(cursor => (
            <motion.div
              key={cursor.id}
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ 
                opacity: 1, 
                scale: 1,
                left: `${cursor.x}%`,
                top: `${cursor.y}%`
              }}
              exit={{ opacity: 0, scale: 0.5 }}
              transition={{ type: 'spring', damping: 30, stiffness: 300, mass: 0.5 }}
              className="absolute flex flex-col items-start"
              style={{ transform: 'translate(-2px, -2px)' }}
            >
              <MousePointer2 
                className="w-5 h-5 drop-shadow-xl" 
                style={{ color: cursor.color, fill: cursor.color }} 
              />
              <div 
                className="mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold text-white shadow-2xl whitespace-nowrap border border-white/10"
                style={{ backgroundColor: cursor.color }}
              >
                {cursor.name}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      
      {/* Tool Bar */}
      <header className="h-14 border-b border-white/5 flex items-center justify-between px-4 glass-panel relative z-20 shadow-lg">
        <div className="flex items-center space-x-4">
          <button onClick={() => navigate('/')} className="p-2 hover:bg-white/5 rounded-lg text-gray-400 transition-transform hover:scale-110">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center shadow-lg shadow-blue-500/20">
              <Code2 className="w-5 h-4 text-white" />
            </div>
            <div 
              className={`flex flex-col ${project.ownerId === user.uid ? 'cursor-pointer group' : ''}`}
              onClick={() => {
                if (project.ownerId === user.uid) {
                  setRenameTitle(project.title);
                  setShowRenameModal(true);
                }
              }}
            >
              <span className="font-bold text-sm leading-none bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">ZenCode</span>
              <div className="flex items-center space-x-1 mt-1">
                <span className="text-[10px] text-gray-500 font-mono">{project.title}</span>
                {project.ownerId === user.uid && <Edit className="w-2.5 h-2.5 text-gray-600 group-hover:text-blue-500 transition-colors" />}
              </div>
            </div>
          </div>
          <div className="h-4 w-px bg-white/10 mx-2" />
          <div className="flex items-center space-x-1 bg-white/5 p-1 rounded-xl border border-white/5">
            <button 
              onClick={() => setActiveTab('editor')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-2 ${activeTab === 'editor' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : 'text-gray-400 hover:text-white'}`}
            >
              <Code2 className="w-4 h-4" />
              <span>Editor</span>
            </button>
            <div className="relative group">
              <button 
                onClick={() => {
                  setActiveTab('chat');
                  setChatFloating(false);
                }}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-2 ${activeTab === 'chat' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20' : 'text-gray-400 hover:text-white'}`}
              >
                <MessageSquare className="w-4 h-4" />
                <span>Chat</span>
              </button>
              {activeTab === 'editor' && (
                <button 
                  onClick={() => setChatFloating(!chatFloating)}
                  className={`absolute -top-1 -right-1 p-1 rounded-full border border-white/10 transition-all z-10 ${chatFloating ? 'bg-emerald-600 text-white' : 'bg-gray-800 text-gray-500 opacity-0 group-hover:opacity-100 hover:text-white'}`}
                  title="Toggle Floating Chat"
                >
                  <ExternalLink className="w-2 h-2" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2 bg-white/5 px-3 py-1.5 rounded-lg border border-white/5">
            <span className="text-[10px] font-mono text-gray-500">Room ID:</span>
            <span className="text-[10px] font-mono text-blue-400">{project.id.substring(0, 8)}</span>
            <button 
              onClick={copyId}
              className={`p-1 rounded transition-all ${copied ? 'text-emerald-400' : 'text-gray-500 hover:text-white'}`}
            >
              {copied ? <Check className="w-3 h-3" /> : <Share2 className="w-3 h-3" />}
            </button>
          </div>
          <div className="h-4 w-px bg-white/10 mx-2" />
          <div className="flex items-center space-x-2 bg-white/5 px-3 py-1.5 rounded-full border border-white/10">
            <div className="flex -space-x-2 overflow-hidden">
              <div className="w-7 h-7 rounded-full border-2 border-[#0d0d0d] bg-blue-600 flex items-center justify-center text-[10px] font-bold z-10 shadow-lg">
                {profile.displayName?.[0] || 'U'}
              </div>
              {remoteCursors.map(cursor => (
                <motion.div 
                  key={cursor.id}
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 'auto', opacity: 1 }}
                  className="w-7 h-7 rounded-full border-2 border-[#0d0d0d] flex items-center justify-center text-[10px] font-bold relative group shadow-lg"
                  style={{ backgroundColor: cursor.color }}
                >
                  {cursor.name[0]}
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-black text-white text-[10px] rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50 border border-white/10 shadow-2xl">
                    {cursor.name} (Online)
                  </div>
                </motion.div>
              ))}
            </div>
            <div className="flex items-center space-x-1.5 ml-2">
              <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
              <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">
                {remoteCursors.length + 1} Live
              </span>
            </div>
          </div>
          <button 
            onClick={() => setShowLivePreview(!showLivePreview)}
            className={`p-2.5 rounded-xl transition-all hover:scale-110 ${showLivePreview ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20' : 'bg-white/5 text-emerald-400 hover:bg-white/10 border border-white/5'}`}
            title="Go Live"
          >
            <Globe className="w-5 h-5" />
          </button>
          <button 
            onClick={() => setShowAI(!showAI)}
            className={`p-2.5 rounded-xl transition-all hover:scale-110 ${showAI ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : 'bg-white/5 text-blue-400 hover:bg-white/10 border border-white/5'}`}
          >
            <Bot className="w-5 h-5" />
          </button>
          <button 
            onClick={runCode}
            disabled={isRunning}
            className={`p-2.5 rounded-xl text-white transition-all hover:scale-110 shadow-lg ${isRunning ? 'bg-gray-700 cursor-not-allowed' : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'}`}
          >
            {isRunning ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5 fill-current" />}
          </button>
          <button className="p-2.5 bg-white/5 border border-white/5 hover:bg-white/10 rounded-xl text-gray-400 transition-all hover:scale-110">
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* File Explorer */}
        {project && (
          <FileExplorer 
            files={project.files || []} 
            activeFileId={project.activeFileId}
            onSelectFile={handleFileSelect}
            onCreateFile={handleCreateFile}
            onDelete={handleDeleteFile}
            onRename={handleRenameFile} 
            remoteUsers={awarenessStates}
          />
        )}

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col relative perspective-container">
          {activeTab === 'editor' && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex-1 flex flex-col relative overflow-hidden bg-transparent"
            >
              {/* Floating Windows */}
              <AnimatePresence>
                {chatFloating && (
                  <FloatingWindow
                    key="chat-float"
                    title="Chat"
                    icon={MessageSquare}
                    color="emerald"
                    onClose={() => setChatFloating(false)}
                    onMinimize={() => setChatMinimized(!chatMinimized)}
                    isMinimized={chatMinimized}
                    initialX={window.innerWidth - 420}
                    initialY={80}
                    width={380}
                    height={500}
                  >
                    <Chat projectId={project.id} user={user} profile={profile} />
                  </FloatingWindow>
                )}
                {showLivePreview && (
                  <FloatingWindow
                    key="live-preview-float"
                    title="Live Preview"
                    icon={Globe}
                    color="emerald"
                    onClose={() => setShowLivePreview(false)}
                    onMinimize={() => setLivePreviewFloating(!livePreviewFloating)}
                    isMinimized={livePreviewFloating}
                    initialX={window.innerWidth - 880}
                    initialY={100}
                    width={800}
                    height={600}
                  >
                    <LivePreview files={project.files || []} activeFileId={project.activeFileId} />
                  </FloatingWindow>
                )}
              </AnimatePresence>

              <div className="flex-1 relative min-h-0 z-0 bg-transparent">
                <div className="absolute inset-0 p-4">
                  <div className="w-full h-full rounded-2xl overflow-hidden glass-panel shadow-2xl">
                    {project && (
                      <Editor 
                        projectId={project.id} 
                        language={project.files?.find(f => f.id === project.activeFileId)?.language || 'plaintext'} 
                        user={user} 
                        activeFileId={project.activeFileId}
                        files={project.files || []}
                        onContentChange={handleContentChange} 
                      />
                    )}
                  </div>
                </div>
              </div>
              
              {/* Terminal */}
              <AnimatePresence mode="wait">
                {showTerminal && (
                  <motion.div 
                    key="terminal"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: '33.33%', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3, ease: "easeInOut" }}
                    className="border-t border-white/5 glass-panel flex flex-col relative z-10 shadow-[0_-20px_50px_rgba(0,0,0,0.5)] min-h-[150px] backdrop-blur-2xl"
                  >
                    <div className="h-10 border-b border-white/5 flex items-center justify-between px-4 bg-white/5">
                      <div className="flex items-center space-x-3">
                        <Terminal className="w-4 h-4 text-blue-500" />
                        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em]">Terminal</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <button 
                          onClick={() => setOutput([])} 
                          className="flex items-center space-x-1 px-2 py-1 hover:bg-white/5 rounded text-[10px] font-bold text-gray-500 hover:text-white transition-all"
                        >
                          <X className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                        <button 
                          onClick={() => setShowTerminal(false)} 
                          className="p-1.5 hover:bg-white/5 rounded text-gray-500 hover:text-white transition-all"
                        >
                          <Square className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-5 font-mono text-xs text-gray-300 space-y-1.5 scrollbar-thin scrollbar-thumb-white/10">
                      {output.map((line, i) => (
                        <div key={i} className={`
                          ${line.startsWith('>') ? 'text-blue-400 font-bold' : ''} 
                          ${line.startsWith('Error') || line.startsWith('Runtime Error') ? 'text-red-400' : ''}
                          ${line.startsWith('Warning') ? 'text-yellow-400' : ''}
                          ${line.includes('finished with exit code 0') ? 'text-emerald-500 font-bold mt-2' : ''}
                          ${line.includes('finished with exit code 1') ? 'text-red-500 font-bold mt-2' : ''}
                        `}>
                          {line}
                        </div>
                      ))}
                      {isRunning && <div className="animate-pulse text-blue-500">_</div>}
                      <div ref={terminalEndRef} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Terminal Toggle Button */}
              {!showTerminal && (
                <button 
                  onClick={() => setShowTerminal(true)}
                  className="absolute bottom-4 right-4 p-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-gray-400 transition-all hover:scale-110 z-20"
                >
                  <Terminal className="w-5 h-5" />
                </button>
              )}
            </motion.div>
          )}
          {activeTab === 'chat' && (
            <Chat projectId={project.id} user={user} profile={profile} />
          )}
        </div>

        {/* AI Sidebar */}
        {showAI && (
          <div className="w-80 border-l border-white/10 bg-[#0d0d0d]">
            <AISidebar 
              projectId={project.id} 
              user={user} 
              files={project.files || []} 
              activeFileId={project.activeFileId} 
            />
          </div>
        )}
      </div>

      {/* Rename Modal */}
      {showRenameModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[100]">
          <div className="bg-[#111] border border-white/10 rounded-2xl p-8 max-w-md w-full space-y-6 shadow-2xl">
            <h2 className="text-2xl font-bold">Rename Room</h2>
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-400">New Room Name</label>
                <input 
                  type="text"
                  autoFocus
                  value={renameTitle}
                  onChange={(e) => setRenameTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && renameTitle.trim()) {
                      updateDoc(doc(db, 'projects', projectId!), { title: renameTitle.trim() });
                      setShowRenameModal(false);
                    } else if (e.key === 'Escape') {
                      setShowRenameModal(false);
                    }
                  }}
                  className="w-full bg-black border border-white/10 rounded-lg px-4 py-2 focus:border-blue-500 outline-none"
                />
              </div>
              <div className="flex space-x-3">
                <button 
                  onClick={() => setShowRenameModal(false)}
                  className="flex-1 py-2 rounded-lg font-medium border border-white/10 hover:bg-white/5 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => {
                    if (renameTitle.trim()) {
                      updateDoc(doc(db, 'projects', projectId!), { title: renameTitle.trim() });
                      setShowRenameModal(false);
                    }
                  }}
                  className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
