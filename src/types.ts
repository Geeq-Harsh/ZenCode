export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  skills?: string[];
  expertise?: string;
  likes?: string[];
  dislikes?: string[];
  bio?: string;
  interests?: string[];
  availability?: 'full-time' | 'part-time' | 'weekends' | 'occasional';
  preferredLanguages?: string[];
  experienceLevel?: 'beginner' | 'intermediate' | 'expert';
  goals?: string;
  projectType?: 'open-source' | 'startup' | 'enterprise' | 'learning' | 'hobby';
  codingPersona?: 'logical-architect' | 'creative-hacker' | 'perfectionist' | 'fast-learner' | 'team-player' | 'lone-wolf';
}

export interface FileNode {
  id: string;
  name: string;
  type: 'file' | 'folder';
  content?: string;
  language?: string;
  parentId?: string | null;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  ownerId: string;
  members: string[];
  requiredSkills?: string[];
  createdAt: string;
  language: string;
  content?: string;
  files?: FileNode[];
  activeFileId?: string;
}

export interface ChatMessage {
  id: string;
  projectId: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: any;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderPhoto: string;
  recipientId: string;
  text: string;
  timestamp: any;
  type: 'request' | 'chat';
  projectId?: string;
  projectTitle?: string;
  read: boolean;
}
