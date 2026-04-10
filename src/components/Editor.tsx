import { useEffect, useRef, useState } from 'react';
import MonacoEditor from '@monaco-editor/react';
import * as Y from 'yjs';
import { WebrtcProvider } from 'y-webrtc';
import { MonacoBinding } from 'y-monaco';
import { Loader2, MousePointer2 } from 'lucide-react';
import { FileNode } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface Props {
  projectId: string;
  language: string;
  user: any;
  activeFileId?: string;
  files: FileNode[];
  onContentChange?: (fileId: string, content: string) => void;
}

interface RemoteCursor {
  id: number;
  name: string;
  color: string;
  lastUpdate: number;
}

export default function Editor({ projectId, language, user, activeFileId, files, onContentChange }: Props) {
  const [editor, setEditor] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const containerRef = useRef<HTMLDivElement>(null);
  const providerRef = useRef<WebrtcProvider | null>(null);
  const ydocRef = useRef<Y.Doc | null>(null);
  const bindingRef = useRef<MonacoBinding | null>(null);

  useEffect(() => {
    if (!editor || !activeFileId) return;

    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;
    const provider = new WebrtcProvider(`zencode-${projectId}`, ydoc);
    providerRef.current = provider;

    // Set user awareness
    const colors = [
      '#f87171', '#fb923c', '#fbbf24', '#facc15', '#a3e635', '#4ade80', 
      '#34d399', '#2dd4bf', '#22d3ee', '#38bdf8', '#60a5fa', '#818cf8', 
      '#a78bfa', '#c084fc', '#e879f9', '#f472b6', '#fb7185'
    ];
    const userColor = colors[Math.floor(Math.random() * colors.length)];
    const userName = user.displayName || user.email?.split('@')[0] || 'Anonymous';
    
    provider.awareness.setLocalStateField('user', {
      name: userName,
      color: userColor,
    });

    const filesMap = ydoc.getMap('files');
    
    // Get or create Y.Text for this file
    let ytext = filesMap.get(activeFileId) as Y.Text;
    if (!ytext) {
      ytext = new Y.Text();
      const initialFile = files.find(f => f.id === activeFileId);
      if (initialFile?.content) {
        ytext.insert(0, initialFile.content);
      }
      filesMap.set(activeFileId, ytext);
    }

    const binding = new MonacoBinding(
      ytext,
      editor.getModel(),
      new Set([editor]),
      provider.awareness
    );
    bindingRef.current = binding;

    // Inject dynamic styles for remote text cursors
    const styleId = `yjs-cursor-styles-${projectId}`;
    let styleElement = document.getElementById(styleId) as HTMLStyleElement;
    if (!styleElement) {
      styleElement = document.createElement('style');
      styleElement.id = styleId;
      document.head.appendChild(styleElement);
    }

    const updateCursorStyles = () => {
      const states = provider.awareness.getStates();
      let css = '';
      states.forEach((state, clientID) => {
        if (state.user) {
          const color = state.user.color;
          css += `
            .yRemoteSelection-${clientID} { background-color: ${color}4d; }
            .yRemoteSelectionHead-${clientID} { border-color: ${color}; }
            .yRemoteSelectionHead-${clientID}::after { 
              content: "${state.user.name}";
              background-color: ${color};
            }
          `;
        }
      });
      styleElement.textContent = css;
    };

    provider.awareness.on('update', updateCursorStyles);
    updateCursorStyles();

    const observer = () => {
      if (onContentChange) {
        onContentChange(activeFileId, ytext.toString());
      }
    };
    
    ytext.observe(observer);
    setLoading(false);

    return () => {
      provider.awareness.off('update', updateCursorStyles);
      
      try {
        ytext.unobserve(observer);
      } catch (e) {
        // Ignore unobserve errors during destruction
      }
      binding.destroy();
      provider.destroy();
      ydoc.destroy();
      
      bindingRef.current = null;
      providerRef.current = null;
      ydocRef.current = null;
    };
  }, [editor, projectId, activeFileId, user.displayName, user.email]);

  const handleEditorDidMount = (editorInstance: any) => {
    console.log('ZenCode Editor: Monaco mounted');
    setEditor(editorInstance);
    setLoading(false);
    
    // Focus the editor
    editorInstance.focus();

    // Manually handle layout to prevent ResizeObserver loop errors
    const container = editorInstance.getDomNode()?.parentElement;
    if (container) {
      const observer = new ResizeObserver(() => {
        window.requestAnimationFrame(() => {
          if (editorInstance) {
            editorInstance.layout();
          }
        });
      });
      observer.observe(container);
      
      // Initial layout trigger
      setTimeout(() => editorInstance.layout(), 100);
    }
  };

  return (
    <div 
      ref={containerRef}
      className="absolute inset-0 bg-[#1e1e1e] overflow-hidden"
    >
      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#1e1e1e]">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        </div>
      )}
      
      <div className="w-full h-full">
        <MonacoEditor
          height="100%"
          width="100%"
          language={language}
          theme="vs-dark"
          onMount={handleEditorDidMount}
          options={{
            fontSize: 14,
            minimap: { enabled: true },
            scrollBeyondLastLine: false,
            automaticLayout: false,
            padding: { top: 16 },
            fontFamily: "'JetBrains Mono', monospace",
            wordWrap: 'on',
            lineNumbers: 'on',
            renderWhitespace: 'selection',
            cursorBlinking: 'smooth',
            smoothScrolling: true,
            contextmenu: true,
          }}
        />
      </div>
    </div>
  );
}
