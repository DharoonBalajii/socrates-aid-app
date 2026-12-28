import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import { BookOpen, Download, FileText, LogOut, Plus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ClassRoom } from '@/lib/classes';
import { functionError } from '@/lib/functionError';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/use-toast';
import { dayGroup, timeAgoInline } from '@/lib/time';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar,
} from '@/components/ui/sidebar';
import { Logo } from '@/components/brand/Logo';
import { Confirm } from '@/components/classes/Confirm';
import { JoinWithCode } from '@/components/classes/JoinWithCode';
import { Composer } from '@/components/chat/Composer';
import { StudentMessage, Thinking, TutorMessage } from '@/components/chat/Messages';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  image_url?: string;
  document_url?: string;
  document_name?: string;
  created_at: string;
}

interface Chat {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface Resource {
  id: string;
  title: string;
  description: string | null;
  class_id: string | null;
  document_name: string;
  document_url: string;
  created_at: string;
}

const QUICK_REPLIES = ['Give me a hint', "I'm not sure", 'Explain the question'];

const STARTERS: Record<string, string> = {
  Mathematics: 'How do I integrate x cos x?',
  'Data Structures and Algorithm': 'Why does a binary search need a sorted list?',
  'Computational Structures': 'How do I simplify a truth table?',
  'Problem Solving using Python': 'Why does my loop stop one step early?',
  'Operating System': 'How can two processes deadlock?',
  'Technical English': 'How do I start a lab report?',
  'Engineering Physics': 'Why is work zero at constant volume?',
  'Applied Chemistry': 'How do I balance this equation?',
};

const ACCEPTED_FILES = {
  'image/*': ['.png', '.jpg', '.jpeg', '.webp'],
  'application/pdf': ['.pdf'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
};

const byNewest = (chats: Chat[]) => {
  const groups = new Map<string, Chat[]>();
  chats.forEach((chat) => {
    const label = dayGroup(chat.updated_at ?? chat.created_at);
    groups.set(label, [...(groups.get(label) ?? []), chat]);
  });
  return [...groups];
};

interface HistoryProps {
  chats: Chat[];
  currentChat: string | null;
  view: 'chat' | 'materials';
  onNew: () => void;
  onOpen: (id: string) => void;
  onMaterials: () => void;
}

const HistorySidebar = ({ chats, currentChat, view, onNew, onOpen, onMaterials }: HistoryProps) => {
  const { profile, user, signOut } = useAuth();
  const { setOpenMobile } = useSidebar();
  const go = (action: () => void) => () => {
    action();
    setOpenMobile(false);
  };

  return (
    <Sidebar>
      <SidebarHeader className="gap-4 p-4">
        <Logo />
        <div className="space-y-1.5">
          <Button onClick={go(onNew)} className="w-full justify-start rounded-xl">
            <Plus />
            New question
          </Button>
          <Button
            onClick={go(onMaterials)}
            variant="ghost"
            aria-current={view === 'materials' ? 'page' : undefined}
            className={cn('w-full justify-start rounded-xl', view === 'materials' && 'bg-card hover:bg-card')}
          >
            <BookOpen />
            Class materials
          </Button>
        </div>
      </SidebarHeader>
      <SidebarContent className="px-2">
        {byNewest(chats).map(([label, group]) => (
          <SidebarGroup key={label} className="py-1.5">
            <SidebarGroupLabel className="text-muted-foreground">{label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.map((chat) => (
                  <SidebarMenuItem key={chat.id}>
                    <SidebarMenuButton
                      onClick={go(() => onOpen(chat.id))}
                      isActive={view === 'chat' && currentChat === chat.id}
                      className="rounded-lg"
                    >
                      <span className="truncate">{chat.title === 'New Chat' ? 'New question' : chat.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="flex-row items-center justify-between gap-2 border-t border-sidebar-border p-4">
        <div className="min-w-0 text-sm">
          <p className="truncate font-semibold">{profile?.full_name || user?.email}</p>
          {profile?.class_number && <p className="truncate text-muted-foreground">{profile.class_number}</p>}
        </div>
        <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out" title="Sign out">
          <LogOut />
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
};

const Materials = ({ resources, classes, onLeave }: { resources: Resource[]; classes: ClassRoom[]; onLeave: (room: ClassRoom) => void }) => {
  const [chosen, setChosen] = useState('all');
  const active = classes.some((c) => c.id === chosen) ? chosen : 'all';
  const shown = active === 'all' ? resources : resources.filter((r) => r.class_id === active);

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-5 py-8 md:py-12">
        <h1 className="text-3xl font-bold tracking-tight">Class materials</h1>
        <p className="mt-2 text-muted-foreground">
          {classes.length > 0 ? 'Notes and sheets your teachers have shared.' : 'You are not in a class yet. Your teacher has a link or a code for you.'}
        </p>

        {classes.length > 1 && (
          <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filter by class">
            {[{ id: 'all', name: 'All classes' }, ...classes].map((c) => (
              <Button key={c.id} size="sm" variant={active === c.id ? 'default' : 'secondary'} aria-pressed={active === c.id} onClick={() => setChosen(c.id)}>
                {c.name}
              </Button>
            ))}
          </div>
        )}

        {classes.length > 0 && (shown.length === 0 ? (
          <p className="mt-6 rounded-2xl bg-muted px-6 py-10 text-center text-muted-foreground">
            Nothing here yet. Files show up as soon as a teacher adds them.
          </p>
        ) : (
          <ul className="mt-6 divide-y rounded-2xl border bg-card" data-materials>
            {shown.map((r) => (
              <li key={r.id} className="flex items-start gap-4 p-5">
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold leading-snug">{r.title}</h2>
                  {r.description && <p className="mt-1 text-muted-foreground">{r.description}</p>}
                  <p className="mt-2 truncate text-sm text-muted-foreground">
                    {classes.find((c) => c.id === r.class_id)?.name}, added {timeAgoInline(r.created_at)}
                  </p>
                </div>
                <Button variant="secondary" size="sm" asChild>
                  <a href={r.document_url} download={r.document_name} aria-label={`Download ${r.document_name}`}>
                    <Download />
                    <span className="hidden sm:inline">Download</span>
                  </a>
                </Button>
              </li>
            ))}
          </ul>
        ))}

        {classes.length > 0 && (
          <section className="mt-12">
            <h2 className="text-xl font-bold">Your classes</h2>
            <ul className="mt-2 divide-y">
              {classes.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.name}</p>
                    <p className="truncate text-sm text-muted-foreground">{c.subject} with {c.teacher_name}</p>
                  </div>
                  <Confirm
                    trigger={<Button variant="ghost" size="sm" aria-label={`Leave ${c.name}`} className="text-muted-foreground">Leave</Button>}
                    title={`Leave ${c.name}?`}
                    description="You lose its materials, and your teacher no longer sees your questions. You need the link to join again."
                    cancel="Stay"
                    action="Leave class"
                    onConfirm={() => onLeave(c)}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="mt-8"><JoinWithCode /></div>
      </div>
    </div>
  );
};

const StudentChat = () => {
  const { user, profile, loading } = useAuth();
  const { toast } = useToast();
  const [chats, setChats] = useState<Chat[]>([]);
  const [currentChat, setCurrentChat] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadedChat, setLoadedChat] = useState<string | null>(null);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [document, setDocument] = useState<{ url: string; name: string } | null>(null);
  const [view, setView] = useState<'chat' | 'materials'>('chat');
  const [resources, setResources] = useState<Resource[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const currentChatRef = useRef<string | null>(null);
  currentChatRef.current = currentChat;

  const showError = useCallback(
    (title: string, description: string) => toast({ title, description, variant: 'destructive' }),
    [toast],
  );

  const { getRootProps, getInputProps, isDragActive, open: openFilePicker } = useDropzone({
    accept: ACCEPTED_FILES,
    maxFiles: 1,
    noClick: true,
    noKeyboard: true,
    onDropAccepted: ([file]) => {
      const reader = new FileReader();
      reader.onload = () => {
        const url = reader.result as string;
        if (file.type.startsWith('image/')) setImage(url);
        else setDocument({ url, name: file.name });
      };
      reader.readAsDataURL(file);
    },
    onDropRejected: () => showError('That file can’t be added', 'Use one photo, PDF, DOC or DOCX file.'),
  });

  const addMessage = useCallback((message: Message) => {
    setFreshIds((ids) => new Set(ids).add(message.id));
    setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
  }, []);

  const loadChats = useCallback(async () => {
    if (!user) return [];
    const { data } = await supabase
      .from('chats')
      .select('*')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false });
    if (data) setChats(data);
    return data ?? [];
  }, [user]);

  const loadClasses = useCallback(async () => {
    const [found, materials] = await Promise.all([
      supabase.from('classes').select('*').order('created_at', { ascending: false }),
      supabase.from('teacher_resources').select('*').order('created_at', { ascending: false }),
    ]);
    const error = found.error ?? materials.error;
    if (error) showError('Your classes did not load', error.message);
    if (found.data) setClasses(found.data);
    if (materials.data) setResources(materials.data);
  }, [showError]);

  const leaveClass = async (room: ClassRoom) => {
    const { error } = await supabase.from('class_members').delete().eq('class_id', room.id).eq('student_id', user!.id);
    if (error) showError(`You are still in ${room.name}`, 'Try again in a minute.');
    else toast({ title: `You left ${room.name}` });
    loadClasses();
  };

  useEffect(() => {
    if (!user) return;
    loadChats().then((data) => {
      if (data.length > 0) setCurrentChat((current) => current ?? data[0].id);
    });
    supabase
      .from('subjects')
      .select('name')
      .eq('user_id', user.id)
      .then(({ data }) => data && setSubjects(data.map((s) => s.name)));
    loadClasses();
  }, [user, loadChats, loadClasses]);

  useEffect(() => {
    if (!currentChat) return;
    supabase
      .from('messages')
      .select('*')
      .eq('chat_id', currentChat)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (!data || currentChatRef.current !== currentChat) return;
        setLoadedChat(currentChat);
        // Keep anything that was sent while this was loading.
        setMessages((prev) => {
          const loaded = data as Message[];
          return [...loaded, ...prev.filter((m) => !loaded.some((l) => l.id === m.id))];
        });
      });
  }, [currentChat]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isLoading]);

  const openChat = (id: string) => {
    setView('chat');
    if (id === currentChat) return;
    setMessages([]);
    setCurrentChat(id);
  };

  // The chat is only saved once there is a first message to put in it.
  const startNew = () => {
    setView('chat');
    setCurrentChat(null);
    setMessages([]);
  };

  const sendMessage = async (text = input) => {
    if (isLoading || !user || (!text.trim() && !image && !document)) return;
    setIsLoading(true);
    const sent = { text, image, document };
    setInput('');
    setImage(null);
    setDocument(null);

    let saved = false;
    try {
      let chatId = currentChat;
      if (!chatId) {
        const { data, error } = await supabase
          .from('chats')
          .insert({ user_id: user.id, title: 'New Chat' })
          .select()
          .single();
        if (error) throw error;
        chatId = data.id;
        setChats((prev) => [data, ...prev]);
        setCurrentChat(chatId);
        currentChatRef.current = chatId;
      }

      const { data: message, error: insertError } = await supabase
        .from('messages')
        .insert({
          chat_id: chatId,
          user_id: user.id,
          role: 'user',
          content: sent.text,
          image_url: sent.image,
          document_url: sent.document?.url,
          document_name: sent.document?.name,
        })
        .select()
        .single();
      if (insertError) throw insertError;
      saved = true;
      if (currentChatRef.current === chatId) addMessage(message as Message);

      const { error } = await supabase.functions.invoke('socrates-chat', {
        body: {
          message: sent.text,
          imageUrl: sent.image,
          documentUrl: sent.document?.url,
          documentName: sent.document?.name,
          chatId,
        },
      });
      if (error) throw new Error(await functionError(error));

      const { data: replies } = await supabase
        .from('messages')
        .select('*')
        .eq('chat_id', chatId)
        .eq('role', 'assistant')
        .order('created_at', { ascending: false })
        .limit(1);
      if (replies?.[0] && currentChatRef.current === chatId) addMessage(replies[0] as Message);
      loadChats();
    } catch (error) {
      if (!saved) {
        setInput(sent.text);
        setImage(sent.image);
        setDocument(sent.document);
      }
      showError(
        saved ? 'Socrates did not reply' : 'Your message was not sent',
        error instanceof Error ? error.message : 'Check your connection and try again.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (!loading && !user) return <Navigate to="/auth" replace />;
  if (profile?.role === 'teacher') return <Navigate to="/teacher" replace />;

  const isEmpty = !isLoading && messages.length === 0 && (!currentChat || loadedChat === currentChat);
  const lastMessage = messages[messages.length - 1];
  const title = view === 'materials' ? 'Class materials' : chats.find((c) => c.id === currentChat)?.title;
  const starters = [...new Set([...subjects, ...classes.map((c) => c.subject)])].map((s) => STARTERS[s]).filter(Boolean).slice(0, 3);

  const composer = (
    <Composer
      value={input}
      onChange={setInput}
      onSend={() => sendMessage()}
      onAttach={openFilePicker}
      image={image}
      document={document}
      onRemoveImage={() => setImage(null)}
      onRemoveDocument={() => setDocument(null)}
      busy={isLoading}
      placeholder={isEmpty ? 'Type a problem, or attach a photo of it' : 'Answer, or ask something else'}
    />
  );

  return (
    <SidebarProvider>
      <HistorySidebar
        chats={chats}
        currentChat={currentChat}
        view={view}
        onNew={startNew}
        onOpen={openChat}
        onMaterials={() => setView('materials')}
      />

      <main {...getRootProps()} className="relative flex h-svh min-w-0 flex-1 flex-col outline-none">
        <input {...getInputProps()} aria-label="Attach a photo or document" />
        <header className="flex h-14 shrink-0 items-center gap-2 px-3">
          <SidebarTrigger className="h-9 w-9 text-muted-foreground" />
          <p className="truncate text-sm font-semibold">{title && title !== 'New Chat' ? title : 'New question'}</p>
        </header>

        {view === 'materials' ? (
          <Materials resources={resources} classes={classes} onLeave={leaveClass} />
        ) : isEmpty ? (
          <div className="flex flex-1 flex-col justify-center overflow-y-auto px-5 pb-[12vh]">
            <div className="mx-auto w-full max-w-2xl">
              <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
                What are you stuck on{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}?
              </h1>
              <p className="mb-7 mt-3 text-lg text-muted-foreground">
                Socrates won’t hand you the answer. It asks one question at a time until you get there.
              </p>
              {composer}
              {starters.length > 0 && (
                <div className="mt-5 flex flex-col items-start gap-1">
                  {starters.map((s) => (
                    <Button
                      key={s}
                      variant="ghost"
                      onClick={() => sendMessage(s)}
                      className="h-auto max-w-full whitespace-normal rounded-lg px-3 py-2 text-left text-base font-normal text-muted-foreground"
                    >
                      {s}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-5" aria-live="polite">
              <div className="mx-auto flex max-w-2xl flex-col gap-8 pb-10 pt-6">
                {messages.map((msg) =>
                  msg.role === 'assistant' ? (
                    <TutorMessage key={msg.id} content={msg.content} fresh={freshIds.has(msg.id)} />
                  ) : (
                    <StudentMessage key={msg.id} fresh={freshIds.has(msg.id)}>
                      {msg.image_url && <img src={msg.image_url} alt="Your photo" className="max-h-80 rounded-lg" />}
                      {msg.document_url && (
                        <p className="flex items-center gap-2 text-sm font-medium">
                          <FileText className="h-4 w-4 shrink-0" />
                          {msg.document_name}
                        </p>
                      )}
                      {msg.content && <p className="whitespace-pre-wrap">{msg.content}</p>}
                    </StudentMessage>
                  ),
                )}
                {isLoading && <Thinking />}
                <div ref={endRef} />
              </div>
            </div>
            <div className="shrink-0 px-3 pb-4 sm:px-5 sm:pb-6">
              <div className="mx-auto max-w-2xl">
                {lastMessage?.role === 'assistant' && !isLoading && !input && (
                  <div className="mb-2.5 flex flex-wrap gap-2">
                    {QUICK_REPLIES.map((reply) => (
                      <Button key={reply} size="sm" variant="secondary" onClick={() => sendMessage(reply)}>
                        {reply}
                      </Button>
                    ))}
                  </div>
                )}
                {composer}
              </div>
            </div>
          </>
        )}

        {isDragActive && (
          <div className="absolute inset-3 z-10 grid place-items-center rounded-2xl bg-highlight text-2xl font-bold text-highlight-foreground">
            Drop your photo or document
          </div>
        )}
      </main>
    </SidebarProvider>
  );
};

export default StudentChat;
