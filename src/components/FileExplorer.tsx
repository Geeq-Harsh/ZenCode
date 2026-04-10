import React, { useState } from 'react';
import { File, Folder, Plus, Trash2, Edit2, ChevronRight, ChevronDown, FileCode, FileJson, FileText } from 'lucide-react';
import { FileNode } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface Props {
  files: FileNode[];
  activeFileId?: string;
  onSelectFile: (id: string) => void;
  onCreateFile: (name: string, type: 'file' | 'folder', parentId?: string | null) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, newName: string) => void;
  remoteUsers?: any[];
}

export default function FileExplorer({ files, activeFileId, onSelectFile, onCreateFile, onDelete, onRename, remoteUsers = [] }: Props) {
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set(['root']));
  const [isCreating, setIsCreating] = useState<{ parentId: string | null, type: 'file' | 'folder' } | null>(null);
  const [isRenaming, setIsRenaming] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [renameValue, setRenameValue] = useState('');

  const toggleFolder = (id: string) => {
    const next = new Set(expandedFolders);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpandedFolders(next);
  };

  const handleRename = (id: string, currentName: string) => {
    setIsRenaming(id);
    setRenameValue(currentName);
  };

  const submitRename = (id: string) => {
    if (renameValue.trim()) {
      onRename(id, renameValue.trim());
    }
    setIsRenaming(null);
    setRenameValue('');
  };

  const getFileIcon = (name: string) => {
    const ext = name.split('.').pop()?.toLowerCase();
    switch (ext) {
      case 'html': return <FileCode className="w-4 h-4 text-orange-500" />;
      case 'css': return <FileCode className="w-4 h-4 text-blue-500" />;
      case 'js':
      case 'ts':
      case 'tsx':
      case 'jsx': return <FileCode className="w-4 h-4 text-yellow-500" />;
      case 'cpp':
      case 'cc':
      case 'cxx': return <FileCode className="w-4 h-4 text-blue-400" />;
      case 'py': return <FileCode className="w-4 h-4 text-emerald-500" />;
      case 'json': return <FileJson className="w-4 h-4 text-purple-500" />;
      default: return <FileText className="w-4 h-4 text-gray-400" />;
    }
  };

  const renderNode = (node: FileNode, depth: number = 0) => {
    const isExpanded = expandedFolders.has(node.id);
    const isActive = activeFileId === node.id;
    const isNodeRenaming = isRenaming === node.id;
    const children = files.filter(f => f.parentId === node.id);
    
    const viewers = remoteUsers.filter(u => u.user?.activeFileId === node.id);

    return (
      <div key={node.id} className="select-none">
        <div 
          className={`group flex items-center py-1 px-2 cursor-pointer hover:bg-white/5 transition-colors rounded-md ${isActive ? 'bg-blue-600/20 text-blue-400' : 'text-gray-400'}`}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          onClick={() => node.type === 'folder' ? toggleFolder(node.id) : onSelectFile(node.id)}
        >
          <div className="w-4 h-4 flex items-center justify-center mr-1">
            {node.type === 'folder' ? (
              isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />
            ) : null}
          </div>
          
          <div className="mr-2">
            {node.type === 'folder' ? (
              <Folder className={`w-4 h-4 ${isExpanded ? 'text-blue-400 fill-blue-400/20' : 'text-gray-500'}`} />
            ) : getFileIcon(node.name)}
          </div>
          
          {isNodeRenaming ? (
            <input
              autoFocus
              className="bg-black border border-blue-500/50 rounded px-1 text-xs outline-none flex-1 min-w-0"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitRename(node.id);
                else if (e.key === 'Escape') setIsRenaming(null);
              }}
              onBlur={() => submitRename(node.id)}
            />
          ) : (
            <div className="flex-1 flex items-center min-w-0">
              <span className="text-xs truncate">{node.name}</span>
              {viewers.length > 0 && (
                <div className="flex -space-x-1 ml-2">
                  {viewers.map((v, i) => (
                    <div 
                      key={i}
                      className="w-3.5 h-3.5 rounded-full border border-[#0d0d0d] flex items-center justify-center text-[6px] font-bold text-white shadow-sm"
                      style={{ backgroundColor: v.user?.color || '#666' }}
                      title={`${v.user?.name} is viewing this file`}
                    >
                      {v.user?.name?.[0]}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          
          {!isNodeRenaming && (
            <div className="opacity-0 group-hover:opacity-100 flex items-center space-x-1">
              {node.type === 'folder' && (
                <>
                  <button 
                    onClick={(e) => { e.stopPropagation(); setIsCreating({ parentId: node.id, type: 'file' }); }}
                    className="p-1 hover:bg-white/10 rounded"
                    title="New File"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button 
                    onClick={(e) => { e.stopPropagation(); setIsCreating({ parentId: node.id, type: 'folder' }); }}
                    className="p-1 hover:bg-white/10 rounded"
                    title="New Folder"
                  >
                    <Folder className="w-3 h-3" />
                  </button>
                </>
              )}
              <button 
                onClick={(e) => { e.stopPropagation(); handleRename(node.id, node.name); }}
                className="p-1 hover:bg-white/10 rounded text-gray-500 hover:text-white"
                title="Rename"
              >
                <Edit2 className="w-3 h-3" />
              </button>
              <button 
                onClick={(e) => { e.stopPropagation(); onDelete(node.id); }}
                className="p-1 hover:bg-white/10 rounded text-red-500/50 hover:text-red-500"
                title="Delete"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {node.type === 'folder' && isExpanded && (
          <div className="flex flex-col">
            {children.map(child => renderNode(child, depth + 1))}
            {isCreating?.parentId === node.id && (
              <div className="flex items-center py-1 px-2" style={{ paddingLeft: `${(depth + 1) * 12 + 28}px` }}>
                {isCreating.type === 'folder' ? <Folder className="w-4 h-4 text-gray-500 mr-2" /> : <File className="w-4 h-4 text-gray-500 mr-2" />}
                <input 
                  autoFocus
                  className="bg-black border border-blue-500/50 rounded px-1 text-xs outline-none w-full"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      onCreateFile(newName, isCreating.type, node.id);
                      setNewName('');
                      setIsCreating(null);
                    } else if (e.key === 'Escape') {
                      setIsCreating(null);
                      setNewName('');
                    }
                  }}
                  onBlur={() => {
                    if (!newName) setIsCreating(null);
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const rootFiles = files.filter(f => !f.parentId);

  return (
    <div className="h-full flex flex-col glass-panel border-r border-white/5 w-64 shrink-0 z-10">
      <div className="p-4 border-b border-white/5 flex items-center justify-between bg-white/5">
        <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Files</span>
        <div className="flex items-center space-x-1">
          <button 
            onClick={() => setIsCreating({ parentId: null, type: 'file' })}
            className="p-1.5 hover:bg-white/5 rounded text-gray-400 hover:text-white transition-colors"
            title="New File"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button 
            onClick={() => setIsCreating({ parentId: null, type: 'folder' })}
            className="p-1.5 hover:bg-white/5 rounded text-gray-400 hover:text-white transition-colors"
            title="New Folder"
          >
            <Folder className="w-4 h-4" />
          </button>
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto py-2 px-2">
        {rootFiles.map(f => renderNode(f))}
        {isCreating?.parentId === null && (
          <div className="flex items-center py-1 px-2" style={{ paddingLeft: '28px' }}>
            {isCreating.type === 'folder' ? <Folder className="w-4 h-4 text-gray-500 mr-2" /> : <File className="w-4 h-4 text-gray-500 mr-2" />}
            <input 
              autoFocus
              className="bg-black border border-blue-500/50 rounded px-1 text-xs outline-none w-full"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onCreateFile(newName, isCreating.type, null);
                  setNewName('');
                  setIsCreating(null);
                } else if (e.key === 'Escape') {
                  setIsCreating(null);
                  setNewName('');
                }
              }}
              onBlur={() => {
                if (!newName) setIsCreating(null);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
