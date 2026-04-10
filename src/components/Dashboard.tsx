import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User } from 'firebase/auth';
import { collection, query, where, onSnapshot, addDoc, getDocs, doc, updateDoc, arrayUnion, deleteDoc, setDoc, orderBy, limit, or, getDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfile, Project, DirectMessage } from '../types';
import { Plus, Code2, Users, Search, Sparkles, LogOut, Loader2, X, MoreVertical, Trash2, Edit, UserCircle, CheckCircle2, ChevronRight, Globe, Briefcase, Clock, Target, Heart, Layers, MessageSquare, Send } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../firebase';
import { signOut } from 'firebase/auth';
import { matchingService } from '../services/matchingService';

interface Props {
  user: User;
  profile: UserProfile;
}

export default function Dashboard({ user, profile }: Props) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [matchedProjects, setMatchedProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [matchingLoading, setMatchingLoading] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [showMatching, setShowMatching] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [newProjectDescription, setNewProjectDescription] = useState('');
  const [newProjectLanguage, setNewProjectLanguage] = useState('javascript');
  const [joinId, setJoinId] = useState('');
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<string | null>(null);
  const [projectToRename, setProjectToRename] = useState<Project | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [editingProfile, setEditingProfile] = useState<UserProfile>({ ...profile });
  const [skillsInput, setSkillsInput] = useState(profile.skills?.join(', ') || '');
  const [interestsInput, setInterestsInput] = useState(profile.interests?.join(', ') || '');
  const [languagesInput, setLanguagesInput] = useState(profile.preferredLanguages?.join(', ') || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [selectedProjectForInvite, setSelectedProjectForInvite] = useState<Project | null>(null);
  const [inviteMessage, setInviteMessage] = useState('');
  const [inviting, setInviting] = useState(false);
  const [selectedProjectIdForInvite, setSelectedProjectIdForInvite] = useState<string>('');
  const [matchingMode, setMatchingMode] = useState<'projects' | 'developers'>('projects');
  const [matchedDevelopers, setMatchedDevelopers] = useState<UserProfile[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [showMessages, setShowMessages] = useState(false);
  const [recentMessages, setRecentMessages] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [conversations, setConversations] = useState<any[]>([]);
  const [showDirectChat, setShowDirectChat] = useState(false);
  const [chatPartner, setChatPartner] = useState<any>(null);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    // My projects
    const q = query(collection(db, 'projects'), where('members', 'array-contains', user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const projs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project));
      setProjects(projs);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'projects');
    });

    // All projects (for matching)
    const fetchAll = async () => {
      try {
        const snap = await getDocs(collection(db, 'projects'));
        const all = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project));
        setAllProjects(all.filter(p => !p.members.includes(user.uid)));
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'projects');
      }
    };
    fetchAll();

    // All users (for collaborator matching)
    const fetchUsers = async () => {
      try {
        const snap = await getDocs(collection(db, 'users'));
        const all = snap.docs.map(doc => doc.data() as UserProfile);
        setAllUsers(all.filter(u => u.uid !== user.uid));
      } catch (error) {
        console.error("Error fetching users:", error);
      }
    };
    fetchUsers();

    // Recent messages across all user's projects
    const fetchRecentMessages = async () => {
      // This is a bit complex in Firestore without a global messages collection,
      // so we'll listen to messages in the user's projects.
      // For now, we'll just fetch from the first few projects to show activity.
    };

    // Personal Notifications
    const qNotifications = query(
      collection(db, 'notifications'), 
      where('recipientId', '==', user.uid),
      orderBy('timestamp', 'desc'),
      limit(20)
    );
    const unsubscribeNotifications = onSnapshot(qNotifications, (snapshot) => {
      const notifs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setNotifications(notifs);
    });

    // Direct Messages (Bidirectional)
    const qDirect = query(
      collection(db, 'direct_messages'),
      or(
        where('recipientId', '==', user.uid),
        where('senderId', '==', user.uid)
      ),
      orderBy('timestamp', 'desc'),
      limit(100)
    );
    const unsubscribeDirect = onSnapshot(qDirect, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DirectMessage));
      setDirectMessages(msgs);
      
      // Group into conversations
      const groups: { [key: string]: any } = {};
      msgs.forEach(msg => {
        const otherId = msg.senderId === user.uid ? msg.recipientId : msg.senderId;
        if (!groups[otherId]) {
          groups[otherId] = {
            otherId,
            otherName: msg.senderId === user.uid ? 'User' : msg.senderName,
            otherPhoto: msg.senderId === user.uid ? `https://ui-avatars.com/api/?name=User` : msg.senderPhoto,
            lastMessage: msg,
            messages: [],
            unreadCount: 0
          };
        }
        groups[otherId].messages.push(msg);
        if (!msg.read && msg.recipientId === user.uid) {
          groups[otherId].unreadCount++;
        }
      });

      // Sort messages within groups
      Object.values(groups).forEach(group => {
        group.messages.sort((a: any, b: any) => a.timestamp?.seconds - b.timestamp?.seconds);
        // Try to find the name/photo from allUsers if it's missing (e.g. if we are the sender of the latest message)
        const latestMsg = group.messages[group.messages.length - 1];
        if (latestMsg.senderId !== user.uid) {
          group.otherName = latestMsg.senderName;
          group.otherPhoto = latestMsg.senderPhoto;
        }
      });

      setConversations(Object.values(groups).sort((a, b) => b.lastMessage.timestamp?.seconds - a.lastMessage.timestamp?.seconds));
    });

    return () => {
      unsubscribe();
      unsubscribeNotifications();
      unsubscribeDirect();
    };
  }, [user.uid]);

  const createProject = async () => {
    if (!newProjectTitle.trim()) return;
    
    const lang = newProjectLanguage;
    const ext = lang === 'cpp' ? 'cpp' : lang === 'python' ? 'py' : lang === 'javascript' ? 'js' : lang === 'typescript' ? 'ts' : lang === 'html' ? 'html' : 'txt';
    const fileName = `${newProjectTitle.toLowerCase().replace(/\s+/g, '-')}.${ext}`;
    
    const initialContent = lang === 'cpp' ? '#include <iostream>\n\nint main() {\n    std::cout << "Hello, ZenCode!" << std::endl;\n    return 0;\n}' : 
                           lang === 'python' ? 'print("Hello, ZenCode!")' : 
                           lang === 'javascript' || lang === 'typescript' ? 'console.log("Hello, ZenCode!");' : 
                           lang === 'html' ? '<!DOCTYPE html>\n<html>\n<head>\n  <title>ZenCode Project</title>\n</head>\n<body>\n  <h1>Hello ZenCode!</h1>\n</body>\n</html>' : '';

    const projectData = {
      title: newProjectTitle,
      description: newProjectDescription.trim() || `A new ${newProjectLanguage} collaborative project.`,
      ownerId: user.uid,
      members: [user.uid],
      createdAt: new Date().toISOString(),
      language: newProjectLanguage,
      files: [{
        id: 'initial-file',
        name: fileName,
        type: 'file',
        content: initialContent,
        language: lang
      }],
      activeFileId: 'initial-file',
      requiredSkills: profile.skills || []
    };
    try {
      const docRef = await addDoc(collection(db, 'projects'), projectData);
      navigate(`/project/${docRef.id}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'projects');
    }
  };

  const joinProject = async (projectId: string) => {
    try {
      const projectRef = doc(db, 'projects', projectId);
      const projectSnap = await getDoc(projectRef);
      
      if (!projectSnap.exists()) {
        alert("Room not found. Please check the ID.");
        return;
      }

      await updateDoc(projectRef, {
        members: arrayUnion(user.uid)
      });
      navigate(`/project/${projectId}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
    }
  };

  const joinById = async () => {
    if (!joinId.trim()) return;
    await joinProject(joinId.trim());
  };

  const findMatches = async () => {
    setMatchingLoading(true);
    setShowMatching(true);
    setMatchingMode('projects');
    
    let projectsToMatch = allProjects;
    if (projectsToMatch.length === 0) {
      try {
        const snap = await getDocs(collection(db, 'projects'));
        projectsToMatch = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project)).filter(p => !p.members.includes(user.uid));
        setAllProjects(projectsToMatch);
      } catch (error) {
        console.error("Error fetching projects for matching:", error);
      }
    }

    const matches = await matchingService.findMatches(profile, projectsToMatch);
    setMatchedProjects(matches);
    setMatchingLoading(false);
  };

  const findCollaborators = async () => {
    if (projects.length === 0) {
      alert("Create a project first to find collaborators!");
      return;
    }
    setMatchingLoading(true);
    setShowMatching(true);
    setMatchingMode('developers');
    
    // Use the first project as default for matching
    const matches = await matchingService.findCollaborators(projects[0], allUsers);
    setMatchedDevelopers(matches);
    setMatchingLoading(false);
  };

  const deleteProject = async (projectId: string) => {
    try {
      await deleteDoc(doc(db, 'projects', projectId));
      setShowDeleteModal(false);
      setProjectToDelete(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `projects/${projectId}`);
    }
  };

  const handleRenameProject = async () => {
    if (!projectToRename || !renameTitle.trim()) return;
    try {
      await updateDoc(doc(db, 'projects', projectToRename.id), {
        title: renameTitle.trim()
      });
      setShowRenameModal(false);
      setProjectToRename(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `projects/${projectToRename.id}`);
    }
  };

  const sendInvite = async () => {
    if (!selectedProjectForInvite || !inviteMessage.trim()) return;
    
    const finalProjectId = matchingMode === 'projects' ? selectedProjectForInvite.id : selectedProjectIdForInvite;
    const finalProjectTitle = matchingMode === 'projects' ? selectedProjectForInvite.title : projects.find(p => p.id === selectedProjectIdForInvite)?.title || 'My Project';

    if (matchingMode === 'developers' && !finalProjectId) {
      alert("Please select a project to invite them to.");
      return;
    }

    setInviting(true);
    try {
      if (matchingMode === 'projects') {
        // Sending a request to JOIN a project
        await addDoc(collection(db, 'direct_messages'), {
          recipientId: selectedProjectForInvite.ownerId,
          senderId: user.uid,
          senderName: profile.displayName,
          senderPhoto: profile.photoURL || `https://ui-avatars.com/api/?name=${profile.displayName}`,
          text: inviteMessage.trim(),
          type: 'request',
          projectId: finalProjectId,
          projectTitle: finalProjectTitle,
          timestamp: new Date(),
          read: false
        });
      } else {
        // Inviting a developer to MY project
        const targetUid = (selectedProjectForInvite as any).targetUid;
        
        await addDoc(collection(db, 'direct_messages'), {
          recipientId: targetUid,
          senderId: user.uid,
          senderName: profile.displayName,
          senderPhoto: profile.photoURL || `https://ui-avatars.com/api/?name=${profile.displayName}`,
          text: inviteMessage.trim(),
          type: 'request',
          projectId: finalProjectId,
          projectTitle: finalProjectTitle,
          timestamp: new Date(),
          read: false
        });
      }

      alert('Collaboration request sent successfully!');
      setShowInviteModal(false);
      setShowMatching(false);
    } catch (error) {
      console.error("Invite Error:", error);
      alert('Failed to send request. Please try again.');
    } finally {
      setInviting(false);
    }
  };

  const sendDirectMessage = async () => {
    if (!chatPartner || !chatInput.trim()) return;
    setSendingChat(true);
    try {
      await addDoc(collection(db, 'direct_messages'), {
        recipientId: chatPartner.uid,
        senderId: user.uid,
        senderName: profile.displayName,
        senderPhoto: profile.photoURL || `https://ui-avatars.com/api/?name=${profile.displayName}`,
        text: chatInput.trim(),
        type: 'chat',
        timestamp: new Date(),
        read: false
      });
      setChatInput('');
    } catch (error) {
      console.error("Chat Error:", error);
    } finally {
      setSendingChat(false);
    }
  };

  const markThreadAsRead = async (otherId: string) => {
    const unread = directMessages.filter(m => m.senderId === otherId && m.recipientId === user.uid && !m.read);
    for (const msg of unread) {
      await updateDoc(doc(db, 'direct_messages', msg.id), { read: true });
    }
  };

  const handleUpdateProfile = async () => {
    setProfileSaving(true);
    try {
      const updatedProfile = {
        ...editingProfile,
        skills: skillsInput.split(',').map(s => s.trim()).filter(s => s),
        interests: interestsInput.split(',').map(s => s.trim()).filter(s => s),
        preferredLanguages: languagesInput.split(',').map(s => s.trim()).filter(s => s)
      };
      await updateDoc(doc(db, 'users', user.uid), updatedProfile);
      setShowProfileModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setProfileSaving(false);
    }
  };

  const seedDemoProfiles = async () => {
    const skillsPool = ['React', 'Node.js', 'TypeScript', 'Python', 'C++', 'Java', 'Go', 'Rust', 'AWS', 'Docker', 'Kubernetes', 'GraphQL', 'Tailwind CSS', 'Next.js', 'Firebase', 'PostgreSQL', 'MongoDB', 'Redis'];
    const interestsPool = ['AI', 'Machine Learning', 'Web3', 'Blockchain', 'Game Development', 'Cybersecurity', 'Cloud Computing', 'IoT', 'Data Science', 'DevOps', 'Mobile Apps', 'AR/VR'];
    const languagesPool = ['JavaScript', 'Python', 'C++', 'Java', 'Go', 'Rust', 'Ruby', 'PHP', 'Swift', 'Kotlin', 'C#'];
    const availabilityPool = ['full-time', 'part-time', 'weekends', 'occasional'];
    const experiencePool = ['beginner', 'intermediate', 'expert'];
    const projectTypePool = ['open-source', 'startup', 'enterprise', 'learning', 'hobby'];
    const personaPool = ['logical-architect', 'creative-hacker', 'perfectionist', 'fast-learner', 'team-player', 'lone-wolf'];

    const getRandom = (arr: any[]) => arr[Math.floor(Math.random() * arr.length)];
    const getRandomMultiple = (arr: any[], count: number) => {
      const shuffled = [...arr].sort(() => 0.5 - Math.random());
      return shuffled.slice(0, count);
    };

    alert('Seeding 100 profiles and 100 projects. This will take a minute...');
    
    // Seed Users
    for (let i = 1; i <= 100; i++) {
      const uid = `demo-user-${i}`;
      const name = `Developer ${i}`;
      const profileData = {
        uid,
        displayName: name,
        email: `dev${i}@example.com`,
        photoURL: `https://i.pravatar.cc/150?u=${uid}`,
        bio: `I am developer #${i}, passionate about building amazing things.`,
        goals: `My goal is to master ${getRandom(skillsPool)} and contribute to ${getRandom(projectTypePool)} projects.`,
        skills: getRandomMultiple(skillsPool, 4),
        interests: getRandomMultiple(interestsPool, 3),
        preferredLanguages: getRandomMultiple(languagesPool, 2),
        availability: getRandom(availabilityPool),
        experienceLevel: getRandom(experiencePool),
        projectType: getRandom(projectTypePool),
        codingPersona: getRandom(personaPool)
      };

      try {
        await setDoc(doc(db, 'users', uid), profileData);
      } catch (error) {
        console.error(`Error seeding profile ${i}:`, error);
      }
    }

    // Seed Projects
    for (let i = 1; i <= 100; i++) {
      const pid = `demo-project-${i}`;
      const lang = getRandom(languagesPool).toLowerCase();
      const projectData = {
        title: `${getRandom(interestsPool)} ${getRandom(['Platform', 'App', 'Tool', 'System', 'Engine'])} #${i}`,
        description: `A collaborative ${getRandom(projectTypePool)} project focused on ${getRandom(interestsPool)}. We are looking for ${getRandom(experiencePool)} developers.`,
        ownerId: `demo-user-${Math.ceil(Math.random() * 100)}`,
        members: [`demo-user-${Math.ceil(Math.random() * 100)}`],
        createdAt: new Date().toISOString(),
        language: lang,
        requiredSkills: getRandomMultiple(skillsPool, 3),
        projectType: getRandom(projectTypePool),
        files: [{
          id: 'initial-file',
          name: `main.${lang === 'python' ? 'py' : lang === 'javascript' ? 'js' : 'txt'}`,
          type: 'file',
          content: '// Demo project content',
          language: lang
        }],
        activeFileId: 'initial-file'
      };

      try {
        await setDoc(doc(db, 'projects', pid), projectData);
      } catch (error) {
        console.error(`Error seeding project ${i}:`, error);
      }
    }
    alert('Seeding complete! 100 demo profiles and 100 projects added.');
  };

  return (
    <div className="h-full flex flex-col relative">
      {/* Header */}
      <header className="h-16 border-b border-white/10 flex items-center justify-between px-6 bg-[#0d0d0d]">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center shadow-lg shadow-blue-500/20">
            <Code2 className="w-5 h-5 text-white" />
          </div>
          <span className="text-xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">ZenCode</span>
        </div>
        
        <div className="flex items-center space-x-4">
          {user.email === 'harsh.sln1607@gmail.com' && (
            <button 
              onClick={seedDemoProfiles}
              className="p-2 bg-white/5 hover:bg-white/10 rounded-xl text-[10px] text-gray-500 uppercase tracking-widest font-bold"
            >
              Seed Demo Data
            </button>
          )}
          
          <button 
            onClick={() => setShowMessages(!showMessages)}
            className="p-2 hover:bg-white/5 rounded-full text-gray-400 hover:text-white transition-colors relative"
          >
            <MessageSquare className="w-5 h-5" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-blue-500 rounded-full border border-[#0d0d0d]" />
          </button>

          <button 
            onClick={() => {
              setEditingProfile({ ...profile });
              setSkillsInput(profile.skills?.join(', ') || '');
              setInterestsInput(profile.interests?.join(', ') || '');
              setLanguagesInput(profile.preferredLanguages?.join(', ') || '');
              setShowProfileModal(true);
            }}
            className="flex items-center space-x-3 px-3 py-1.5 bg-white/5 rounded-full border border-white/10 hover:bg-white/10 transition-all"
          >
            <img src={profile.photoURL || `https://ui-avatars.com/api/?name=${profile.displayName}`} className="w-6 h-6 rounded-full" referrerPolicy="no-referrer" />
            <span className="text-sm font-medium">{profile.displayName}</span>
          </button>
          <button onClick={() => signOut(auth)} className="p-2 hover:bg-white/5 rounded-full text-gray-400 hover:text-white transition-colors">
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-8 max-w-7xl mx-auto w-full space-y-8">
        {/* Welcome Section */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-end justify-between"
        >
          <div>
            <h1 className="text-4xl font-bold tracking-tight">Welcome back, <span className="text-blue-500">{profile.displayName.split(' ')[0]}</span>!</h1>
            <p className="text-gray-400 mt-1">Your collaborative workspace is ready.</p>
          </div>
          <div className="flex space-x-4">
            <button 
              onClick={() => setShowJoinModal(true)}
              className="flex items-center space-x-2 bg-white/5 hover:bg-white/10 border border-white/10 px-6 py-2.5 rounded-xl font-medium transition-all hover:scale-105 active:scale-95"
            >
              <Users className="w-5 h-5" />
              <span>Join Room</span>
            </button>
            <button 
              onClick={() => setShowNewProject(true)}
              className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 px-6 py-2.5 rounded-xl font-bold transition-all hover:scale-105 active:scale-95 shadow-lg shadow-blue-600/20"
            >
              <Plus className="w-5 h-5" />
              <span>Create Room</span>
            </button>
          </div>
        </motion.div>

        {/* Stats / Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <motion.div 
            whileHover={{ scale: 1.02, rotateY: 5, rotateX: -2 }}
            transition={{ type: "spring", stiffness: 300 }}
            onClick={findMatches}
            className="bg-gradient-to-br from-blue-600/20 to-purple-600/20 border border-blue-500/20 rounded-3xl p-8 relative overflow-hidden group cursor-pointer hover:border-blue-500/40 transition-all shadow-xl"
            style={{ perspective: "1000px" }}
          >
            <Sparkles className="absolute -right-4 -top-4 w-32 h-32 text-blue-500/10 group-hover:scale-110 transition-transform" />
            <h3 className="text-xl font-bold mb-2">AI Matchmaker</h3>
            <p className="text-sm text-gray-400 mb-6">Find projects that match your skills and interests perfectly.</p>
            <div className="text-sm font-bold text-blue-400 hover:text-blue-300 flex items-center space-x-2">
              <span>Explore matches</span>
              <Plus className="w-4 h-4 rotate-45" />
            </div>
          </motion.div>

          {/* Collaborator Matcher Card */}
          <motion.div 
            whileHover={{ scale: 1.02, rotateY: -5, rotateX: -2 }}
            transition={{ type: "spring", stiffness: 300 }}
            onClick={findCollaborators}
            className="bg-gradient-to-br from-purple-600/20 to-emerald-600/20 border border-purple-500/20 rounded-3xl p-8 relative overflow-hidden group cursor-pointer hover:border-purple-500/40 transition-all shadow-xl"
            style={{ perspective: "1000px" }}
          >
            <Users className="absolute -right-4 -top-4 w-32 h-32 text-purple-500/10 group-hover:scale-110 transition-transform" />
            <h3 className="text-xl font-bold mb-2">Find Collaborators</h3>
            <p className="text-sm text-gray-400 mb-6">Invite top developers to join your active projects.</p>
            <div className="text-sm font-bold text-purple-400 hover:text-purple-300 flex items-center space-x-2">
              <span>Find talent</span>
              <Plus className="w-4 h-4 rotate-45" />
            </div>
          </motion.div>

          {/* Profile Summary Card */}
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-[#111] border border-white/10 rounded-3xl p-8 relative overflow-hidden group"
          >
            <UserCircle className="absolute -right-4 -top-4 w-32 h-32 text-white/5" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold">My Profile</h3>
              <button 
                onClick={() => {
                  setEditingProfile({ ...profile });
                  setSkillsInput(profile.skills?.join(', ') || '');
                  setInterestsInput(profile.interests?.join(', ') || '');
                  setLanguagesInput(profile.preferredLanguages?.join(', ') || '');
                  setShowProfileModal(true);
                }}
                className="p-2 hover:bg-white/5 rounded-lg text-blue-500 transition-colors"
              >
                <Edit className="w-4 h-4" />
              </button>
            </div>
            
            <div className="space-y-4 relative z-10">
              <div className="flex flex-wrap gap-2">
                <span className="px-2 py-1 bg-blue-500/10 text-blue-400 text-[10px] font-bold uppercase tracking-wider rounded-md border border-blue-500/20">
                  {profile.experienceLevel}
                </span>
                <span className="px-2 py-1 bg-purple-500/10 text-purple-400 text-[10px] font-bold uppercase tracking-wider rounded-md border border-purple-500/20">
                  {profile.codingPersona?.replace('-', ' ')}
                </span>
                <span className="px-2 py-1 bg-emerald-500/10 text-emerald-400 text-[10px] font-bold uppercase tracking-wider rounded-md border border-emerald-500/20">
                  {profile.projectType?.replace('-', ' ')}
                </span>
              </div>

              <p className="text-sm text-gray-400 line-clamp-2 italic">
                "{profile.bio || 'No bio set yet...'}"
              </p>

              <div className="flex flex-wrap gap-1.5">
                {profile.skills?.slice(0, 4).map(skill => (
                  <span key={skill} className="text-[10px] text-gray-500 bg-white/5 px-2 py-0.5 rounded-full border border-white/5">
                    {skill}
                  </span>
                ))}
                {(profile.skills?.length || 0) > 4 && (
                  <span className="text-[10px] text-gray-600">+{profile.skills!.length - 4} more</span>
                )}
              </div>
            </div>
          </motion.div>

          {/* Personal Inbox Card (WhatsApp Style) */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-[#111] border border-white/10 rounded-3xl p-8 relative overflow-hidden group"
          >
            <MessageSquare className="absolute -right-4 -top-4 w-32 h-32 text-blue-500/5" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold">Conversations</h3>
              <div className="px-2 py-1 bg-blue-500/10 text-blue-500 text-[10px] font-bold rounded-full border border-blue-500/20">
                {conversations.filter(c => c.unreadCount > 0).length} Active
              </div>
            </div>

            <div className="space-y-3 relative z-10 max-h-[160px] overflow-y-auto pr-2 custom-scrollbar">
              {conversations.length === 0 ? (
                <div className="text-center py-8 text-gray-500 text-sm italic">
                  No conversations yet.
                </div>
              ) : (
                conversations.map(conv => (
                  <div 
                    key={conv.otherId}
                    onClick={() => {
                      setChatPartner({ uid: conv.otherId, displayName: conv.otherName, photoURL: conv.otherPhoto });
                      setShowDirectChat(true);
                      markThreadAsRead(conv.otherId);
                    }}
                    className={`p-3 rounded-xl border border-white/5 hover:bg-white/5 transition-all cursor-pointer ${conv.unreadCount > 0 ? 'bg-blue-500/5 border-blue-500/20' : 'bg-black/40'}`}
                  >
                    <div className="flex items-center space-x-3">
                      <img 
                        src={allUsers.find(u => u.uid === conv.otherId)?.photoURL || conv.otherPhoto} 
                        className="w-8 h-8 rounded-full border border-white/10" 
                        referrerPolicy="no-referrer" 
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold truncate">
                            {allUsers.find(u => u.uid === conv.otherId)?.displayName || conv.otherName}
                          </span>
                          <span className="text-[8px] text-gray-500 uppercase">
                            {conv.lastMessage.timestamp?.toDate ? conv.lastMessage.timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now'}
                          </span>
                        </div>
                        <p className="text-[10px] text-gray-400 line-clamp-1">
                          {conv.lastMessage.senderId === user.uid ? <span className="text-blue-500 mr-1">You:</span> : null}
                          {conv.lastMessage.text}
                        </p>
                      </div>
                      {conv.unreadCount > 0 && (
                        <div className="w-4 h-4 bg-blue-500 rounded-full flex items-center justify-center text-[8px] font-bold">
                          {conv.unreadCount}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.div>
          
          <motion.div 
            whileHover={{ scale: 1.02 }}
            className="bg-[#111] border border-white/10 rounded-3xl p-8 shadow-xl relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 blur-3xl -mr-16 -mt-16" />
            <div className="flex items-center justify-between mb-4">
              <Users className="w-6 h-6 text-emerald-500" />
              <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Active Now</span>
            </div>
            <div className="text-4xl font-bold">128</div>
            <p className="text-sm text-gray-400 mt-1">Developers online</p>
          </motion.div>

          <motion.div 
            whileHover={{ scale: 1.02 }}
            className="bg-[#111] border border-white/10 rounded-3xl p-8 shadow-xl relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-orange-500/5 blur-3xl -mr-16 -mt-16" />
            <div className="flex items-center justify-between mb-4">
              <Code2 className="w-6 h-6 text-orange-500" />
              <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Your Rooms</span>
            </div>
            <div className="text-4xl font-bold">{projects.length}</div>
            <p className="text-sm text-gray-400 mt-1">Active collaborations</p>
          </motion.div>
        </div>

        {/* My Rooms List */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">My Rooms</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input 
                type="text" 
                placeholder="Search rooms..." 
                className="bg-black border border-white/10 rounded-lg pl-10 pr-4 py-1.5 text-sm focus:border-blue-500 outline-none w-64"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
            </div>
          ) : projects.length === 0 ? (
            <div className="text-center py-20 border-2 border-dashed border-white/5 rounded-3xl">
              <Code2 className="w-12 h-12 text-gray-700 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-400">No rooms yet</h3>
              <p className="text-sm text-gray-500 mt-1 mb-6">Start by creating a new collaborative room.</p>
              <button 
                onClick={() => setShowNewProject(true)}
                className="bg-white text-black px-6 py-2 rounded-full font-semibold hover:bg-gray-200 transition-colors"
              >
                Create Room
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {projects.map((project, idx) => (
                <motion.div 
                  key={project.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: idx * 0.05 }}
                  whileHover={{ y: -8, scale: 1.02 }}
                  onClick={() => navigate(`/project/${project.id}`)}
                  className="bg-[#111]/50 backdrop-blur-md border border-white/10 rounded-3xl p-8 hover:border-blue-500/50 transition-all cursor-pointer group relative shadow-2xl"
                >
                  <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity rounded-3xl" />
                  <div className="flex items-start justify-between mb-6 relative z-10">
                    <div className="w-12 h-12 bg-blue-600/10 rounded-2xl flex items-center justify-center group-hover:bg-blue-600/20 transition-colors">
                      <Code2 className="w-7 h-7 text-blue-500" />
                    </div>
                    <div className="flex items-center space-x-2">
                      <div className="flex flex-col items-end">
                        <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest bg-blue-500/10 px-3 py-1 rounded-full mb-2">
                          {project.language}
                        </span>
                        <span className="text-[9px] font-mono text-gray-600">ID: {project.id.substring(0, 8)}...</span>
                      </div>
                      {project.ownerId === user.uid && (
                        <div className="flex items-center space-x-1">
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setProjectToRename(project);
                              setRenameTitle(project.title);
                              setShowRenameModal(true);
                            }}
                            className="p-1.5 hover:bg-white/10 rounded-lg text-gray-500 hover:text-white transition-all"
                            title="Rename Room"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              setProjectToDelete(project.id);
                              setShowDeleteModal(true);
                            }}
                            className="p-1.5 hover:bg-white/10 rounded-lg text-gray-500 hover:text-red-500 transition-all"
                            title="Delete Room"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  <h3 className="text-xl font-bold mb-3 group-hover:text-blue-400 transition-colors relative z-10">{project.title}</h3>
                  <p className="text-sm text-gray-400 line-clamp-2 mb-6 relative z-10">{project.description}</p>
                  <div className="flex items-center justify-between relative z-10">
                    <div className="flex items-center -space-x-2">
                      {project.members.slice(0, 3).map((m, i) => (
                        <div key={i} className="w-9 h-9 rounded-full border-2 border-[#111] bg-gray-800 flex items-center justify-center text-[11px] font-bold shadow-lg">
                          {m.substring(0, 2).toUpperCase()}
                        </div>
                      ))}
                      {project.members.length > 3 && (
                        <div className="w-9 h-9 rounded-full border-2 border-[#111] bg-gray-900 flex items-center justify-center text-[11px] font-bold text-gray-500 shadow-lg">
                          +{project.members.length - 3}
                        </div>
                      )}
                    </div>
                    <span className="text-xs font-medium text-gray-500">{project.members.length} members</span>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </section>

        {/* Discover Rooms Section */}
        {allProjects.length > 0 && (
          <section className="space-y-4 pt-8 border-t border-white/5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">Discover Rooms</h2>
              <p className="text-xs text-gray-500">Public rooms you can join</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {allProjects.map(project => (
                <div 
                  key={project.id}
                  className="bg-[#111] border border-white/10 rounded-2xl p-6 hover:border-emerald-500/50 transition-all group"
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="w-10 h-10 bg-emerald-600/10 rounded-xl flex items-center justify-center">
                      <Users className="w-6 h-6 text-emerald-500" />
                    </div>
                    <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest bg-white/5 px-2 py-1 rounded">
                      {project.language}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold mb-2">{project.title}</h3>
                  <p className="text-sm text-gray-400 line-clamp-2 mb-4">{project.description}</p>
                  <button 
                    onClick={() => joinProject(project.id)}
                    className="w-full py-2 bg-emerald-600/10 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-600/20 rounded-lg text-sm font-bold transition-all"
                  >
                    Join Room
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* New Room Modal */}
      {showNewProject && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#111] border border-white/10 rounded-2xl p-8 max-w-md w-full space-y-6">
            <h2 className="text-2xl font-bold">Create Collaborative Room</h2>
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-400">Room Name</label>
                <input 
                  type="text"
                  value={newProjectTitle}
                  onChange={(e) => setNewProjectTitle(e.target.value)}
                  placeholder="My Awesome Room"
                  className="w-full bg-black border border-white/10 rounded-lg px-4 py-2 focus:border-blue-500 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-400">Language</label>
                <select 
                  value={newProjectLanguage}
                  onChange={(e) => setNewProjectLanguage(e.target.value)}
                  className="w-full bg-black border border-white/10 rounded-lg px-4 py-2 focus:border-blue-500 outline-none"
                >
                  <option value="javascript">JavaScript</option>
                  <option value="typescript">TypeScript</option>
                  <option value="cpp">C++</option>
                  <option value="python">Python</option>
                  <option value="html">HTML/CSS</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-400">Description</label>
                <textarea 
                  value={newProjectDescription}
                  onChange={(e) => setNewProjectDescription(e.target.value)}
                  placeholder="What is this room about?"
                  className="w-full bg-black border border-white/10 rounded-lg px-4 py-2 focus:border-blue-500 outline-none h-24 resize-none text-sm"
                />
              </div>
              <div className="flex space-x-3">
                <button 
                  onClick={() => setShowNewProject(false)}
                  className="flex-1 py-2 rounded-lg font-medium border border-white/10 hover:bg-white/5 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={createProject}
                  className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors"
                >
                  Create
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Join Room Modal */}
      {showJoinModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#111] border border-white/10 rounded-2xl p-8 max-w-md w-full space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold">Join Room</h2>
              <button onClick={() => setShowJoinModal(false)} className="p-2 hover:bg-white/5 rounded-full">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-400">Room ID / Project ID</label>
                <input 
                  type="text"
                  value={joinId}
                  onChange={(e) => setJoinId(e.target.value)}
                  placeholder="Paste project ID here..."
                  className="w-full bg-black border border-white/10 rounded-lg px-4 py-2 focus:border-blue-500 outline-none"
                />
              </div>
              <button 
                onClick={joinById}
                className="w-full py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors"
              >
                Join Room
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#111] border border-white/10 rounded-2xl p-8 max-w-md w-full space-y-6">
            <div className="flex items-center space-x-3 text-red-500">
              <Trash2 className="w-6 h-6" />
              <h2 className="text-2xl font-bold">Delete Room?</h2>
            </div>
            <p className="text-gray-400">
              Are you sure you want to delete this room? This action is permanent and all project data will be lost.
            </p>
            <div className="flex space-x-3">
              <button 
                onClick={() => {
                  setShowDeleteModal(false);
                  setProjectToDelete(null);
                }}
                className="flex-1 py-2 rounded-lg font-medium border border-white/10 hover:bg-white/5 transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={() => projectToDelete && deleteProject(projectToDelete)}
                className="flex-1 py-2 bg-red-600 hover:bg-red-700 rounded-lg font-medium transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Room Modal */}
      {showRenameModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#111] border border-white/10 rounded-2xl p-8 max-w-md w-full space-y-6">
            <h2 className="text-2xl font-bold">Rename Room</h2>
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-400">New Room Name</label>
                <input 
                  type="text"
                  value={renameTitle}
                  onChange={(e) => setRenameTitle(e.target.value)}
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
                  onClick={handleRenameProject}
                  className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Profile Update Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#111] border border-white/10 rounded-3xl p-8 max-w-2xl w-full space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <UserCircle className="w-8 h-8 text-blue-500" />
                <h2 className="text-2xl font-bold">Update Profile</h2>
              </div>
              <button onClick={() => setShowProfileModal(false)} className="p-2 hover:bg-white/5 rounded-full">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-widest flex items-center space-x-2">
                    <Globe className="w-3 h-3" />
                    <span>Bio</span>
                  </label>
                  <textarea 
                    value={editingProfile.bio || ''}
                    onChange={(e) => setEditingProfile({ ...editingProfile, bio: e.target.value })}
                    placeholder="Tell us about yourself..."
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-3 focus:border-blue-500 outline-none h-24 resize-none text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-widest flex items-center space-x-2">
                    <Target className="w-3 h-3" />
                    <span>Goals</span>
                  </label>
                  <textarea 
                    value={editingProfile.goals || ''}
                    onChange={(e) => setEditingProfile({ ...editingProfile, goals: e.target.value })}
                    placeholder="What do you want to achieve?"
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-3 focus:border-blue-500 outline-none h-24 resize-none text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-widest flex items-center space-x-2">
                    <Briefcase className="w-3 h-3" />
                    <span>Experience Level</span>
                  </label>
                  <select 
                    value={editingProfile.experienceLevel || 'beginner'}
                    onChange={(e) => setEditingProfile({ ...editingProfile, experienceLevel: e.target.value as any })}
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-2.5 focus:border-blue-500 outline-none text-sm"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="expert">Expert</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-widest flex items-center space-x-2">
                    <Layers className="w-3 h-3" />
                    <span>Project Focus</span>
                  </label>
                  <select 
                    value={editingProfile.projectType || 'hobby'}
                    onChange={(e) => setEditingProfile({ ...editingProfile, projectType: e.target.value as any })}
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-2.5 focus:border-blue-500 outline-none text-sm"
                  >
                    <option value="open-source">Open Source</option>
                    <option value="startup">Startup / MVP</option>
                    <option value="enterprise">Enterprise / Scale</option>
                    <option value="learning">Learning / Tutorial</option>
                    <option value="hobby">Hobby / Fun</option>
                  </select>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-widest flex items-center space-x-2">
                    <Heart className="w-3 h-3" />
                    <span>Coding Persona</span>
                  </label>
                  <select 
                    value={editingProfile.codingPersona || 'team-player'}
                    onChange={(e) => setEditingProfile({ ...editingProfile, codingPersona: e.target.value as any })}
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-2.5 focus:border-blue-500 outline-none text-sm"
                  >
                    <option value="logical-architect">Logical Architect (Structure first)</option>
                    <option value="creative-hacker">Creative Hacker (Fast & Iterative)</option>
                    <option value="perfectionist">Perfectionist (Clean & Precise)</option>
                    <option value="fast-learner">Fast Learner (Adapts quickly)</option>
                    <option value="team-player">Team Player (Collaborative)</option>
                    <option value="lone-wolf">Lone Wolf (Independent)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-widest flex items-center space-x-2">
                    <Clock className="w-3 h-3" />
                    <span>Availability</span>
                  </label>
                  <select 
                    value={editingProfile.availability || 'occasional'}
                    onChange={(e) => setEditingProfile({ ...editingProfile, availability: e.target.value as any })}
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-2.5 focus:border-blue-500 outline-none text-sm"
                  >
                    <option value="full-time">Full-time</option>
                    <option value="part-time">Part-time</option>
                    <option value="weekends">Weekends</option>
                    <option value="occasional">Occasional</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-widest">Skills (comma separated)</label>
                  <input 
                    type="text"
                    value={skillsInput}
                    onChange={(e) => setSkillsInput(e.target.value)}
                    placeholder="React, Node.js, C++..."
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-2.5 focus:border-blue-500 outline-none text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-widest">Interests (comma separated)</label>
                  <input 
                    type="text"
                    value={interestsInput}
                    onChange={(e) => setInterestsInput(e.target.value)}
                    placeholder="AI, Web3, Game Dev..."
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-2.5 focus:border-blue-500 outline-none text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-widest">Preferred Languages</label>
                  <input 
                    type="text"
                    value={languagesInput}
                    onChange={(e) => setLanguagesInput(e.target.value)}
                    placeholder="JavaScript, Python, C++..."
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-2.5 focus:border-blue-500 outline-none text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex space-x-4 pt-4">
              <button 
                onClick={() => setShowProfileModal(false)}
                className="flex-1 py-3 rounded-xl font-bold border border-white/10 hover:bg-white/5 transition-all"
              >
                Cancel
              </button>
              <button 
                onClick={handleUpdateProfile}
                disabled={profileSaving}
                className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 rounded-xl font-bold transition-all shadow-lg shadow-blue-600/20 flex items-center justify-center space-x-2"
              >
                {profileSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                <span>Save Profile</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Matching Modal */}
      {showMatching && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#111] border border-white/10 rounded-2xl p-8 max-w-2xl w-full space-y-6 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <button 
                  onClick={() => {
                    setMatchingMode('projects');
                    findMatches();
                  }}
                  className={`flex items-center space-x-2 px-4 py-2 rounded-xl transition-all ${matchingMode === 'projects' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-white/5'}`}
                >
                  <Sparkles className="w-5 h-5" />
                  <span className="font-bold">Find Projects</span>
                </button>
                <button 
                  onClick={() => {
                    setMatchingMode('developers');
                    findCollaborators();
                  }}
                  className={`flex items-center space-x-2 px-4 py-2 rounded-xl transition-all ${matchingMode === 'developers' ? 'bg-purple-600 text-white' : 'text-gray-400 hover:bg-white/5'}`}
                >
                  <Users className="w-5 h-5" />
                  <span className="font-bold">Find Collaborators</span>
                </button>
              </div>
              <button onClick={() => setShowMatching(false)} className="p-2 hover:bg-white/5 rounded-full">
                <X className="w-6 h-6" />
              </button>
            </div>

            {matchingLoading ? (
              <div className="flex flex-col items-center justify-center py-20 space-y-4">
                <Loader2 className="w-12 h-12 animate-spin text-blue-500" />
                <p className="text-gray-400 animate-pulse">
                  {matchingMode === 'projects' ? 'Finding the best projects for you...' : 'Finding the best developers for your project...'}
                </p>
              </div>
            ) : (matchingMode === 'projects' ? matchedProjects.length === 0 : matchedDevelopers.length === 0) ? (
              <div className="text-center py-12">
                <p className="text-gray-400">No matches found at the moment. Try updating your profile!</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {matchingMode === 'projects' ? (
                  matchedProjects.map(project => (
                    <div 
                      key={project.id}
                      className="bg-black border border-white/10 rounded-xl p-6 flex items-center justify-between group hover:border-blue-500/50 transition-all"
                    >
                      <div className="space-y-1">
                        <h3 className="font-bold text-lg">{project.title}</h3>
                        <p className="text-sm text-gray-400 line-clamp-1">{project.description}</p>
                        <div className="flex flex-wrap gap-2 mt-2">
                          {project.requiredSkills?.map(s => (
                            <span key={s} className="text-[10px] bg-blue-600/10 text-blue-400 px-2 py-0.5 rounded border border-blue-500/20">{s}</span>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <button 
                          onClick={() => {
                            setSelectedProjectForInvite(project);
                            setInviteMessage(`Hi! I'm ${profile.displayName}. I saw this project on AI Matchmaker and I'd love to collaborate! My skills include: ${profile.skills?.join(', ')}.`);
                            setShowInviteModal(true);
                          }}
                          className="px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-sm font-bold transition-colors flex items-center space-x-2"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span>Message & Join</span>
                        </button>
                        <button 
                          onClick={() => joinProject(project.id)}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm font-bold transition-colors"
                        >
                          Join
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  matchedDevelopers.map(dev => (
                    <div 
                      key={dev.uid}
                      className="bg-black border border-white/10 rounded-xl p-6 flex items-center justify-between group hover:border-purple-500/50 transition-all"
                    >
                      <div className="flex items-center space-x-4">
                        <img src={dev.photoURL} className="w-12 h-12 rounded-full border border-white/10" referrerPolicy="no-referrer" />
                        <div className="space-y-1">
                          <h3 className="font-bold text-lg">{dev.displayName}</h3>
                          <p className="text-xs text-purple-400 font-bold uppercase tracking-widest">{dev.codingPersona?.replace('-', ' ')}</p>
                          <div className="flex flex-wrap gap-2 mt-2">
                            {dev.skills?.slice(0, 3).map(s => (
                              <span key={s} className="text-[10px] bg-purple-600/10 text-purple-400 px-2 py-0.5 rounded border border-purple-500/20">{s}</span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button 
                        onClick={() => {
                          if (projects.length === 0) return;
                          setSelectedProjectForInvite({ ...projects[0], targetUid: dev.uid } as any);
                          setInviteMessage(`Hi ${dev.displayName}! I'm working on "${projects[0].title}" and I think your skills in ${dev.skills?.slice(0, 2).join(' and ')} would be a perfect fit. Would you like to collaborate?`);
                          setShowInviteModal(true);
                        }}
                        className="px-6 py-2 bg-purple-600 hover:bg-purple-700 rounded-lg text-sm font-bold transition-colors flex items-center space-x-2"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Invite</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Messages Dropdown */}
      <AnimatePresence>
        {showMessages && (
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="fixed top-20 right-6 w-80 bg-[#111] border border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden"
          >
            <div className="p-4 border-b border-white/5 flex items-center justify-between bg-white/5">
              <h3 className="font-bold text-sm uppercase tracking-widest text-gray-400">Recent Messages</h3>
              <span className="px-2 py-0.5 bg-blue-500 text-[10px] font-bold rounded-full">New</span>
            </div>
            <div className="max-h-96 overflow-y-auto">
              {conversations.length === 0 && projects.length === 0 ? (
                <div className="p-8 text-center text-gray-500 italic text-sm">
                  No active chats or notifications.
                </div>
              ) : (
                <div className="divide-y divide-white/5">
                  {conversations.map(conv => (
                    <div 
                      key={conv.otherId}
                      onClick={() => {
                        setChatPartner({ uid: conv.otherId, displayName: conv.otherName, photoURL: conv.otherPhoto });
                        setShowDirectChat(true);
                        markThreadAsRead(conv.otherId);
                      }}
                      className={`p-4 hover:bg-white/5 cursor-pointer transition-colors ${conv.unreadCount > 0 ? 'bg-blue-500/5' : ''}`}
                    >
                      <div className="flex items-start space-x-3">
                        <img 
                          src={allUsers.find(u => u.uid === conv.otherId)?.photoURL || conv.otherPhoto} 
                          className="w-10 h-10 rounded-full border border-white/10" 
                          referrerPolicy="no-referrer" 
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5">
                            <span className="font-bold text-xs truncate">
                              {allUsers.find(u => u.uid === conv.otherId)?.displayName || conv.otherName}
                            </span>
                            <span className="text-[8px] text-gray-500 uppercase">
                              {conv.lastMessage.timestamp?.toDate ? conv.lastMessage.timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now'}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-400 line-clamp-2">
                            {conv.lastMessage.senderId === user.uid ? <span className="text-blue-500 mr-1">You:</span> : null}
                            {conv.lastMessage.text}
                          </p>
                        </div>
                        {conv.unreadCount > 0 && <div className="w-2 h-2 bg-blue-500 rounded-full mt-2" />}
                      </div>
                    </div>
                  ))}
                  {projects.slice(0, 3).map(p => (
                    <div 
                      key={p.id}
                      onClick={() => navigate(`/project/${p.id}`)}
                      className="p-4 hover:bg-white/5 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-xs truncate pr-2">{p.title}</span>
                        <span className="text-[8px] text-gray-500 uppercase">Room</span>
                      </div>
                      <p className="text-[11px] text-gray-500 truncate">Open project chat...</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="p-3 bg-white/5 border-t border-white/5 text-center">
              <button className="text-[10px] font-bold text-blue-500 uppercase tracking-widest hover:text-blue-400">View All Activity</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {showInviteModal && selectedProjectForInvite && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
          <div className="bg-[#111] border border-white/10 rounded-2xl p-8 max-w-md w-full space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">{matchingMode === 'projects' ? 'Message & Join' : 'Invite to Project'}</h2>
              <button onClick={() => setShowInviteModal(false)} className="p-2 hover:bg-white/5 rounded-full">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="space-y-4">
              {matchingMode === 'projects' ? (
                <div className="p-4 bg-white/5 rounded-xl border border-white/5">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1">Project</p>
                  <p className="font-medium">{selectedProjectForInvite.title}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-widest">Select Your Project</label>
                  <select 
                    value={selectedProjectIdForInvite}
                    onChange={(e) => setSelectedProjectIdForInvite(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-2.5 focus:border-blue-500 outline-none text-sm"
                  >
                    <option value="">Choose a project...</option>
                    {projects.map(p => (
                      <option key={p.id} value={p.id}>{p.title}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-widest">Your Message</label>
                <textarea 
                  value={inviteMessage}
                  onChange={(e) => setInviteMessage(e.target.value)}
                  className="w-full bg-black border border-white/10 rounded-xl px-4 py-3 focus:border-blue-500 outline-none h-32 resize-none text-sm"
                  placeholder="Introduce yourself..."
                />
              </div>
            </div>

            <div className="flex space-x-4">
              <button 
                onClick={() => setShowInviteModal(false)}
                className="flex-1 py-3 rounded-xl font-bold border border-white/10 hover:bg-white/5 transition-all"
              >
                Cancel
              </button>
              <button 
                onClick={sendInvite}
                disabled={inviting}
                className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 rounded-xl font-bold transition-all shadow-lg shadow-blue-600/20 flex items-center justify-center space-x-2"
              >
                {inviting ? <Loader2 className="w-5 h-5 animate-spin" /> : (matchingMode === 'projects' ? <Send className="w-4 h-4" /> : <Plus className="w-4 h-4" />)}
                <span>{matchingMode === 'projects' ? 'Send & Join' : 'Send Invitation'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Direct Chat Modal (WhatsApp Style - Full Screen) */}
      {showDirectChat && chatPartner && (
        <div className="fixed inset-0 bg-black z-[70] flex flex-col">
          {/* Header */}
          <div className="p-4 border-b border-white/10 flex items-center justify-between bg-[#0a0a0a] h-20">
            <div className="flex items-center space-x-4">
              <button 
                onClick={() => setShowDirectChat(false)}
                className="p-2 hover:bg-white/5 rounded-full text-gray-400 mr-2"
              >
                <ChevronRight className="w-6 h-6 rotate-180" />
              </button>
              <img 
                src={allUsers.find(u => u.uid === chatPartner.uid)?.photoURL || chatPartner.photoURL} 
                className="w-12 h-12 rounded-full border border-white/10" 
                referrerPolicy="no-referrer" 
              />
              <div>
                <h2 className="text-xl font-bold">{allUsers.find(u => u.uid === chatPartner.uid)?.displayName || chatPartner.displayName}</h2>
                <div className="flex items-center space-x-1.5">
                  <div className="w-2 h-2 bg-emerald-500 rounded-full" />
                  <span className="text-xs text-gray-400 font-bold uppercase tracking-widest">Active Now</span>
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <button onClick={() => setShowDirectChat(false)} className="p-3 hover:bg-white/5 rounded-full text-gray-400 transition-colors">
                <X className="w-7 h-7" />
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-6 md:p-12 space-y-6 bg-[#050505] custom-scrollbar">
            <div className="max-w-4xl mx-auto space-y-6">
              {conversations.find(c => c.otherId === chatPartner.uid)?.messages.map((msg: any) => (
                <div 
                  key={msg.id}
                  className={`flex ${msg.senderId === user.uid ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-[85%] md:max-w-[70%] rounded-3xl px-6 py-4 text-base shadow-lg ${
                    msg.senderId === user.uid 
                      ? 'bg-blue-600 text-white rounded-tr-none' 
                      : 'bg-[#1a1a1a] text-gray-200 rounded-tl-none border border-white/5'
                  }`}>
                    {msg.type === 'request' && (
                      <div className="mb-4 p-4 bg-black/30 rounded-2xl border border-white/10 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-bold text-blue-400 uppercase tracking-widest text-xs mb-1">Collaboration Request</p>
                            <p className="text-lg font-medium text-white">Project: {msg.projectTitle}</p>
                          </div>
                          <Layers className="w-6 h-6 text-blue-500/50" />
                        </div>
                        
                        {msg.recipientId === user.uid && (
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              joinProject(msg.projectId);
                            }}
                            className="w-full py-3 bg-blue-500 hover:bg-blue-400 text-white rounded-xl font-bold text-sm uppercase tracking-widest transition-all shadow-xl shadow-blue-500/20 flex items-center justify-center space-x-2"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Join Project Room</span>
                          </button>
                        )}
                      </div>
                    )}
                    <p className="leading-relaxed">{msg.text}</p>
                    <div className={`text-[10px] mt-2 font-medium ${msg.senderId === user.uid ? 'text-blue-200' : 'text-gray-500'} text-right uppercase tracking-wider`}>
                      {msg.timestamp?.toDate ? msg.timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Input Area */}
          <div className="p-6 border-t border-white/10 bg-[#0a0a0a]">
            <div className="max-w-4xl mx-auto flex items-end space-x-4">
              <div className="flex-1 relative">
                <textarea 
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendDirectMessage();
                    }
                  }}
                  className="w-full bg-black border border-white/10 rounded-2xl px-6 py-4 focus:border-blue-500 outline-none min-h-[60px] max-h-[200px] resize-none text-base custom-scrollbar transition-all"
                  placeholder="Type a message..."
                />
              </div>
              <button 
                onClick={sendDirectMessage}
                disabled={sendingChat || !chatInput.trim()}
                className="p-4 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:hover:bg-blue-600 rounded-2xl text-white transition-all shadow-2xl shadow-blue-600/40 flex-shrink-0"
              >
                {sendingChat ? <Loader2 className="w-6 h-6 animate-spin" /> : <Send className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
