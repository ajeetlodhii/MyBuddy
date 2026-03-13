import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  MessageSquare, 
  Settings, 
  Trash2, 
  Moon, 
  Sun, 
  PanelLeftClose, 
  PanelLeftOpen,
  Sparkles,
  Image as ImageIcon,
  Search,
  Mic,
  Send,
  User,
  Bot,
  Copy,
  Check,
  RotateCcw,
  MoreVertical,
  ExternalLink,
  LogOut,
  LogIn,
  X,
  Cpu,
  Type
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { cn, generateId } from './lib/utils';
import { ai, MODELS, ChatMessage, ChatSession, generateImage } from './services/gemini';
import { format } from 'date-fns';
import { auth, db, signInWithGoogle, logout } from './lib/firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  orderBy, 
  setDoc,
  serverTimestamp,
  getDocs,
  writeBatch
} from 'firebase/firestore';

// --- Types ---

interface AppSettings {
  model: string;
  systemInstruction: string;
  useSearch: boolean;
  temperature: number;
}

// --- Components ---

const SettingsModal = ({ 
  isOpen, 
  onClose, 
  settings, 
  onUpdateSettings 
}: { 
  isOpen: boolean; 
  onClose: () => void; 
  settings: AppSettings;
  onUpdateSettings: (s: AppSettings) => void;
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <motion.div 
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white dark:bg-zinc-900 w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800"
      >
        <div className="p-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings size={20} className="text-emerald-500" />
            <h2 className="text-xl font-display font-bold">Settings</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-bold flex items-center gap-2">
              <Cpu size={16} /> AI Model
            </label>
            <select 
              value={settings.model}
              onChange={(e) => onUpdateSettings({ ...settings, model: e.target.value })}
              className="w-full bg-zinc-100 dark:bg-zinc-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-emerald-500"
            >
              <option value={MODELS.CHAT}>Gemini 3.1 Pro (Advanced)</option>
              <option value={MODELS.FAST}>Gemini 3 Flash (Fast)</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-bold flex items-center gap-2">
              <Type size={16} /> Custom Instructions
            </label>
            <textarea 
              value={settings.systemInstruction}
              onChange={(e) => onUpdateSettings({ ...settings, systemInstruction: e.target.value })}
              placeholder="How should MyBuddy behave?"
              className="w-full bg-zinc-100 dark:bg-zinc-800 border-none rounded-xl p-3 text-sm focus:ring-2 focus:ring-emerald-500 min-h-[100px]"
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <label className="text-sm font-bold">Web Search Grounding</label>
              <p className="text-xs text-zinc-500">Allow MyBuddy to search the web for real-time info</p>
            </div>
            <button 
              onClick={() => onUpdateSettings({ ...settings, useSearch: !settings.useSearch })}
              className={cn(
                "w-12 h-6 rounded-full transition-colors relative",
                settings.useSearch ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700"
              )}
            >
              <div className={cn(
                "absolute top-1 w-4 h-4 rounded-full bg-white transition-all",
                settings.useSearch ? "left-7" : "left-1"
              )} />
            </button>
          </div>

          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <button 
              onClick={() => {
                if (confirm('Are you sure you want to clear all chat history? This cannot be undone.')) {
                  alert('History clearing is currently available via the sidebar for your security.');
                }
              }}
              className="w-full flex items-center justify-center gap-2 p-3 rounded-xl border border-red-200 dark:border-red-900/30 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors text-sm font-bold"
            >
              <Trash2 size={16} />
              Clear All Conversations
            </button>
          </div>
        </div>

        <div className="p-6 bg-zinc-50 dark:bg-zinc-800/50 flex justify-end">
          <button 
            onClick={onClose}
            className="bg-emerald-500 text-white px-6 py-2 rounded-xl font-bold hover:bg-emerald-600 transition-colors shadow-lg shadow-emerald-500/20"
          >
            Save Changes
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const Sidebar = ({ 
  sessions, 
  currentSessionId, 
  onSelectSession, 
  onNewChat, 
  onDeleteSession,
  isOpen,
  setIsOpen,
  user,
  onLogin,
  onLogout,
  onOpenSettings
}: {
  sessions: ChatSession[];
  currentSessionId: string | null;
  onSelectSession: (id: string) => void;
  onNewChat: () => void;
  onDeleteSession: (id: string) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  user: FirebaseUser | null;
  onLogin: () => void;
  onLogout: () => void;
  onOpenSettings: () => void;
}) => {
  return (
    <motion.div 
      initial={false}
      animate={{ width: isOpen ? 280 : 0, opacity: isOpen ? 1 : 0 }}
      className={cn(
        "h-full bg-zinc-50 dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden",
        !isOpen && "border-none"
      )}
    >
      <div className="p-4 flex items-center gap-2">
        <button 
          onClick={onNewChat}
          className="flex-1 flex items-center gap-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors shadow-sm"
        >
          <Plus size={18} />
          <span>New Chat</span>
        </button>
        <button 
          onClick={onOpenSettings}
          className="p-2 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-xl transition-colors"
          title="Settings"
        >
          <Settings size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 space-y-1">
        {sessions.length === 0 && (
          <div className="p-4 text-center space-y-2">
            <p className="text-xs text-zinc-500">No conversations yet</p>
          </div>
        )}
        {sessions.map((session) => (
          <div 
            key={session.id}
            className={cn(
              "group relative flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm cursor-pointer transition-all",
              currentSessionId === session.id 
                ? "bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100" 
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/50"
            )}
            onClick={() => onSelectSession(session.id)}
          >
            <MessageSquare size={16} className="shrink-0 opacity-60" />
            <span className="truncate flex-1">{session.title}</span>
            <button 
              onClick={(e) => {
                e.stopPropagation();
                onDeleteSession(session.id);
              }}
              className="opacity-0 group-hover:opacity-100 p-1 hover:bg-zinc-300 dark:hover:bg-zinc-700 rounded-md transition-all"
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>

      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
        {user ? (
          <div className="space-y-2">
            <div className="flex items-center gap-3 px-3 py-2 text-sm text-zinc-600 dark:text-zinc-400">
              <img src={user.photoURL || ''} alt="" className="w-8 h-8 rounded-full" />
              <div className="flex-1 min-w-0">
                <p className="font-bold truncate text-zinc-900 dark:text-zinc-100">{user.displayName}</p>
                <p className="text-[10px] truncate opacity-60">{user.email}</p>
              </div>
            </div>
            <button 
              onClick={onLogout}
              className="w-full flex items-center gap-3 px-3 py-2 text-sm text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-xl transition-colors"
            >
              <LogOut size={16} />
              <span>Sign Out</span>
            </button>
          </div>
        ) : (
          <button 
            onClick={onLogin}
            className="w-full flex items-center justify-center gap-3 px-3 py-3 bg-emerald-500 text-white rounded-xl text-sm font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20"
          >
            <LogIn size={18} />
            <span>Sign in with Google</span>
          </button>
        )}
      </div>
    </motion.div>
  );
};

const MessageItem = ({ message }: { message: ChatMessage }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "flex gap-4 p-4 md:p-6 rounded-2xl transition-colors",
        message.role === 'user' 
          ? "bg-transparent" 
          : "bg-zinc-50 dark:bg-zinc-900/50"
      )}
    >
      <div className={cn(
        "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-1 shadow-sm",
        message.role === 'user' 
          ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" 
          : "bg-emerald-500 text-white"
      )}>
        {message.role === 'user' ? <User size={16} /> : <Bot size={16} />}
      </div>

      <div className="flex-1 min-w-0 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider opacity-50">
            {message.role === 'user' ? 'You' : 'MyBuddy'}
          </span>
          <div className="flex items-center gap-1">
            <button 
              onClick={handleCopy}
              className="p-1.5 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-md transition-colors text-zinc-500"
              title="Copy message"
            >
              {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
            </button>
          </div>
        </div>

        <div className="markdown-body prose dark:prose-invert max-w-none">
          <ReactMarkdown>{message.content}</ReactMarkdown>
        </div>

        {message.imageUrl && (
          <div className="mt-4 rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 shadow-lg max-w-2xl">
            <img 
              src={message.imageUrl} 
              alt="Generated content" 
              className="w-full h-auto object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
        )}

        {message.type === 'error' && (
          <div className="mt-2 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm">
            {message.content}
          </div>
        )}
      </div>
    </motion.div>
  );
};

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('mybuddy_theme');
      if (saved) return saved === 'dark';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings>({
    model: MODELS.CHAT,
    systemInstruction: "You are MyBuddy, an advanced AI companion.",
    useSearch: false,
    temperature: 0.7
  });

  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [selectedImage, setSelectedImage] = useState<{ data: string; mimeType: string } | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- Auth & Sync ---

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) {
        setSessions([]);
        setCurrentSessionId(null);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'sessions'), 
      where('userId', '==', user.uid),
      orderBy('lastUpdated', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ChatSession));
      setSessions(docs);
    });

    return unsubscribe;
  }, [user]);

  useEffect(() => {
    if (!currentSessionId || !user) return;

    const q = query(
      collection(db, 'sessions', currentSessionId, 'messages'),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ChatMessage));
      setSessions(prev => prev.map(s => 
        s.id === currentSessionId ? { ...s, messages: msgs } : s
      ));
    });

    return unsubscribe;
  }, [currentSessionId, user]);

  useEffect(() => {
    if (typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)) {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInput(prev => prev + (prev ? ' ' : '') + transcript);
        setIsListening(false);
      };

      recognitionRef.current.onerror = () => {
        setIsListening(false);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      recognitionRef.current?.start();
      setIsListening(true);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = (reader.result as string).split(',')[1];
        setSelectedImage({
          data: base64,
          mimeType: file.type
        });
      };
      reader.readAsDataURL(file);
    }
  };

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      document.body.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
      localStorage.setItem('mybuddy_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.body.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
      localStorage.setItem('mybuddy_theme', 'light');
    }
  }, [isDarkMode]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [sessions, currentSessionId]);

  const currentSession = sessions.find(s => s.id === currentSessionId);

  const handleNewChat = async () => {
    if (!user) {
      alert("Please sign in to save your chats!");
      return;
    }

    const sessionId = generateId();
    const newSession = {
      id: sessionId,
      userId: user.uid,
      title: 'New Conversation',
      lastUpdated: Date.now()
    };

    await setDoc(doc(db, 'sessions', sessionId), newSession);
    setCurrentSessionId(sessionId);
  };

  const handleDeleteSession = async (id: string) => {
    if (!user) return;
    await deleteDoc(doc(db, 'sessions', id));
    if (currentSessionId === id) {
      setCurrentSessionId(null);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;

    if (!user) {
      alert("Please sign in to chat!");
      return;
    }

    let sessionId = currentSessionId;
    if (!sessionId) {
      sessionId = generateId();
      const newSession = {
        id: sessionId,
        userId: user.uid,
        title: input.trim().substring(0, 30),
        lastUpdated: Date.now()
      };
      await setDoc(doc(db, 'sessions', sessionId), newSession);
      setCurrentSessionId(sessionId);
    }

    const messageId = generateId();
    const userMessage: ChatMessage = {
      id: messageId,
      sessionId: sessionId,
      role: 'user',
      content: input,
      timestamp: Date.now()
    };

    const currentInput = input;
    setInput('');
    setIsLoading(true);

    try {
      await setDoc(doc(db, 'sessions', sessionId, 'messages', messageId), userMessage);
      await updateDoc(doc(db, 'sessions', sessionId), { lastUpdated: Date.now() });

      const imageKeywords = ['generate image', 'create image', 'draw', 'make a picture', 'show me a picture of'];
      const isImageRequest = imageKeywords.some(k => currentInput.toLowerCase().includes(k));

      if (isImageRequest && !selectedImage) {
        setIsGeneratingImage(true);
        const imageUrl = await generateImage(currentInput);
        setIsGeneratingImage(false);

        const botMessage: ChatMessage = {
          id: generateId(),
          sessionId: sessionId,
          role: 'model',
          content: imageUrl ? `I've generated this image based on your request: "${currentInput}"` : "I'm sorry, I couldn't generate that image right now.",
          timestamp: Date.now(),
          type: imageUrl ? 'image' : 'error',
          imageUrl: imageUrl || undefined
        };

        await setDoc(doc(db, 'sessions', sessionId, 'messages', botMessage.id), botMessage);
      } else {
        const history = currentSession?.messages.map(m => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.content }]
        })) || [];

        const response = await ai.models.generateContent({
          model: settings.model,
          contents: [
            ...history,
            {
              role: 'user',
              parts: [
                { text: currentInput },
                ...(selectedImage ? [{
                  inlineData: {
                    data: selectedImage.data,
                    mimeType: selectedImage.mimeType
                  }
                }] : [])
              ]
            }
          ],
          config: {
            systemInstruction: settings.systemInstruction,
            tools: settings.useSearch ? [{ googleSearch: {} }] : undefined
          }
        });

        const botMessage: ChatMessage = {
          id: generateId(),
          sessionId: sessionId,
          role: 'model',
          content: response.text || "I'm sorry, I couldn't process that request.",
          timestamp: Date.now()
        };

        await setDoc(doc(db, 'sessions', sessionId, 'messages', botMessage.id), botMessage);
        setSelectedImage(null);
      }
    } catch (error: any) {
      console.error("Chat error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-sans overflow-hidden">
      {/* Sidebar */}
      <Sidebar 
        sessions={sessions}
        currentSessionId={currentSessionId}
        onSelectSession={setCurrentSessionId}
        onNewChat={handleNewChat}
        onDeleteSession={handleDeleteSession}
        isOpen={isSidebarOpen}
        setIsOpen={setIsSidebarOpen}
        user={user}
        onLogin={signInWithGoogle}
        onLogout={logout}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Settings Modal */}
      <SettingsModal 
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={setSettings}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col relative min-w-0">
        {/* Header */}
        <header className="h-16 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between px-4 shrink-0 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md z-10">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors"
            >
              {isSidebarOpen ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}
            </button>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20">
                <Sparkles size={18} />
              </div>
              <h1 className="font-display font-bold text-lg tracking-tight">MyBuddy</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button 
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors"
              title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
            </button>
          </div>
        </header>

        {/* Chat Area */}
        <main 
          ref={scrollRef}
          className="flex-1 overflow-y-auto scroll-smooth"
        >
          {!currentSession || currentSession.messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center max-w-2xl mx-auto space-y-8">
              <motion.div 
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="w-20 h-20 rounded-3xl bg-emerald-500 flex items-center justify-center text-white shadow-2xl shadow-emerald-500/40"
              >
                <Sparkles size={40} />
              </motion.div>
              <div className="space-y-2">
                <h2 className="text-3xl font-display font-bold tracking-tight">How can I help you today?</h2>
                <p className="text-zinc-500 dark:text-zinc-400">
                  MyBuddy is your advanced AI companion for creativity, productivity, and learning.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
                {[
                  { icon: <ImageIcon className="text-blue-500" />, title: "Generate an image", desc: "A futuristic city in cyberpunk style" },
                  { icon: <Search className="text-emerald-500" />, title: "Search the web", desc: "Latest news about space exploration" },
                  { icon: <MessageSquare className="text-purple-500" />, title: "Creative writing", desc: "Write a short story about a time traveler" },
                  { icon: <Sparkles className="text-orange-500" />, title: "Brainstorm ideas", desc: "New features for a productivity app" }
                ].map((item, i) => (
                  <button 
                    key={i}
                    onClick={() => setInput(item.desc)}
                    className="flex flex-col items-start p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-all text-left group"
                  >
                    <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 mb-3 group-hover:scale-110 transition-transform">
                      {item.icon}
                    </div>
                    <span className="font-bold text-sm">{item.title}</span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto py-8 px-4 space-y-2">
              {currentSession.messages.map((message) => (
                <MessageItem key={message.id} message={message} />
              ))}
              {isLoading && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex gap-4 p-4 md:p-6"
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center text-white shrink-0 animate-pulse">
                    <Bot size={16} />
                  </div>
                  <div className="flex items-center gap-2 text-sm text-zinc-500">
                    <div className="flex gap-1">
                      <span className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                      <span className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                      <span className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce"></span>
                    </div>
                    <span>{isGeneratingImage ? "Generating your masterpiece..." : "MyBuddy is thinking..."}</span>
                  </div>
                </motion.div>
              )}
            </div>
          )}
        </main>

        {/* Input Area */}
        <footer className="p-4 md:p-6 bg-gradient-to-t from-white dark:from-zinc-950 via-white dark:via-zinc-950 to-transparent">
          <div className="max-w-4xl mx-auto">
            <AnimatePresence>
              {selectedImage && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="mb-4 relative inline-block"
                >
                  <img 
                    src={`data:${selectedImage.mimeType};base64,${selectedImage.data}`} 
                    alt="Selected" 
                    className="h-24 w-auto rounded-xl border-2 border-emerald-500 shadow-lg"
                  />
                  <button 
                    onClick={() => setSelectedImage(null)}
                    className="absolute -top-2 -right-2 bg-red-500 text-white p-1 rounded-full shadow-md hover:bg-red-600 transition-colors"
                  >
                    <X size={14} />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="relative group">
              <form 
                onSubmit={handleSendMessage}
                className="relative flex items-end gap-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-2 pl-4 focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500/50 transition-all shadow-sm"
              >
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileChange} 
                  accept="image/*" 
                  className="hidden" 
                />
                <button 
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2.5 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-xl text-zinc-500 transition-all mb-0.5"
                  title="Upload Image"
                >
                  <ImageIcon size={20} />
                </button>

                <textarea 
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder="Message MyBuddy..."
                  className="flex-1 bg-transparent border-none focus:ring-0 resize-none py-3 text-sm max-h-40 min-h-[44px]"
                  rows={1}
                />
                
                <div className="flex items-center gap-1 pb-1 pr-1">
                  <button 
                    type="button"
                    onClick={() => setSettings({ ...settings, useSearch: !settings.useSearch })}
                    className={cn(
                      "p-2 rounded-xl transition-all",
                      settings.useSearch 
                        ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/20" 
                        : "hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500"
                    )}
                    title="Search Grounding"
                  >
                    <Search size={20} />
                  </button>
                  <button 
                    type="button"
                    onClick={toggleListening}
                    className={cn(
                      "p-2 rounded-xl transition-all",
                      isListening 
                        ? "bg-red-500 text-white animate-pulse" 
                        : "hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500"
                    )}
                    title="Voice Input"
                  >
                    <Mic size={20} />
                  </button>
                  <button 
                    type="submit"
                    disabled={!input.trim() || isLoading}
                    className={cn(
                      "p-2 rounded-xl transition-all",
                      input.trim() && !isLoading
                        ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/20"
                        : "text-zinc-400 cursor-not-allowed"
                    )}
                  >
                    <Send size={20} />
                  </button>
                </div>
              </form>
            </div>
            <p className="text-[10px] text-center mt-3 text-zinc-500 dark:text-zinc-400">
              MyBuddy can make mistakes. Check important info.
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
