import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import { toast } from 'sonner';
import { ChevronDown, FileText, LogOut, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { ClassRoom } from '@/lib/classes';
import { timeAgoInline } from '@/lib/time';
import { cn } from '@/lib/utils';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Logo } from '@/components/brand/Logo';
import { CreateClass } from '@/components/classes/CreateClass';
import { Students } from '@/components/classes/Students';
import { Topic, TopicBars } from '@/components/TopicBars';

interface StudentQuery {
  id: string;
  student_name: string;
  topic: string;
  question: string;
  created_at: string;
}

interface Resource {
  id: string;
  title: string;
  description: string | null;
  document_url: string;
  document_name: string;
  created_at: string;
}

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-2xl bg-muted px-6 py-10 text-center text-muted-foreground">{children}</p>
);

const Questions = ({ topics, queries, onInvite }: { topics: Topic[]; queries: StudentQuery[]; onInvite: () => void }) => {
  const [selected, setSelected] = useState<string | null>(null);
  const total = topics.reduce((sum, t) => sum + t.student_count, 0);
  const shown = selected ? queries.filter((q) => q.topic === selected) : queries;

  return (
    <>
      <h1 className="max-w-3xl text-4xl font-bold leading-[1.08] tracking-tight md:text-5xl">
        {topics[0] ? (
          <>Most questions are about <mark className="question-mark">{topics[0].topic}</mark></>
        ) : (
          'No questions yet'
        )}
      </h1>
      <p className="mt-4 text-lg text-muted-foreground">
        {topics[0]
          ? `${topics[0].student_count} of the ${total} your students have asked Socrates. Pick a topic to read them.`
          : 'As your students ask Socrates for help, their questions are sorted by topic here.'}
      </p>
      {topics.length === 0 && <Button onClick={onInvite} className="mt-7 h-12 rounded-xl px-6 text-base">Invite students</Button>}

      {topics.length > 0 && (
        <div className="mt-10 grid items-start gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
          <TopicBars topics={topics} selected={selected} onSelect={(t) => setSelected((s) => (s === t ? null : t))} />
          <section aria-live="polite">
            <div className="flex min-h-9 items-center justify-between gap-4">
              <h2 className="text-xl font-bold">{selected ? `Asked about ${selected}` : 'Latest questions'}</h2>
              {selected && (
                <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>Show all</Button>
              )}
            </div>
            {shown.length === 0 ? (
              <div className="mt-4"><Empty>None of the last {queries.length} questions were about this.</Empty></div>
            ) : (
              <ul className="mt-2 divide-y">
                {shown.map((q) => (
                  <li key={q.id} className="py-4">
                    <p className="text-lg leading-snug">{q.question}</p>
                    <p className="mt-1.5 text-sm text-muted-foreground">
                      <span className="font-semibold text-foreground">{q.student_name}</span>, {q.topic}, {timeAgoInline(q.created_at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
};

const AddMaterial = ({ room, open, onOpenChange, onAdded }: { room: ClassRoom; open: boolean; onOpenChange: (open: boolean) => void; onAdded: () => void }) => {
  const { profile } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<{ url: string; name: string } | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      'application/pdf': ['.pdf'],
      'application/msword': ['.doc'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
    },
    maxFiles: 1,
    onDropAccepted: ([accepted]) => {
      const reader = new FileReader();
      reader.onload = () => setFile({ url: reader.result as string, name: accepted.name });
      reader.readAsDataURL(accepted);
    },
    onDropRejected: () => toast.error('Use one PDF, DOC or DOCX file'),
  });

  const add = async () => {
    if (!title || !file || !profile) {
      toast.error('Add a file and a title first');
      return;
    }
    setIsUploading(true);
    try {
      const { error } = await supabase.from('teacher_resources').insert({
        teacher_id: profile.id,
        class_id: room.id,
        subject: room.subject,
        title,
        description: description || null,
        document_url: file.url,
        document_name: file.name,
      });
      if (error) throw error;
      toast.success('Material added');
      setTitle('');
      setDescription('');
      setFile(null);
      onAdded();
      onOpenChange(false);
    } catch (error) {
      console.error('Error uploading resource:', error);
      toast.error('The material was not added. Try again.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-2xl">Add material</DialogTitle>
          <DialogDescription className="text-base">Students in {room.name} can download it straight away.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 pt-2">
          <div
            {...getRootProps()}
            className={cn(
              'cursor-pointer rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isDragActive ? 'border-primary bg-highlight' : 'border-input hover:bg-muted',
            )}
          >
            <input {...getInputProps()} aria-label="Choose a file" />
            {file ? (
              <p className="flex items-center justify-center gap-2 font-semibold"><FileText className="h-5 w-5" />{file.name}</p>
            ) : (
              <>
                <Upload className="mx-auto h-6 w-6" />
                <p className="mt-2 font-semibold">Drop a file here, or choose one</p>
                <p className="mt-0.5 text-sm text-muted-foreground">PDF, DOC or DOCX</p>
              </>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="material-title">Title</Label>
            <Input id="material-title" value={title} onChange={(e) => setTitle(e.target.value)} className="h-11 rounded-xl bg-card md:text-base" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="material-description">What it covers (optional)</Label>
            <Textarea id="material-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="rounded-xl bg-card text-base" />
          </div>
          <Button onClick={add} disabled={isUploading} className="h-12 w-full rounded-xl text-base font-semibold">
            {isUploading ? 'Adding…' : 'Add material'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const Materials = ({ room, resources, onChange }: { room: ClassRoom; resources: Resource[]; onChange: () => void }) => {
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Resource | null>(null);

  const remove = async (resource: Resource) => {
    try {
      const { error } = await supabase.from('teacher_resources').delete().eq('id', resource.id);
      if (error) throw error;
      toast.success('Material deleted');
      onChange();
    } catch (error) {
      console.error('Error deleting resource:', error);
      toast.error('The material was not deleted. Try again.');
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="text-4xl font-bold tracking-tight md:text-5xl">Materials</h1>
          <p className="mt-3 text-lg text-muted-foreground">For students in {room.name}.</p>
        </div>
        <Button onClick={() => setAdding(true)} className="h-11 rounded-xl px-5 text-base"><Plus />Add material</Button>
      </div>

      <div className="mt-8">
        {resources.length === 0 ? (
          <Empty>No materials yet. Add a worksheet or your lecture notes to get started.</Empty>
        ) : (
          <ul className="divide-y rounded-2xl border bg-card">
            {resources.map((r) => (
              <li key={r.id} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 p-5 md:grid-cols-[1.7fr_1fr_auto]">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold leading-snug">{r.title}</h2>
                  {r.description && <p className="mt-0.5 text-muted-foreground">{r.description}</p>}
                </div>
                <div className="col-start-1 min-w-0 text-sm text-muted-foreground md:col-start-2">
                  <p className="truncate font-medium text-foreground">{r.document_name}</p>
                  <p>Added {timeAgoInline(r.created_at)}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setDeleting(r)}
                  aria-label={`Delete ${r.title}`}
                  className="col-start-2 row-start-1 text-muted-foreground hover:text-destructive md:col-start-3"
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <AddMaterial room={room} open={adding} onOpenChange={setAdding} onAdded={onChange} />
      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.title}”?</AlertDialogTitle>
            <AlertDialogDescription className="text-base">Students won’t be able to download it any more. This can’t be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && remove(deleting)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete material
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

const Classroom = ({ room, tab, onTab, onDeleted }: { room: ClassRoom; tab: string; onTab: (tab: string) => void; onDeleted: () => void }) => {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [queries, setQueries] = useState<StudentQuery[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [ready, setReady] = useState(false);

  const loadResources = useCallback(async () => {
    const { data, error } = await supabase.from('teacher_resources').select('*').eq('class_id', room.id).order('created_at', { ascending: false });
    if (error) throw error;
    setResources(data);
  }, [room.id]);

  useEffect(() => {
    const loadTopics = async () => {
      const { data, error } = await supabase.from('class_topics').select('*').eq('class_id', room.id).order('student_count', { ascending: false }).limit(10);
      if (error) throw error;
      setTopics(data);
    };
    const loadQueries = async () => {
      const { data, error } = await supabase.from('class_questions').select('*').eq('class_id', room.id).order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      setQueries(data);
    };
    Promise.all([loadTopics(), loadQueries(), loadResources()]).then(
      () => setReady(true),
      (error) => toast.error('The class did not load. Reload the page.', { description: error.message }),
    );
  }, [room.id, loadResources]);

  if (!ready) return null;
  return (
    <>
      <TabsContent value="questions" className="mt-0"><Questions topics={topics} queries={queries} onInvite={() => onTab('students')} /></TabsContent>
      <TabsContent value="materials" className="mt-0"><Materials room={room} resources={resources} onChange={loadResources} /></TabsContent>
      <TabsContent value="students" className="mt-0">{tab === 'students' && <Students room={room} onDeleted={onDeleted} />}</TabsContent>
    </>
  );
};

const TABS = [['questions', 'Questions'], ['materials', 'Materials'], ['students', 'Students']];

const TeacherDashboard = () => {
  const { signOut, profile, user, loading } = useAuth();
  const [classes, setClasses] = useState<ClassRoom[] | null>(null);
  const [usualSubject, setUsualSubject] = useState('');
  const [tab, setTab] = useState('questions');
  const [creating, setCreating] = useState(false);
  const [params, setParams] = useSearchParams();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    Promise.all([
      supabase.from('classes').select('*').eq('teacher_id', userId).order('created_at', { ascending: false }),
      supabase.from('subjects').select('name').eq('user_id', userId).limit(1),
    ]).then(([found, subjects]) => {
      if (found.error) {
        toast.error('Your classes did not load. Reload the page.', { description: found.error.message });
        return;
      }
      setUsualSubject(subjects.data?.[0]?.name ?? '');
      setClasses(found.data);
    });
  }, [userId]);

  if (!loading && !user) return <Navigate to="/auth" replace />;
  if (profile?.role === 'student') return <Navigate to="/student" replace />;

  const room = classes?.find((c) => c.id === params.get('class')) ?? classes?.[0];
  const open = (id: string) => setParams({ class: id }, { replace: true });

  const created = (added: ClassRoom) => {
    setClasses((prev) => [added, ...(prev ?? [])]);
    open(added.id);
    setTab('students');
    setCreating(false);
  };

  const deleted = (id: string) => {
    setClasses((prev) => (prev ?? []).filter((c) => c.id !== id));
    setParams({}, { replace: true });
    setTab('questions');
  };

  return (
    <Tabs value={tab} onValueChange={setTab} className="min-h-svh">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-3 px-5 py-3 sm:gap-x-6 md:px-10">
          <Logo />
          {room && (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="min-w-0 max-w-[8.5rem] rounded-xl px-3 text-base font-semibold sm:max-w-[16rem]" aria-label={`Class: ${room.name}. Change class`}>
                    <span className="truncate">{room.name}</span>
                    <ChevronDown className="text-muted-foreground" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-56 max-w-[calc(100vw-2.5rem)] rounded-xl p-1.5">
                  <DropdownMenuRadioGroup value={room.id} onValueChange={open}>
                    {classes?.map((c) => (
                      <DropdownMenuRadioItem key={c.id} value={c.id} className="rounded-lg py-2 text-base">
                        <span className="truncate">{c.name}</span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setCreating(true)} className="rounded-lg py-2 text-base">
                    <Plus className="mr-2 h-4 w-4" />New class
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <TabsList className="order-3 h-11 w-full rounded-xl bg-secondary p-1 md:order-none md:w-auto">
                {TABS.map(([value, label]) => (
                  <TabsTrigger key={value} value={value} className="h-full flex-1 rounded-lg px-4 text-[0.95rem] data-[state=active]:bg-card">{label}</TabsTrigger>
                ))}
              </TabsList>
            </>
          )}
          <div className="ml-auto flex items-center gap-3">
            <p className="hidden text-sm font-semibold lg:block">{profile?.full_name || profile?.email}</p>
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut /></Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-5 py-10 md:px-10 md:py-14">
        {room ? (
          <Classroom key={room.id} room={room} tab={tab} onTab={setTab} onDeleted={() => deleted(room.id)} />
        ) : classes && (
          <div className="grid items-start gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
            <div>
              <h1 className="max-w-xl text-4xl font-bold leading-[1.08] tracking-tight md:text-5xl">Create your first class</h1>
              <p className="mt-4 max-w-lg text-lg text-muted-foreground">
                You get a link to send to your students. Once they join, you see what they ask Socrates and can share materials with them.
              </p>
            </div>
            <div className="rounded-2xl border bg-card p-5 sm:p-7"><CreateClass usualSubject={usualSubject} onCreated={created} /></div>
          </div>
        )}
      </main>
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-2xl">New class</DialogTitle>
            <DialogDescription className="text-base">It gets its own link, students and materials.</DialogDescription>
          </DialogHeader>
          <CreateClass usualSubject={usualSubject} onCreated={created} />
        </DialogContent>
      </Dialog>
    </Tabs>
  );
};

export default TeacherDashboard;
