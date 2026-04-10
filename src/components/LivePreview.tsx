import React, { useEffect, useRef, useState } from 'react';
import { FileNode } from '../types';
import { RefreshCw, ExternalLink, Maximize2, Minimize2, X } from 'lucide-react';
import { motion } from 'motion/react';

interface Props {
  files: FileNode[];
  activeFileId?: string;
  onClose?: () => void;
}

export default function LivePreview({ files, activeFileId, onClose }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const generatePreviewContent = () => {
    // Find the main HTML file
    let htmlFile = files.find(f => f.id === activeFileId && f.name.endsWith('.html'));
    if (!htmlFile) {
      htmlFile = files.find(f => f.name === 'index.html');
    }
    if (!htmlFile) {
      htmlFile = files.find(f => f.name.endsWith('.html'));
    }

    if (!htmlFile) {
      return '<html><body><div style="color: #666; font-family: sans-serif; text-align: center; margin-top: 50px;">No HTML file found to preview. Create an index.html file!</div></body></html>';
    }

    let content = htmlFile.content || '';

    // Inject CSS
    const cssFiles = files.filter(f => f.name.endsWith('.css'));
    const cssContent = cssFiles.map(f => `<style data-filename="${f.name}">${f.content}</style>`).join('\n');
    
    // Inject JS
    const jsFiles = files.filter(f => f.name.endsWith('.js'));
    const jsContent = jsFiles.map(f => `<script data-filename="${f.name}">${f.content}</script>`).join('\n');

    // Simple injection before </body> or at the end
    if (content.includes('</body>')) {
      content = content.replace('</body>', `${cssContent}\n${jsContent}\n</body>`);
    } else {
      content += `\n${cssContent}\n${jsContent}`;
    }

    return content;
  };

  useEffect(() => {
    const content = generatePreviewContent();
    if (iframeRef.current) {
      const doc = iframeRef.current.contentDocument;
      if (doc) {
        doc.open();
        doc.write(content);
        doc.close();
      }
    }
  }, [files, activeFileId, refreshKey]);

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden rounded-xl shadow-2xl border border-white/5">
      <div className="h-10 bg-white/5 backdrop-blur-md border-b border-white/5 flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center space-x-2">
          <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Live Preview</span>
        </div>
        <div className="flex items-center space-x-2">
          <button 
            onClick={() => setRefreshKey(prev => prev + 1)}
            className="p-1.5 hover:bg-white/10 rounded-lg text-gray-500 hover:text-white transition-all hover:scale-110"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button 
              onClick={onClose}
              className="p-1.5 hover:bg-white/10 rounded-lg text-gray-500 hover:text-red-500 transition-all hover:scale-110"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 bg-white relative">
        <iframe 
          ref={iframeRef}
          title="Live Preview"
          className="w-full h-full border-none"
          sandbox="allow-scripts allow-same-origin"
        />
      </div>
    </div>
  );
}
