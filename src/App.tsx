import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, portalName, supabase } from './lib/supabase';
import type { DailyEntry, Feedback, HomeworkAssignment, HomeworkSubmission, Lesson, Profile, RescheduleRequest, Resource, Student, TodoItem } from './types';

type TeacherTab = 'overview' | 'students' | 'daily' | 'homework' | 'schedule' | 'notes' | 'feedback' | 'requests' | 'study' | 'about';
type StudentTab = 'home' | 'daily' | 'homework' | 'schedule' | 'notes' | 'feedback' | 'study' | 'about';
type Tab = TeacherTab | StudentTab;

const emptyStudentForm = {
  id: '',
  display_name: '',
  username: '',
  email: '',
  form_level: '',
  target_grade: '',
  meeting_url: '',
  teacher_notes: '',
  active: true,
};

const emptyLessonForm = {
  id: '',
  student_id: '',
  title: 'DSE English lesson',
  starts_at: '',
  ends_at: '',
  meeting_url: '',
  focus: '',
  status: 'scheduled' as Lesson['status'],
  repeat_weekly: false,
  repeat_until: '',
};

const emptyResourceForm = {
  id: '',
  target: 'shared',
  selectedStudents: [] as string[],
  groupIds: [] as string[],
  title: '',
  paper: '',
  topic: '',
  description: '',
  external_url: '',
  storage_path: '',
  file_name: '',
  published: true,
};

const emptyFeedbackForm = {
  id: '',
  student_id: '',
  title: '',
  score: '',
  strengths: '',
  corrections: '',
  next_targets: '',
  external_url: '',
  storage_path: '',
  file_name: '',
  published: true,
};

function todayHK() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong' }).format(new Date()); }
const emptyHomeworkForm = { id: '', target: 'shared', title: '', instructions: '', due_date: '', published: true };
const emptyDailyForm = { id: '', student_id: '', selectedStudents: [] as string[], groupIds: [] as string[], entry_date: todayHK(), learning_content: '', summary: '', todos: '', published: true };
function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('en-HK', {
    timeZone: 'Asia/Hong_Kong',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-HK', {
    timeZone: 'Asia/Hong_Kong',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function toLocalInput(value: string) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function cleanOptional(value: string) {
  const trimmed = value.trim();
  return trimmed || null;
}

function validateOptionalUrl(value: string, label: string) {
  const trimmed = value.trim();
  if (trimmed && !/^https:\/\//i.test(trimmed)) {
    throw new Error(`${label} must start with https://`);
  }
  return trimmed || null;
}

function daysUntil(dateValue: string | null) {
  if (!dateValue) return null;
  const today = new Date(todayHK() + 'T00:00:00');
  const target = new Date(dateValue + 'T00:00:00');
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}
function CountdownCards({ speakingDate, paper1Date, paper2Date, paper3Date }: { speakingDate: string | null; paper1Date: string | null; paper2Date: string | null; paper3Date: string | null }) {
  const speakingDays = daysUntil(speakingDate);
  const papers = [
    { label: 'Paper 1 英國語文（一）', date: paper1Date, detail: `${paper1Date || ''} · 8:30–10:00` },
    { label: 'Paper 2 英國語文（二）', date: paper2Date, detail: `${paper2Date || ''} · 11:00–13:00` },
    { label: 'Paper 3 聆聽及綜合能力考核', date: paper3Date, detail: `${paper3Date || ''} · 9:15–12:10 · Listening and Integrated Skills` },
  ];
  const renderDays = (days: number | null) => days === null ? '—' : days > 0 ? days : days === 0 ? 'Today!' : 'Done';
  return (
    <section className="panel countdown-panel" style={{ gridColumn: '1 / -1' }}>
      <h2>2027 DSE countdown ★</h2>
      <div className="stat-grid">
        <div className="stat">
          <strong>{renderDays(speakingDays)}</strong>
          <span>DSE English Speaking （英語口試）{speakingDate ? ` · ${speakingDate}` : ''}{speakingDays !== null && speakingDays > 0 ? ` · ${speakingDays} days to go` : ''}</span>
          <span className="muted">Speaking starts from early March 2027</span>
        </div>
      </div>
      <h3 style={{ marginTop: 18 }}>DSE English Written Exams （英語筆試）</h3>
      <div className="stat-grid">
        {papers.map((paper) => {
          const days = daysUntil(paper.date);
          return (
            <div className="stat" key={paper.label}>
              <strong>{renderDays(days)}</strong>
              <span>{paper.label}{days !== null && days > 0 ? ` · ${days} days to go` : ''}</span>
              <span className="muted">{paper.detail}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const DEFAULT_STUDY_SECTIONS: Array<[string, string[]]> = [
    ['每日 30 分鐘 · Daily routine', [
      '10 分鐘詞彙：用 spaced repetition（間隔重溫）學 10 個新詞，寫例句，不要只背中文意思。',
      '10 分鐘聆聽：聽一段英文新聞／podcast，先不看字幕，寫下大意，再對字幕查生詞。',
      '10 分鐘朗讀：大聲讀一篇短文，錄音聽自己的發音和停頓。',
    ]],
    ['Paper 1 Reading 閱讀', [
      '先看題目、圈關鍵詞，再回文章找答案位置，不要逐字讀完整篇才做題。',
      '做完後整理錯題：是詞彙不懂、找不到定位、還是推論出錯？寫進錯題簿。',
      '每週做一篇限時閱讀，練速度；生詞查完要抄進詞彙簿並造句。',
    ]],
    ['Paper 2 Writing 寫作', [
      '動筆前用 10 分鐘列大綱：先用 3 分鐘審題（題型、讀者、立場），再用 7 分鐘列每段主題句、論點和例子，寫的時候就不用邊寫邊想。',
      '每週寫一篇，之後對照老師回饋重寫同一篇——重寫比寫新篇進步更快。',
      '累積好句型和連接詞（however, in contrast, as a result），但每段最多用兩三個，自然最重要。',
    ]],
    ['Paper 3 Listening & Integrated Skills 聆聽及綜合', [
      '聽之前先讀題目和資料，預測要聽的資訊（數字、日期、原因）。',
      '邊聽邊用縮寫記重點，不要試圖寫完整句子。',
      '綜合寫作注意格式和語氣：電郵、報告、文章各有格式，先想讀者是誰。',
    ]],
    ['Speaking 口試', [
      '每週選一個 DSE 常見題目（環保、科技、校園生活），錄 1 分鐘個人短講。',
      '小組討論練「回應＋延伸」：同意／補充同學觀點，再加自己的例子，不要只說 I agree。',
      '準備萬用例子庫：每個主題記 2–3 個真實例子，考試時靈活運用。',
    ]],
    ['每週自學計劃 · Weekly plan', [
      '一至五：每日 30 分鐘（詞彙＋聆聽＋朗讀）。',
      '週末：一次限時練習（閱讀或聆聽）＋ 一篇寫作或口試錄音。',
      '每週日花 15 分鐘重溫錯題簿和詞彙簿，標記仍未掌握的項目，下週再練。',
    ]],
  ];
function parseStudyContent(value: string | null | undefined): Array<[string, string[]]> {
  if (!value) return DEFAULT_STUDY_SECTIONS;
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed) && parsed.length && parsed.every((x) => Array.isArray(x) && typeof x[0] === 'string' && Array.isArray(x[1]))) return parsed;
  } catch { /* fall through */ }
  return DEFAULT_STUDY_SECTIONS;
}
function studySectionsToText(sections: Array<[string, string[]]>) {
  return sections.map(([title, tips]) => `## ${title}\n${tips.map((t) => `- ${t}`).join('\n')}`).join('\n\n');
}
function studyTextToSections(text: string): Array<[string, string[]]> {
  const sections: Array<[string, string[]]> = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('##')) sections.push([trimmed.replace(/^#+\s*/, ''), []]);
    else if (sections.length) sections[sections.length - 1][1].push(trimmed.replace(/^[-•]\s*/, ''));
    else sections.push(['自學方法', [trimmed.replace(/^[-•]\s*/, '')]]);
  }
  return sections.filter(([, tips]) => tips.length);
}
function StudyGuide({ sections }: { sections: Array<[string, string[]]> }) {
  return (
    <main className="content-grid">
      <section className="hero-panel" style={{ gridColumn: '1 / -1' }}>
        <p className="eyebrow">Self-study 自學方法</p>
        <h2>Study smarter, a little every day ★</h2>
        <p className="muted">不用一次溫很久——每日短時間、持續做，配合老師的回饋，進步最穩定。把想做的項目加進你今次的 to-do list 吧。</p>
      </section>
      {sections.map(([title, tips]) => (
        <section className="panel" key={title}>
          <h2>{title}</h2>
          <ul style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 1.7 }}>
            {tips.map((tip) => <li key={tip}>{tip}</li>)}
          </ul>
        </section>
      ))}
    </main>
  );
}

function StudyEditor({ initialText, onSave }: { initialText: string; onSave: (text: string) => Promise<void> }) {
  const [text, setText] = useState(initialText);
  return (
    <main className="single-column">
      <section className="panel form-panel">
        <h2>Edit self-study methods 自學方法</h2>
        <p className="muted small">Students see this in their Study 自學 tab. Start each section with ## and each tip with - on its own line.</p>
        <form className="stack-form" onSubmit={(e) => { e.preventDefault(); void onSave(text); }}>
          <label>Study content<textarea rows={24} value={text} onChange={(e) => setText(e.target.value)} /></label>
          <button className="primary-button" type="submit">Save study content</button>
        </form>
      </section>
    </main>
  );
}

function resourceSiblings(resources: Resource[], resource: Resource) {
  if (!resource.student_id) return [resource];
  return resources.filter((item) => item.student_id && item.title === resource.title && item.paper === resource.paper && item.topic === resource.topic && item.description === resource.description && item.external_url === resource.external_url && item.file_name === resource.file_name && item.published === resource.published && Math.abs(new Date(item.created_at).getTime() - new Date(resource.created_at).getTime()) < 300000);
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [authName, setAuthName] = useState('');
  const [authUsername, setAuthUsername] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [teacherEmail, setTeacherEmail] = useState('');

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [accountLinks, setAccountLinks] = useState<{ student_id: string; profile_id: string }[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [requests, setRequests] = useState<RescheduleRequest[]>([]);
  const [dailyEntries, setDailyEntries] = useState<DailyEntry[]>([]);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [dailyForm, setDailyForm] = useState(emptyDailyForm);
  const [newTodo, setNewTodo] = useState('');
  const [homework, setHomework] = useState<HomeworkAssignment[]>([]);
  const [submissions, setSubmissions] = useState<HomeworkSubmission[]>([]);
  const [homeworkForm, setHomeworkForm] = useState(emptyHomeworkForm);
  const [submissionDrafts, setSubmissionDrafts] = useState<Record<string, { content: string; external_url: string }>>({});
  const [submissionFiles, setSubmissionFiles] = useState<Record<string, File | null>>({});
  const [reviewDrafts, setReviewDrafts] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState<Record<string, string | null>>({});
  const [countdownForm, setCountdownForm] = useState({ speaking_exam_date: '', paper1_date: '', paper2_date: '', paper3_date: '' });

  const [studentForm, setStudentForm] = useState(emptyStudentForm);
  const [lessonForm, setLessonForm] = useState(emptyLessonForm);
  const [resourceForm, setResourceForm] = useState(emptyResourceForm);
  const [resourceFile, setResourceFile] = useState<File | null>(null);
  const [feedbackForm, setFeedbackForm] = useState(emptyFeedbackForm);
  const [feedbackFile, setFeedbackFile] = useState<File | null>(null);
  const [requestReplies, setRequestReplies] = useState<Record<string, string>>({});
  const [studentRequest, setStudentRequest] = useState({ lesson_id: '', proposed_start: '', reason: '' });
  const [noteSearch, setNoteSearch] = useState('');
  const [paperFilter, setPaperFilter] = useState('All');

  const isTeacher = profile?.role === 'teacher';
  const currentStudent = !isTeacher ? students[0] : undefined;
  const studentById = useMemo(
    () => new Map(students.map((student) => [student.id, student])),
    [students],
  );

  const upcomingLessons = useMemo(
    () =>
      lessons
        .filter((lesson) => lesson.status === 'scheduled' && new Date(lesson.ends_at) >= new Date())
        .sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at)),
    [lessons],
  );

  const loadData = useCallback(async () => {
    if (!profile) return;
    setDataLoading(true);
    setError('');
    try {
      const [profileResult, studentResult, lessonResult, resourceResult, feedbackResult, requestResult, linkResult, dailyResult, todoResult, homeworkResult, submissionResult, settingsResult] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('students').select('*').order('display_name'),
        supabase.from('lessons').select('*').order('starts_at', { ascending: true }),
        supabase.from('resources').select('*').order('created_at', { ascending: false }),
        supabase.from('feedback').select('*').order('created_at', { ascending: false }),
        supabase.from('reschedule_requests').select('*').order('created_at', { ascending: false }),
        supabase.from('student_accounts').select('student_id, profile_id'),
        supabase.from('daily_entries').select('*').order('entry_date', { ascending: false }),
        supabase.from('todo_items').select('*').order('created_at', { ascending: true }),
        supabase.from('homework_assignments').select('*').order('created_at', { ascending: false }),
        supabase.from('homework_submissions').select('*').order('updated_at', { ascending: false }),
        supabase.from('portal_settings').select('key, value'),
      ]);

      const firstError = [profileResult, studentResult, lessonResult, resourceResult, feedbackResult, requestResult, linkResult, dailyResult, todoResult, homeworkResult, submissionResult, settingsResult].find(
        (result) => result.error,
      )?.error;
      if (firstError) throw firstError;

      const loadedStudents = (studentResult.data || []) as Student[];
      setProfiles((profileResult.data || []) as Profile[]);
      setStudents(loadedStudents);
      setLessons((lessonResult.data || []) as Lesson[]);
      setResources((resourceResult.data || []) as Resource[]);
      setFeedback((feedbackResult.data || []) as Feedback[]);
      setRequests((requestResult.data || []) as RescheduleRequest[]);
      setAccountLinks((linkResult.data || []) as { student_id: string; profile_id: string }[]);
      setDailyEntries((dailyResult.data || []) as DailyEntry[]);
      setTodos((todoResult.data || []) as TodoItem[]);
      setHomework((homeworkResult.data || []) as HomeworkAssignment[]);
      setSubmissions((submissionResult.data || []) as HomeworkSubmission[]);
      const settingsMap: Record<string, string | null> = {};
      ((settingsResult.data || []) as { key: string; value: string | null }[]).forEach((row) => { settingsMap[row.key] = row.value; });
      setSettings(settingsMap);
      setCountdownForm({ speaking_exam_date: settingsMap.speaking_exam_date || '', paper1_date: settingsMap.paper1_date || settingsMap.exams_date || '', paper2_date: settingsMap.paper2_date || settingsMap.exams_date || '', paper3_date: settingsMap.paper3_date || '' });

      if (profile.role === 'teacher' && loadedStudents.length > 0) {
        setLessonForm((current) => current.student_id ? current : { ...current, student_id: loadedStudents[0].id });
        setFeedbackForm((current) => current.student_id ? current : { ...current, student_id: loadedStudents[0].id });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load portal data.');
    } finally {
      setDataLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthLoading(false);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) {
      setProfile(null);
      return;
    }

    let cancelled = false;
    supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .single()
      .then(({ data, error: profileError }) => {
        if (cancelled) return;
        if (profileError) {
          setError('Your access request was created, but your portal profile is not ready yet. Refresh in a moment.');
          setProfile(null);
          return;
        }
        const loadedProfile = data as Profile;
        setProfile(loadedProfile);
        setTab(loadedProfile.role === 'teacher' ? 'overview' : 'home');
      });

    return () => {
      cancelled = true;
    };
  }, [session]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    const displayName = authName.trim();
    const username = authUsername.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(username)) {
      setError('Choose a username with 3-24 lowercase letters, numbers, dots, underscores or hyphens.');
      return;
    }
    setAuthBusy(true);
    const { error: loginError } = await supabase.auth.signInAnonymously({
      options: { data: { display_name: displayName, username } },
    });
    if (loginError) {
      setAuthBusy(false);
      setError(loginError.message);
      return;
    }
    const { data: claimed, error: claimError } = await supabase.rpc('claim_preregistered_username', {
      p_username: username,
    });
    setAuthBusy(false);
    if (claimError) {
      setError('Your account is open, but your records could not be linked. Please tell your teacher.');
      return;
    }
    setMessage(
      claimed
        ? 'Welcome! Your account is open and your records are linked.'
        : 'Your account is open, but that username was not recognised. Please check the exact username your teacher gave you.',
    );
  }

  async function handleTeacherLogin(event: FormEvent) {
    event.preventDefault();
    setError(''); setMessage(''); setAuthBusy(true);
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: teacherEmail.trim().toLowerCase(),
      options: { emailRedirectTo: window.location.origin },
    });
    setAuthBusy(false);
    if (otpError) { setError(otpError.message); return; }
    setMessage('Teacher sign-in link sent. Open your email and click the link — it will bring you back here as teacher.');
  }

  async function resetStudentClaim(student: Student) {
    if (!window.confirm(`Reset access for ${student.display_name}? All devices using their username will lose access until they log in again with the username.`)) return;
    await supabase.from('student_accounts').delete().eq('student_id', student.id);
    const { error: resetError } = await supabase.from('students').update({ profile_id: null }).eq('id', student.id);
    if (resetError) { setError(resetError.message); return; }
    setMessage(`Access reset for ${student.display_name}. They can log in again with their username on any device.`);
    await loadData();
  }

  async function approveProfile(pendingProfile: Profile, studentId: string) {
    setError('');
    setMessage('');
    try {
      if (studentId) {
        const { error: linkError } = await supabase
          .from('students')
          .update({ profile_id: pendingProfile.id, active: true })
          .eq('id', studentId);
        if (linkError) throw linkError;
        await supabase.from('student_accounts').insert({ student_id: studentId, profile_id: pendingProfile.id });
      } else {
        const { error: createError } = await supabase.from('students').insert({
          profile_id: pendingProfile.id,
          display_name: pendingProfile.display_name || pendingProfile.username || 'Student',
          username: pendingProfile.username,
          email: null,
          active: true,
        });
        if (createError) throw createError;
      }
      setMessage(`Linked ${pendingProfile.display_name || pendingProfile.username || 'student'}'s records. They can refresh their portal now.`);
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not approve that account.');
    }
  }

  async function deletePendingProfile(pendingProfile: Profile) {
    const label = pendingProfile.display_name || pendingProfile.username || 'this account';
    if (!window.confirm(`Delete unmatched account ${label} (${pendingProfile.username || 'no username'})? This removes the account from the unmatched list. It does not delete any student record.`)) return;
    setError('');
    setMessage('');
    const { error: deleteError } = await supabase.from('profiles').delete().eq('id', pendingProfile.id).eq('role', 'student');
    if (deleteError) { setError(deleteError.message); return; }
    setMessage(`Deleted unmatched account ${label}.`);
    await loadData();
  }

  async function signOut() {
    await supabase.auth.signOut();
    setProfile(null);
    setProfiles([]);
    setStudents([]);
    setLessons([]);
    setResources([]);
    setFeedback([]);
    setRequests([]);
  }

  async function uploadFile(file: File, folder: string) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '-');
    const path = `${folder}/${Date.now()}-${safeName}`;
    const { error: uploadError } = await supabase.storage
      .from('student-files')
      .upload(path, file, { cacheControl: '3600', upsert: false });
    if (uploadError) throw uploadError;
    return { storage_path: path, file_name: file.name };
  }

  async function openFile(path: string) {
    setError('');
    const { data, error: signedError } = await supabase.storage
      .from('student-files')
      .createSignedUrl(path, 3600);
    if (signedError || !data?.signedUrl) {
      setError(signedError?.message || 'Could not open that file.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  async function saveDaily(event: FormEvent) {
    event.preventDefault(); setError(''); setMessage('');
    try {
      const selected = dailyForm.selectedStudents.length ? dailyForm.selectedStudents : (dailyForm.student_id ? [dailyForm.student_id] : []);
      if (!selected.length) throw new Error('Select at least one student.');
      const existing = dailyEntries.filter((item) => dailyForm.groupIds.includes(item.id));
      const byStudent = new Map(existing.map((item) => [item.student_id, item]));
      const removed = existing.filter((item) => !selected.includes(item.student_id));
      if (removed.length) {
        const { error } = await supabase.from('daily_entries').delete().in('id', removed.map((item) => item.id));
        if (error) throw error;
      }
      for (const studentId of selected) {
        const payload = { student_id: studentId, entry_date: dailyForm.entry_date, learning_content: cleanOptional(dailyForm.learning_content), summary: cleanOptional(dailyForm.summary), published: dailyForm.published, updated_at: new Date().toISOString() };
        const row = byStudent.get(studentId);
        const result = row
          ? await supabase.from('daily_entries').update(payload).eq('id', row.id)
          : await supabase.from('daily_entries').upsert(payload, { onConflict: 'student_id,entry_date' });
        if (result.error) throw result.error;
      }
      const lines = dailyForm.todos.split('\n').map((line) => line.trim()).filter(Boolean);
      if (lines.length) {
        const { error: todoError } = await supabase.from('todo_items').insert(selected.flatMap((studentId) => lines.map((title) => ({ student_id: studentId, entry_date: dailyForm.entry_date, title }))));
        if (todoError) throw todoError;
      }
      setDailyForm({ ...emptyDailyForm, entry_date: dailyForm.entry_date });
      setMessage(`Daily page saved for ${selected.length} selected student${selected.length === 1 ? '' : 's'}. They can see it in 今次.`);
      await loadData();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save the daily page.'); }
  }

  async function deleteDailyGroup(entry: DailyEntry) {
    const siblings = dailyEntries.filter((item) => item.entry_date === entry.entry_date && item.learning_content === entry.learning_content && item.summary === entry.summary && item.published === entry.published && Math.abs(new Date(item.created_at).getTime() - new Date(entry.created_at).getTime()) < 300000);
    if (!window.confirm(`Delete this daily page for ${siblings.length} selected student${siblings.length === 1 ? '' : 's'}? This cannot be undone.`)) return;
    const { error } = await supabase.from('daily_entries').delete().in('id', siblings.map((item) => item.id));
    if (error) { setError(error.message); return; }
    setMessage('Daily page deleted.');
    await loadData();
  }

  async function toggleTodo(todo: TodoItem) {
    const { error: toggleError } = await supabase.from('todo_items').update({ done: !todo.done }).eq('id', todo.id);
    if (toggleError) { setError(toggleError.message); return; }
    setTodos((items) => items.map((item) => item.id === todo.id ? { ...item, done: !item.done } : item));
  }

  async function addOwnTodo(event: FormEvent) {
    event.preventDefault();
    if (!currentStudent || !newTodo.trim()) return;
    const { error: addError } = await supabase.from('todo_items').insert({ student_id: currentStudent.id, entry_date: todayHK(), title: newTodo.trim() });
    if (addError) { setError(addError.message); return; }
    setNewTodo(''); await loadData();
  }

  async function saveHomework(event: FormEvent) {
    event.preventDefault(); setError(''); setMessage('');
    try {
      const payload = { student_id: homeworkForm.target === 'shared' ? null : homeworkForm.target, title: homeworkForm.title.trim(), instructions: cleanOptional(homeworkForm.instructions), due_date: homeworkForm.due_date || null, published: homeworkForm.published };
      const result = homeworkForm.id ? await supabase.from('homework_assignments').update(payload).eq('id', homeworkForm.id) : await supabase.from('homework_assignments').insert(payload);
      if (result.error) throw result.error;
      setHomeworkForm(emptyHomeworkForm); setMessage('Homework assigned. Students can submit in their Homework tab.'); await loadData();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save homework.'); }
  }

  async function submitHomework(assignment: HomeworkAssignment) {
    if (!currentStudent) return;
    setError(''); setMessage('');
    try {
      const draft = submissionDrafts[assignment.id] || { content: '', external_url: '' };
      const file = submissionFiles[assignment.id];
      if (!draft.content.trim() && !draft.external_url.trim() && !file) throw new Error('Write something, add a link, or attach a file before submitting.');
      let fileFields: { storage_path?: string; file_name?: string } = {};
      if (file) fileFields = await uploadFile(file, `students/${currentStudent.id}/homework`);
      const { error: submitError } = await supabase.from('homework_submissions').upsert({
        assignment_id: assignment.id, student_id: currentStudent.id,
        content: cleanOptional(draft.content), external_url: validateOptionalUrl(draft.external_url, 'Submission link'),
        ...fileFields, status: 'submitted', updated_at: new Date().toISOString(),
      }, { onConflict: 'assignment_id,student_id' });
      if (submitError) throw submitError;
      setMessage('Homework submitted. Well done!'); await loadData();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not submit homework.'); }
  }

  async function reviewSubmission(submission: HomeworkSubmission) {
    const { error: reviewError } = await supabase.from('homework_submissions').update({ status: 'reviewed', teacher_comment: cleanOptional(reviewDrafts[submission.id] ?? submission.teacher_comment ?? ''), updated_at: new Date().toISOString() }).eq('id', submission.id);
    if (reviewError) { setError(reviewError.message); return; }
    setMessage('Submission marked reviewed.'); await loadData();
  }

  async function saveCountdown(event: FormEvent) {
    event.preventDefault(); setError(''); setMessage('');
    const rows = [
      { key: 'speaking_exam_date', value: countdownForm.speaking_exam_date || null, updated_at: new Date().toISOString() },
      { key: 'paper1_date', value: countdownForm.paper1_date || null, updated_at: new Date().toISOString() },
      { key: 'paper2_date', value: countdownForm.paper2_date || null, updated_at: new Date().toISOString() },
      { key: 'paper3_date', value: countdownForm.paper3_date || null, updated_at: new Date().toISOString() },
    ];
    const { error: saveError } = await supabase.from('portal_settings').upsert(rows, { onConflict: 'key' });
    if (saveError) { setError(saveError.message); return; }
    setMessage('Countdown dates saved. Students see them on their home page.'); await loadData();
  }

  async function saveStudyContent(text: string) {
    setError(''); setMessage('');
    const sections = studyTextToSections(text);
    if (!sections.length) { setError('Add at least one ## section with a tip.'); return; }
    const { error: saveError } = await supabase.from('portal_settings').upsert({ key: 'study_content', value: JSON.stringify(sections), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (saveError) { setError(saveError.message); return; }
    setMessage('Study content saved. Students see it in their Study 自學 tab.'); await loadData();
  }

  async function saveStudent(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      const username = studentForm.username.trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(username)) {
        throw new Error('Pre-register a username with 3-24 lowercase letters, numbers, dots, underscores or hyphens.');
      }
      const payload = {
        display_name: studentForm.display_name.trim(),
        username,
        email: cleanOptional(studentForm.email)?.toLowerCase() || null,
        form_level: cleanOptional(studentForm.form_level),
        target_grade: cleanOptional(studentForm.target_grade),
        meeting_url: validateOptionalUrl(studentForm.meeting_url, 'Meeting link'),
        teacher_notes: cleanOptional(studentForm.teacher_notes),
        active: studentForm.active,
      };
      const result = studentForm.id
        ? await supabase.from('students').update(payload).eq('id', studentForm.id)
        : await supabase.from('students').insert(payload);
      if (result.error) throw result.error;
      setStudentForm(emptyStudentForm);
      setMessage(studentForm.id ? 'Student updated.' : `Student pre-registered. Give them the username “${username}” privately.`);
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save the student.');
    }
  }

  async function saveLesson(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      if (!lessonForm.student_id || !lessonForm.starts_at || !lessonForm.ends_at) {
        throw new Error('Choose a student and both lesson times.');
      }
      const startsAt = new Date(lessonForm.starts_at);
      const endsAt = new Date(lessonForm.ends_at);
      if (endsAt <= startsAt) throw new Error('The lesson end time must be after the start time.');

      const payload = {
        student_id: lessonForm.student_id,
        title: lessonForm.title.trim() || 'DSE English lesson',
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        meeting_url: validateOptionalUrl(lessonForm.meeting_url, 'Lesson meeting link'),
        focus: cleanOptional(lessonForm.focus),
        status: lessonForm.status,
      };
      let createdCount = 1;
      if (lessonForm.id) {
        const result = await supabase.from('lessons').update(payload).eq('id', lessonForm.id);
        if (result.error) throw result.error;
      } else if (lessonForm.repeat_weekly) {
        if (!lessonForm.repeat_until) throw new Error('Choose a repeat-until date, or turn off weekly repeat.');
        const until = new Date(lessonForm.repeat_until + 'T23:59:59');
        if (until < startsAt) throw new Error('The repeat-until date must be after the first lesson.');
        const rows = [];
        const duration = endsAt.getTime() - startsAt.getTime();
        for (let start = new Date(startsAt); start <= until && rows.length < 52; start = new Date(start.getTime() + 7 * 86400000)) {
          rows.push({ ...payload, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + duration).toISOString() });
        }
        createdCount = rows.length;
        const result = await supabase.from('lessons').insert(rows);
        if (result.error) throw result.error;
      } else {
        const result = await supabase.from('lessons').insert(payload);
        if (result.error) throw result.error;
      }
      setLessonForm({ ...emptyLessonForm, student_id: lessonForm.student_id });
      setMessage(lessonForm.id ? 'Lesson updated.' : createdCount > 1 ? `${createdCount} weekly lessons added to the schedule.` : 'Lesson added to the schedule.');
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save the lesson.');
    }
  }

  async function deleteResource(resource: Resource) {
    const siblings = resourceSiblings(resources, resource);
    const audienceNote = siblings.length > 1 ? ` for all ${siblings.length} selected students` : '';
    if (!window.confirm(`Delete ${resource.title}${audienceNote}? This cannot be undone.`)) return;
    const { error: deleteError } = await supabase.from('resources').delete().in('id', siblings.map((item) => item.id));
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    setMessage(`${resource.title} deleted.`);
    await loadData();
  }

  async function saveResource(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      const base = {
        title: resourceForm.title.trim(),
        paper: cleanOptional(resourceForm.paper),
        topic: cleanOptional(resourceForm.topic),
        description: cleanOptional(resourceForm.description),
        external_url: validateOptionalUrl(resourceForm.external_url, 'Resource link'),
        published: resourceForm.published,
        created_by: profile?.id,
      };
      if (resourceForm.target === 'selected') {
        if (resourceForm.selectedStudents.length === 0) throw new Error('Select at least one student.');
        const existing = resources.filter((item) => resourceForm.groupIds.includes(item.id));
        const byStudent = new Map(existing.map((item) => [item.student_id as string, item]));
        const removed = existing.filter((item) => !resourceForm.selectedStudents.includes(item.student_id as string));
        if (removed.length) {
          const { error } = await supabase.from('resources').delete().in('id', removed.map((item) => item.id));
          if (error) throw error;
        }
        for (const studentId of resourceForm.selectedStudents) {
          const row = byStudent.get(studentId);
          let fileFields = row
            ? { storage_path: row.storage_path, file_name: row.file_name }
            : { storage_path: cleanOptional(resourceForm.storage_path), file_name: cleanOptional(resourceForm.file_name) };
          if (resourceFile) {
            fileFields = await uploadFile(resourceFile, `students/${studentId}/resources`);
          } else if (!row && fileFields.storage_path && !fileFields.storage_path.startsWith(`students/${studentId}/`)) {
            const newPath = `students/${studentId}/resources/${Date.now()}-${fileFields.file_name || 'file'}`;
            const { error: copyError } = await supabase.storage.from('student-files').copy(fileFields.storage_path, newPath);
            if (!copyError) fileFields = { ...fileFields, storage_path: newPath };
          }
          const payload = { ...base, ...fileFields, student_id: studentId, audience: 'individual' };
          const result = row
            ? await supabase.from('resources').update(payload).eq('id', row.id)
            : await supabase.from('resources').insert(payload);
          if (result.error) throw result.error;
        }
        if (resourceForm.id && !resourceForm.groupIds.includes(resourceForm.id)) {
          const { error } = await supabase.from('resources').delete().eq('id', resourceForm.id);
          if (error) throw error;
        }
        setMessage(resourceForm.id ? `Note updated for ${resourceForm.selectedStudents.length} selected student${resourceForm.selectedStudents.length === 1 ? '' : 's'}.` : `Note published to ${resourceForm.selectedStudents.length} student${resourceForm.selectedStudents.length === 1 ? '' : 's'}.`);
      } else {
        let fileFields = { storage_path: cleanOptional(resourceForm.storage_path), file_name: cleanOptional(resourceForm.file_name) };
        const folder = resourceForm.target === 'shared' ? 'shared/resources' : resourceForm.target === 'S4' ? 'shared-s4/resources' : resourceForm.target === 'S5' ? 'shared-s5/resources' : resourceForm.target === 'S6' ? 'shared-s6/resources' : `students/${resourceForm.selectedStudents[0]}/resources`;
        if (resourceFile) {
          fileFields = await uploadFile(resourceFile, folder);
        } else if (resourceForm.id && fileFields.storage_path && !fileFields.storage_path.startsWith(`${folder}/`)) {
          const newPath = `${folder}/${Date.now()}-${fileFields.file_name || 'file'}`;
          const { error: copyError } = await supabase.storage.from('student-files').copy(fileFields.storage_path, newPath);
          if (!copyError) fileFields = { ...fileFields, storage_path: newPath };
        }
        const payload = {
          ...base, ...fileFields,
          student_id: resourceForm.target === 'selected' ? resourceForm.selectedStudents[0] || null : null,
          audience: resourceForm.target === 'shared' ? 'all' : ['S4','S5','S6'].includes(resourceForm.target) ? resourceForm.target : 'individual',
        };
        const result = resourceForm.id
          ? await supabase.from('resources').update(payload).eq('id', resourceForm.id)
          : await supabase.from('resources').insert(payload);
        if (result.error) throw result.error;
        const otherGroupIds = resourceForm.groupIds.filter((id) => id !== resourceForm.id);
        if (otherGroupIds.length) {
          const { error } = await supabase.from('resources').delete().in('id', otherGroupIds);
          if (error) throw error;
        }
        setMessage(resourceForm.id ? 'Note/resource updated.' : 'Note/resource published.');
      }
      setResourceForm(emptyResourceForm);
      setResourceFile(null);
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save the note/resource.');
    }
  }

  async function saveFeedback(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      if (!feedbackForm.student_id) throw new Error('Choose a student first.');
      let fileFields = {
        storage_path: cleanOptional(feedbackForm.storage_path),
        file_name: cleanOptional(feedbackForm.file_name),
      };
      if (feedbackFile) {
        fileFields = await uploadFile(feedbackFile, `students/${feedbackForm.student_id}/feedback`);
      }
      const payload = {
        student_id: feedbackForm.student_id,
        title: feedbackForm.title.trim(),
        score: cleanOptional(feedbackForm.score),
        strengths: cleanOptional(feedbackForm.strengths),
        corrections: cleanOptional(feedbackForm.corrections),
        next_targets: cleanOptional(feedbackForm.next_targets),
        external_url: validateOptionalUrl(feedbackForm.external_url, 'Feedback link'),
        ...fileFields,
        published: feedbackForm.published,
        created_by: profile?.id,
      };
      const result = feedbackForm.id
        ? await supabase.from('feedback').update(payload).eq('id', feedbackForm.id)
        : await supabase.from('feedback').insert(payload);
      if (result.error) throw result.error;
      setFeedbackForm({ ...emptyFeedbackForm, student_id: feedbackForm.student_id });
      setFeedbackFile(null);
      setMessage(feedbackForm.id ? 'Feedback updated.' : 'Feedback published for the student.');
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save feedback.');
    }
  }

  async function deleteRecord(table: 'students' | 'lessons' | 'resources' | 'feedback' | 'daily_entries' | 'todo_items' | 'homework_assignments' | 'homework_submissions', id: string, label: string) {
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
    const { error: deleteError } = await supabase.from(table).delete().eq('id', id);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    setMessage(`${label} deleted.`);
    await loadData();
  }

  async function decideRequest(request: RescheduleRequest, decision: 'approved' | 'declined') {
    setError('');
    setMessage('');
    try {
      const lesson = lessons.find((item) => item.id === request.lesson_id);

      if (decision === 'approved' && lesson) {
        const duration = +new Date(lesson.ends_at) - +new Date(lesson.starts_at);
        const newStart = new Date(request.proposed_start);
        const { error: lessonError } = await supabase
          .from('lessons')
          .update({
            starts_at: newStart.toISOString(),
            ends_at: new Date(+newStart + duration).toISOString(),
            status: 'scheduled',
          })
          .eq('id', lesson.id);
        if (lessonError) throw lessonError;
      }

      const { error: requestError } = await supabase
        .from('reschedule_requests')
        .update({ status: decision, teacher_reply: cleanOptional(requestReplies[request.id] || '') })
        .eq('id', request.id);
      if (requestError) throw requestError;

      setMessage(decision === 'approved' ? 'Reschedule request approved.' : 'Reschedule request declined.');
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update the request.');
    }
  }

  async function submitReschedule(event: FormEvent) {
    event.preventDefault();
    if (!currentStudent) return;
    setError('');
    setMessage('');
    if (!studentRequest.proposed_start) {
      setError('Choose a proposed new time.');
      return;
    }
    const { error: requestError } = await supabase.from('reschedule_requests').insert({
      student_id: currentStudent.id,
      lesson_id: null,
      proposed_start: new Date(studentRequest.proposed_start).toISOString(),
      reason: cleanOptional(studentRequest.reason),
      status: 'pending',
    });
    if (requestError) {
      setError(requestError.message);
      return;
    }
    setStudentRequest({ lesson_id: '', proposed_start: '', reason: '' });
    setMessage('Reschedule request sent to your teacher.');
    await loadData();
  }

  if (!isSupabaseConfigured) return <SetupScreen />;
  if (authLoading) return <CenteredCard title="Opening your portal…" text="Checking your secure sign-in." />;

  if (!session) {
    return (
      <main className="login-page">
        <section className="login-card">
          <div className="brand-mark" aria-hidden="true">⭐</div>
          <p className="eyebrow">Private student portal</p>
          <h1>{portalName}</h1>
          <p className="muted">
            Type your name and the username your teacher gave you.<br />No password, no email, no Google login.
          </p>
          <form onSubmit={handleLogin} className="stack-form">
            <label>
              Your name
              <input
                required
                autoComplete="name"
                placeholder="e.g. Amy Chan"
                value={authName}
                onChange={(event) => setAuthName(event.target.value)}
              />
            </label>
            <label>
              Username
              <input
                required
                autoComplete="username"
                placeholder="Exact username from teacher"
                value={authUsername}
                onChange={(event) => setAuthUsername(event.target.value)}
              />
            </label>
            <button className="primary-button" type="submit" disabled={authBusy}>
              {authBusy ? 'Opening account…' : 'Open my account'}
            </button>
          </form>
          {message && <div className="notice success">{message}</div>}
          {error && <div className="notice error">{error}</div>}
          <p className="small muted">Your username opens only your own records.<br />Keep it private — it works on any device,<br />and this device stays signed in.</p>
          <hr />
          <form onSubmit={handleTeacherLogin} className="stack-form">
            <label>Teacher sign-in (email link)
              <input type="email" placeholder="Teacher email" value={teacherEmail} onChange={(event) => setTeacherEmail(event.target.value)} />
            </label>
            <button className="secondary-button" type="submit" disabled={authBusy || !teacherEmail.trim()}>Email me a teacher sign-in link</button>
          </form>
        </section>
      </main>
    );
  }

  if (!profile) {
    return (
      <CenteredCard
        title="Almost there"
        text={error || 'Your access request is being prepared. Refresh in a moment.'}
        actionLabel="Sign out"
        onAction={signOut}
      />
    );
  }

  if (!isTeacher && !dataLoading && !currentStudent) {
    return (
      <main className="login-page">
        <section className="login-card">
          <div className="brand-mark" aria-hidden="true">⭐</div>
          <p className="eyebrow">Account open</p>
          <h1>Welcome, {profile.display_name || profile.username || 'student'}</h1>
          <p className="muted">
            Your username is <strong>{profile.username || '—'}</strong>. It was not recognised. Please check the exact username your teacher gave you, then use a different username below.
          </p>
          <div className="button-row">
            <button className="primary-button" type="button" onClick={() => window.location.reload()}>Refresh</button>
            <button className="ghost-button" type="button" onClick={signOut}>Use a different username</button>
          </div>
        </section>
      </main>
    );
  }

  const teacherTabs: Array<[TeacherTab, string]> = [
    ['overview', 'Overview'],
    ['students', 'Students'],
    ['daily', '今次 Daily'],
    ['homework', 'Homework'],
    ['notes', 'Notes'],
    ['feedback', 'Feedback'],
    ['about', 'About'],
  ];
  const studentTabs: Array<[StudentTab, string]> = [
    ['home', 'Home'],
    ['daily', '今次'],
    ['homework', 'Homework'],
    ['notes', 'My notes'],
    ['feedback', 'My feedback'],
    ['about', 'About'],
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">{isTeacher ? 'Teacher dashboard' : 'Student portal'}</p>
          <h1>{portalName}</h1>
        </div>
        <div className="account-box">
          <span>{profile.display_name || profile.username || profile.email || 'Portal user'}</span>
          <button className="ghost-button" type="button" onClick={signOut}>Sign out</button>
        </div>
      </header>

      <nav className="tabs" aria-label="Portal sections">
        {(isTeacher ? teacherTabs : studentTabs).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={tab === value ? 'tab active' : 'tab'}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </nav>

      {message && <div className="notice success">{message}</div>}
      {error && <div className="notice error">{error}</div>}
      {dataLoading && <div className="notice">Loading the latest portal data…</div>}

      {tab === 'about' ? (
        <AboutView />
      ) : isTeacher ? (
        <TeacherView
          tab={tab as TeacherTab}
          setTab={setTab}
          profiles={profiles}
          accountLinks={accountLinks}
          students={students}
          lessons={lessons}
          upcomingLessons={upcomingLessons}
          resources={resources}
          feedback={feedback}
          requests={requests}
          dailyEntries={dailyEntries}
          todos={todos}
          dailyForm={dailyForm}
          setDailyForm={setDailyForm}
          saveDaily={saveDaily}
          deleteDailyGroup={deleteDailyGroup}
          toggleTodo={toggleTodo}
          homework={homework}
          submissions={submissions}
          homeworkForm={homeworkForm}
          setHomeworkForm={setHomeworkForm}
          saveHomework={saveHomework}
          reviewDrafts={reviewDrafts}
          setReviewDrafts={setReviewDrafts}
          reviewSubmission={reviewSubmission}
          settings={settings}
          countdownForm={countdownForm}
          setCountdownForm={setCountdownForm}
          saveCountdown={saveCountdown}
          saveStudyContent={saveStudyContent}
          studentById={studentById}
          studentForm={studentForm}
          setStudentForm={setStudentForm}
          lessonForm={lessonForm}
          setLessonForm={setLessonForm}
          resourceForm={resourceForm}
          setResourceForm={setResourceForm}
          resourceFile={resourceFile}
          setResourceFile={setResourceFile}
          feedbackForm={feedbackForm}
          setFeedbackForm={setFeedbackForm}
          feedbackFile={feedbackFile}
          setFeedbackFile={setFeedbackFile}
          requestReplies={requestReplies}
          setRequestReplies={setRequestReplies}
          approveProfile={approveProfile}
          deletePendingProfile={deletePendingProfile}
          resetStudentClaim={resetStudentClaim}
          saveStudent={saveStudent}
          saveLesson={saveLesson}
          saveResource={saveResource}
          deleteResource={deleteResource}
          saveFeedback={saveFeedback}
          deleteRecord={deleteRecord}
          decideRequest={decideRequest}
          openFile={openFile}
        />
      ) : currentStudent ? (
        <StudentView
          tab={tab as StudentTab}
          setTab={setTab}
          student={currentStudent}
          lessons={lessons}
          upcomingLessons={upcomingLessons}
          resources={resources}
          feedback={feedback}
          requests={requests}
          noteSearch={noteSearch}
          setNoteSearch={setNoteSearch}
          paperFilter={paperFilter}
          setPaperFilter={setPaperFilter}
          studentRequest={studentRequest}
          setStudentRequest={setStudentRequest}
          submitReschedule={submitReschedule}
          dailyEntries={dailyEntries}
          todos={todos}
          toggleTodo={toggleTodo}
          newTodo={newTodo}
          setNewTodo={setNewTodo}
          addOwnTodo={addOwnTodo}
          homework={homework}
          submissions={submissions}
          submissionDrafts={submissionDrafts}
          setSubmissionDrafts={setSubmissionDrafts}
          submissionFiles={submissionFiles}
          setSubmissionFiles={setSubmissionFiles}
          submitHomework={submitHomework}
          settings={settings}
          openFile={openFile}
        />
      ) : null}
    </div>
  );
}

function SetupScreen() {
  return (
    <main className="login-page">
      <section className="login-card wide">
        <div className="brand-mark" aria-hidden="true">⭐</div>
        <p className="eyebrow">Setup needed</p>
        <h1>{portalName}</h1>
        <p className="muted">
          The portal code is ready, but it is not connected to Supabase yet. Add
          <code> VITE_SUPABASE_URL </code> and <code> VITE_SUPABASE_ANON_KEY </code>
          to the hosting environment, run <code>supabase/schema.sql</code>, then redeploy.
        </p>
        <ol className="setup-list">
          <li>Create a Supabase project.</li>
          <li>Run the included SQL schema.</li>
          <li>Create the teacher username account and promote it to teacher.</li>
          <li>Copy the project URL and publishable/anon key into Vercel.</li>
          <li>Sign in as the teacher before sharing the link with students.</li>
        </ol>
      </section>
    </main>
  );
}

function CenteredCard({
  title,
  text,
  actionLabel,
  onAction,
}: {
  title: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <main className="login-page">
      <section className="login-card">
        <div className="brand-mark" aria-hidden="true">⭐</div>
        <h1>{title}</h1>
        <p className="muted">{text}</p>
        {actionLabel && onAction && (
          <button className="primary-button" type="button" onClick={onAction}>{actionLabel}</button>
        )}
      </section>
    </main>
  );
}

function meetingUrlFor(lesson: Lesson, student?: Student) {
  return lesson.meeting_url || student?.meeting_url || '';
}

function LessonCard({
  lesson,
  student,
  showStudent = false,
  actions,
}: {
  lesson: Lesson;
  student?: Student;
  showStudent?: boolean;
  actions?: React.ReactNode;
}) {
  const meetingUrl = meetingUrlFor(lesson, student);
  return (
    <article className="card lesson-card">
      <div>
        <div className="card-topline">
          <span className={`pill status-${lesson.status}`}>{lesson.status}</span>
          {showStudent && student && <span className="pill soft">{student.display_name}</span>}
        </div>
        <h3>{lesson.title}</h3>
        <p className="strong">{formatDateTime(lesson.starts_at)}</p>
        <p className="muted small">Until {formatDateTime(lesson.ends_at)} · Hong Kong time</p>
        {lesson.focus && <p>{lesson.focus}</p>}
      </div>
      <div className="card-actions">
        {meetingUrl && lesson.status === 'scheduled' && (
          <a className="primary-button link-button" href={meetingUrl} target="_blank" rel="noreferrer">
            Join lesson
          </a>
        )}
        {actions}
      </div>
    </article>
  );
}

function ResourceCard({
  resource,
  targetLabel,
  openFile,
  actions,
}: {
  resource: Resource;
  targetLabel?: string;
  openFile: (path: string) => Promise<void>;
  actions?: React.ReactNode;
}) {
  return (
    <article className="card">
      <div className="card-topline">
        {resource.paper && <span className="pill">{resource.paper}</span>}
        {resource.topic && <span className="pill soft">{resource.topic}</span>}
        {targetLabel && <span className="pill soft">{targetLabel}</span>}
        {!resource.published && <span className="pill status-cancelled">draft</span>}
      </div>
      <h3>{resource.title}</h3>
      {resource.description && <p>{resource.description}</p>}
      <p className="muted small">Added {formatDate(resource.created_at)}</p>
      <div className="card-actions inline">
        {resource.external_url && (
          <a className="secondary-button link-button" href={resource.external_url} target="_blank" rel="noreferrer">
            Open link
          </a>
        )}
        {resource.storage_path && (
          <button className="secondary-button" type="button" onClick={() => void openFile(resource.storage_path!)}>
            Open {resource.file_name || 'file'}
          </button>
        )}
        {actions}
      </div>
    </article>
  );
}

function FeedbackCard({
  item,
  studentName,
  openFile,
  actions,
}: {
  item: Feedback;
  studentName?: string;
  openFile: (path: string) => Promise<void>;
  actions?: React.ReactNode;
}) {
  return (
    <article className="card feedback-card">
      <div className="card-topline">
        {studentName && <span className="pill soft">{studentName}</span>}
        {item.score && <span className="pill">{item.score}</span>}
        {!item.published && <span className="pill status-cancelled">draft</span>}
      </div>
      <h3>{item.title}</h3>
      <p className="muted small">{formatDate(item.created_at)}</p>
      {item.strengths && <FeedbackBlock title="Strengths" text={item.strengths} />}
      {item.corrections && <FeedbackBlock title="Corrections" text={item.corrections} />}
      {item.next_targets && <FeedbackBlock title="Next targets" text={item.next_targets} />}
      <div className="card-actions inline">
        {item.external_url && (
          <a className="secondary-button link-button" href={item.external_url} target="_blank" rel="noreferrer">
            Open marked work / link
          </a>
        )}
        {item.storage_path && (
          <button className="secondary-button" type="button" onClick={() => void openFile(item.storage_path!)}>
            Open {item.file_name || 'file'}
          </button>
        )}
        {actions}
      </div>
    </article>
  );
}

function FeedbackBlock({ title, text }: { title: string; text: string }) {
  return (
    <section className="feedback-block">
      <h4>{title}</h4>
      <p>{text}</p>
    </section>
  );
}

type TeacherViewProps = {
  tab: TeacherTab;
  setTab: (tab: Tab) => void;
  profiles: Profile[];
  accountLinks: { student_id: string; profile_id: string }[];
  students: Student[];
  lessons: Lesson[];
  upcomingLessons: Lesson[];
  resources: Resource[];
  feedback: Feedback[];
  requests: RescheduleRequest[];
  dailyEntries: DailyEntry[];
  todos: TodoItem[];
  dailyForm: typeof emptyDailyForm;
  setDailyForm: (value: typeof emptyDailyForm) => void;
  saveDaily: (event: FormEvent) => Promise<void>;
  deleteDailyGroup: (entry: DailyEntry) => Promise<void>;
  homework: HomeworkAssignment[];
  submissions: HomeworkSubmission[];
  homeworkForm: typeof emptyHomeworkForm;
  setHomeworkForm: (value: typeof emptyHomeworkForm) => void;
  saveHomework: (event: FormEvent) => Promise<void>;
  reviewDrafts: Record<string, string>;
  setReviewDrafts: (value: Record<string, string>) => void;
  reviewSubmission: (submission: HomeworkSubmission) => Promise<void>;
  settings: Record<string, string | null>;
  countdownForm: { speaking_exam_date: string; paper1_date: string; paper2_date: string; paper3_date: string };
  setCountdownForm: (value: { speaking_exam_date: string; paper1_date: string; paper2_date: string; paper3_date: string }) => void;
  saveCountdown: (event: FormEvent) => Promise<void>;
  saveStudyContent: (text: string) => Promise<void>;
  toggleTodo: (todo: TodoItem) => Promise<void>;
  studentById: Map<string, Student>;
  studentForm: typeof emptyStudentForm;
  setStudentForm: (value: typeof emptyStudentForm) => void;
  lessonForm: typeof emptyLessonForm;
  setLessonForm: (value: typeof emptyLessonForm) => void;
  resourceForm: typeof emptyResourceForm;
  setResourceForm: (value: typeof emptyResourceForm) => void;
  resourceFile: File | null;
  setResourceFile: (file: File | null) => void;
  feedbackForm: typeof emptyFeedbackForm;
  setFeedbackForm: (value: typeof emptyFeedbackForm) => void;
  feedbackFile: File | null;
  setFeedbackFile: (file: File | null) => void;
  requestReplies: Record<string, string>;
  setRequestReplies: (value: Record<string, string>) => void;
  approveProfile: (profile: Profile, studentId: string) => Promise<void>;
  deletePendingProfile: (profile: Profile) => Promise<void>;
  resetStudentClaim: (student: Student) => Promise<void>;
  saveStudent: (event: FormEvent) => Promise<void>;
  saveLesson: (event: FormEvent) => Promise<void>;
  saveResource: (event: FormEvent) => Promise<void>;
  deleteResource: (resource: Resource) => Promise<void>;
  saveFeedback: (event: FormEvent) => Promise<void>;
  deleteRecord: (table: 'students' | 'lessons' | 'resources' | 'feedback' | 'daily_entries' | 'todo_items' | 'homework_assignments' | 'homework_submissions', id: string, label: string) => Promise<void>;
  decideRequest: (request: RescheduleRequest, decision: 'approved' | 'declined') => Promise<void>;
  openFile: (path: string) => Promise<void>;
};

function TeacherView(props: TeacherViewProps) {
  const {
    tab, setTab, profiles, accountLinks, students, lessons, upcomingLessons, resources, feedback, requests, dailyEntries, todos, dailyForm, setDailyForm, saveDaily, deleteDailyGroup, toggleTodo, homework, submissions, homeworkForm, setHomeworkForm, saveHomework, reviewDrafts, setReviewDrafts, reviewSubmission, settings, countdownForm, setCountdownForm, saveCountdown, saveStudyContent, studentById,
    studentForm, setStudentForm, lessonForm, setLessonForm, resourceForm, setResourceForm,
    resourceFile, setResourceFile, feedbackForm, setFeedbackForm, feedbackFile, setFeedbackFile,
    requestReplies, setRequestReplies, approveProfile, deletePendingProfile, resetStudentClaim, saveStudent, saveLesson, saveResource, deleteResource, saveFeedback,
    deleteRecord, decideRequest, openFile,
  } = props;
  const activeStudents = students.filter((student) => student.active);
  const pendingRequests = requests.filter((request) => request.status === 'pending');
  const linkedProfileIds = new Set([...students.map((student) => student.profile_id).filter(Boolean), ...accountLinks.map((link) => link.profile_id)]);
  const pendingProfiles = profiles.filter((item) => item.role === 'student' && !linkedProfileIds.has(item.id));
  const profileById = new Map(profiles.map((item) => [item.id, item]));
  const [formFilter, setFormFilter] = useState('all');
  const [targetFilter, setTargetFilter] = useState('all');
  const [studentSearch, setStudentSearch] = useState('');
  const formLevels = [...new Set(students.map((student) => student.form_level).filter(Boolean))] as string[];
  const targetGrades = [...new Set(students.map((student) => student.target_grade).filter(Boolean))] as string[];
  const filteredStudents = students.filter((student) =>
    (formFilter === 'all' || student.form_level === formFilter) &&
    (targetFilter === 'all' || student.target_grade === targetFilter) &&
    (!studentSearch.trim() || student.display_name.toLowerCase().includes(studentSearch.trim().toLowerCase())));

  if (tab === 'study') return (<><StudyEditor key={settings.study_content || 'default'} initialText={studySectionsToText(parseStudyContent(settings.study_content))} onSave={saveStudyContent} /><StudyGuide sections={parseStudyContent(settings.study_content)} /></>);
  if (tab === 'overview') {
    return (
      <main className="content-grid">
        <section className="hero-panel">
          <div>
            <p className="eyebrow">Today at a glance</p>
            <h2>Your students, lessons and feedback in one place.</h2>
            <p className="muted">Add a student once, then publish their schedule, meeting link, notes and feedback from the tabs above.</p>
          </div>
          <div className="stat-grid">
            <div className="stat"><strong>{activeStudents.length}</strong><span>active students</span></div>
            <div className="stat"><strong>{upcomingLessons.length}</strong><span>upcoming lessons</span></div>
            <div className="stat"><strong>{feedback.length}</strong><span>feedback entries</span></div>
          </div>
        </section>

        <CountdownCards speakingDate={settings.speaking_exam_date || null} paper1Date={settings.paper1_date || settings.exams_date || null} paper2Date={settings.paper2_date || settings.exams_date || null} paper3Date={settings.paper3_date || null} />
        <section className="panel">
          <h2>Set countdown dates</h2>
          <form className="stack-form" onSubmit={saveCountdown}>
            <label>Speaking exam date （英語口試）<input type="date" min="2027-01-01" max="2027-12-31" value={countdownForm.speaking_exam_date} onChange={(e) => setCountdownForm({ ...countdownForm, speaking_exam_date: e.target.value })} /></label>
            <label>Paper 1 date 英國語文（一）<input type="date" min="2027-01-01" max="2027-12-31" value={countdownForm.paper1_date} onChange={(e) => setCountdownForm({ ...countdownForm, paper1_date: e.target.value })} /></label>
            <label>Paper 2 date 英國語文（二）<input type="date" min="2027-01-01" max="2027-12-31" value={countdownForm.paper2_date} onChange={(e) => setCountdownForm({ ...countdownForm, paper2_date: e.target.value })} /></label>
            <label>Paper 3 date 聆聽及綜合能力考核<input type="date" min="2027-01-01" max="2027-12-31" value={countdownForm.paper3_date} onChange={(e) => setCountdownForm({ ...countdownForm, paper3_date: e.target.value })} /></label>
            <button className="primary-button" type="submit">Save countdown dates</button>
          </form>
        </section>
      </main>
    );
  }

  if (tab === 'students') {
    return (
      <main className="two-column">
        <section className="panel form-panel">
          <h2>{studentForm.id ? 'Edit student' : 'Add student'}</h2>
          <p className="muted small">Pre-register each student's username here, then give it to them privately. They type their name and that exact username to open their records instantly. Use a hard-to-guess username, e.g. amy.chan.7k2 — anyone who knows it can open the record on any device. No student email or password is collected.</p>
          <form className="stack-form" onSubmit={saveStudent}>
            <label>Student name<input required value={studentForm.display_name} onChange={(e) => setStudentForm({ ...studentForm, display_name: e.target.value })} /></label>
            <label>Pre-registered username<input required placeholder="e.g. amy.chan.7k2" value={studentForm.username} onChange={(e) => setStudentForm({ ...studentForm, username: e.target.value })} /></label>
            <div className="form-row">
              <label>Form level<input placeholder="S5 / S6" value={studentForm.form_level} onChange={(e) => setStudentForm({ ...studentForm, form_level: e.target.value })} /></label>
              <label>Target grade<input placeholder="5** / Level 5" value={studentForm.target_grade} onChange={(e) => setStudentForm({ ...studentForm, target_grade: e.target.value })} /></label>
            </div>
            <label>Personal meeting link<input placeholder="https://meet.google.com/..." value={studentForm.meeting_url} onChange={(e) => setStudentForm({ ...studentForm, meeting_url: e.target.value })} /></label>
            <label>Private teacher notes<textarea rows={4} value={studentForm.teacher_notes} onChange={(e) => setStudentForm({ ...studentForm, teacher_notes: e.target.value })} /></label>
            <label className="checkbox-label"><input type="checkbox" checked={studentForm.active} onChange={(e) => setStudentForm({ ...studentForm, active: e.target.checked })} /> Active student</label>
            <div className="button-row">
              <button className="primary-button" type="submit">{studentForm.id ? 'Save changes' : 'Add student'}</button>
              {studentForm.id && <button className="ghost-button" type="button" onClick={() => setStudentForm(emptyStudentForm)}>Cancel edit</button>}
            </div>
          </form>
        </section>

        <section className="panel">
          <h2>Unmatched accounts ({pendingProfiles.length})</h2>
          <p className="muted small">These accounts typed a username that did not match a pre-registered student, Link one manually only when you are sure who it belongs to.</p>
          <div className="card-list">
            {pendingProfiles.map((pendingProfile) => (
              <article className="card" key={pendingProfile.id}>
                <h3>{pendingProfile.display_name || 'Student'}</h3>
                <p className="muted">Username: <strong>{pendingProfile.username || '—'}</strong> · Account code: <strong>{pendingProfile.id.slice(0, 8).toUpperCase()}</strong></p>
                <p className="muted small">Account opened {formatDateTime(pendingProfile.created_at)}</p>
                <label>Link to student record
                  <select id={`approve-${pendingProfile.id}`} defaultValue="">
                    <option value="">Create a new student record</option>
                    {students.map((student) => (
                      <option key={student.id} value={student.id}>{student.display_name}{student.profile_id ? ' (replace claimed device)' : ''}</option>
                    ))}
                  </select>
                </label>
                <div className="card-actions inline">
                  <button className="primary-button" type="button" onClick={() => {
                    const select = document.getElementById(`approve-${pendingProfile.id}`) as HTMLSelectElement | null;
                    void approveProfile(pendingProfile, select?.value || '');
                  }}>Link records</button>
                  <button className="danger-button" type="button" onClick={() => void deletePendingProfile(pendingProfile)}>Delete account</button>
                </div>
              </article>
            ))}
            {pendingProfiles.length === 0 && <EmptyState text="No unmatched accounts." />}
          </div>
          <h2>Students ({filteredStudents.length} of {students.length})</h2>
          <div className="form-row" style={{ marginBottom: 12 }}>
            <label>Filter by form level 年級
              <select value={formFilter} onChange={(e) => setFormFilter(e.target.value)}>
                <option value="all">All form levels</option>
                {formLevels.map((level) => <option key={level} value={level}>{level}</option>)}
              </select>
            </label>
            <label>Filter by target grade 目標成績
              <select value={targetFilter} onChange={(e) => setTargetFilter(e.target.value)}>
                <option value="all">All target grades</option>
                {targetGrades.map((grade) => <option key={grade} value={grade}>Target {grade}</option>)}
              </select>
            </label>
            <label>Search name<input placeholder="Student name" value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} /></label>
          </div>
          {(formFilter !== 'all' || targetFilter !== 'all' || studentSearch) && <button className="ghost-button" type="button" onClick={() => { setFormFilter('all'); setTargetFilter('all'); setStudentSearch(''); }}>Clear filters</button>}
          <div className="card-list">
            {filteredStudents.map((student) => (
              <article className="card" key={student.id}>
                <div className="card-topline">
                  <span className={student.active ? 'pill status-scheduled' : 'pill status-cancelled'}>{student.active ? 'active' : 'archived'}</span>
                  <span className="pill soft">{student.profile_id ? 'username in use' : 'username not used yet'}</span>
                  {student.form_level && <span className="pill soft">{student.form_level}</span>}
                  {student.target_grade && <span className="pill">Target {student.target_grade}</span>}
                </div>
                <h3>{student.display_name}</h3>
                <p className="muted">Pre-registered username: <strong>{student.username || '—'}</strong>{student.profile_id ? ' · in use' : ' · not used yet'}</p>
                {student.meeting_url && <p><a href={student.meeting_url} target="_blank" rel="noreferrer">Open meeting link</a></p>}
                {student.teacher_notes && <p className="private-note">{student.teacher_notes}</p>}
                <div className="card-actions inline">
                  <button className="secondary-button" type="button" onClick={() => setStudentForm({
                    id: student.id,
                    display_name: student.display_name,
                    username: student.username || '',
                    email: student.email || '',
                    form_level: student.form_level || '',
                    target_grade: student.target_grade || '',
                    meeting_url: student.meeting_url || '',
                    teacher_notes: student.teacher_notes || '',
                    active: student.active,
                  })}>Edit</button>
                  {student.profile_id && <button className="ghost-button" type="button" onClick={() => void resetStudentClaim(student)}>Reset access</button>}
                  <button className="danger-button" type="button" onClick={() => void deleteRecord('students', student.id, student.display_name)}>Delete</button>
                </div>
              </article>
            ))}
            {students.length === 0 && <EmptyState text="No students yet. Add your first student using the form." />}
            {students.length > 0 && filteredStudents.length === 0 && <EmptyState text="No students match these filters." />}
          </div>
        </section>
      </main>
    );
  }

  if (tab === 'daily') {
    return (
      <main className="two-column">
        <section className="panel form-panel">
          <h2>{dailyForm.id ? 'Edit daily page' : '今次學習內容 + 總結'}</h2>
          <p className="muted small">Select the students who should see this, then write the 今次學習內容 and 今次總結 and add to-dos (one per line). Each selected student sees it in their 今次 tab and ticks their own to-dos.</p>
          <form className="stack-form" onSubmit={saveDaily}>
            <fieldset className="stack-form">
              <legend>Select students</legend>
              {activeStudents.map((student) => (
                <label key={student.id} className="checkbox-label">
                  <input type="checkbox" checked={dailyForm.selectedStudents.includes(student.id)} onChange={(e) => setDailyForm({ ...dailyForm, selectedStudents: e.target.checked ? [...dailyForm.selectedStudents, student.id] : dailyForm.selectedStudents.filter((id) => id !== student.id) })} />
                  {student.display_name}{student.form_level ? ` (${student.form_level})` : ''}
                </label>
              ))}
              {activeStudents.length === 0 && <p className="small muted">No active students yet.</p>}
            </fieldset>
            <label>Date<input type="date" required value={dailyForm.entry_date} onChange={(e) => setDailyForm({ ...dailyForm, entry_date: e.target.value })} /></label>
            <label>今次學習內容<textarea rows={5} placeholder="Today we covered Paper 1 inference questions…" value={dailyForm.learning_content} onChange={(e) => setDailyForm({ ...dailyForm, learning_content: e.target.value })} /></label>
            <label>今次總結<textarea rows={5} placeholder="Strong at locating evidence; watch out for…" value={dailyForm.summary} onChange={(e) => setDailyForm({ ...dailyForm, summary: e.target.value })} /></label>
            <label>To-do list (one per line)<textarea rows={4} placeholder={'Redo Q3-5\nLearn 10 vocab words\nRead model essay'} value={dailyForm.todos} onChange={(e) => setDailyForm({ ...dailyForm, todos: e.target.value })} /></label>
            <label className="checkbox-label"><input type="checkbox" checked={dailyForm.published} onChange={(e) => setDailyForm({ ...dailyForm, published: e.target.checked })} /> Published (student can see it)</label>
            <div className="button-row"><button className="primary-button" type="submit">Save daily page</button>{dailyForm.id && <button className="ghost-button" type="button" onClick={() => setDailyForm(emptyDailyForm)}>Cancel edit</button>}</div>
          </form>
        </section>
        <section className="panel">
          <h2>Daily pages ({dailyEntries.length})</h2>
          <div className="card-list">
            {dailyEntries.filter((entry, index) => dailyEntries.findIndex((item) => item.entry_date === entry.entry_date && item.learning_content === entry.learning_content && item.summary === entry.summary && item.published === entry.published && Math.abs(new Date(item.created_at).getTime() - new Date(entry.created_at).getTime()) < 300000) === index).map((entry) => {
              const entryTodos = todos.filter((todo) => todo.student_id === entry.student_id && todo.entry_date === entry.entry_date);
              return (
                <article className="card" key={entry.id}>
                  <div className="card-topline"><span className="pill">{entry.entry_date}</span><span className="pill soft">Selected students</span>{!entry.published && <span className="pill status-cancelled">draft</span>}</div>
                  {entry.learning_content && <><h3>今次學習內容</h3><p style={{ whiteSpace: 'pre-wrap' }}>{entry.learning_content}</p></>}
                  {entry.summary && <><h3>今次總結</h3><p style={{ whiteSpace: 'pre-wrap' }}>{entry.summary}</p></>}
                  {entryTodos.length > 0 && <><h3>To-do ({entryTodos.filter((t) => t.done).length}/{entryTodos.length} done)</h3>{entryTodos.map((todo) => <label key={todo.id} className="checkbox-label"><input type="checkbox" checked={todo.done} onChange={() => void toggleTodo(todo)} /> <span style={{ textDecoration: todo.done ? 'line-through' : 'none' }}>{todo.title}</span></label>)}</>}
                  <div className="card-actions inline">
                    <button className="secondary-button" type="button" onClick={() => { const siblings = dailyEntries.filter((item) => item.entry_date === entry.entry_date && item.learning_content === entry.learning_content && item.summary === entry.summary && item.published === entry.published && Math.abs(new Date(item.created_at).getTime() - new Date(entry.created_at).getTime()) < 300000); setDailyForm({ id: entry.id, student_id: entry.student_id, selectedStudents: siblings.map((item) => item.student_id), groupIds: siblings.map((item) => item.id), entry_date: entry.entry_date, learning_content: entry.learning_content || '', summary: entry.summary || '', todos: '', published: entry.published }); }}>Edit</button>
                    <button className="danger-button" type="button" onClick={() => void deleteDailyGroup(entry)}>Delete</button>
                  </div>
                </article>
              );
            })}
            {dailyEntries.length === 0 && <EmptyState text="No daily pages yet. Write the first one using the form." />}
          </div>
        </section>
      </main>
    );
  }

  if (tab === 'homework') {
    return (
      <main className="two-column">
        <section className="panel form-panel">
          <h2>{homeworkForm.id ? 'Edit homework' : 'Assign homework'}</h2>
          <p className="muted small">Assign to one student or all students. Students submit writing, a link, or a file; you review and comment here.</p>
          <form className="stack-form" onSubmit={saveHomework}>
            <label>Assign to<select value={homeworkForm.target} onChange={(e) => setHomeworkForm({ ...homeworkForm, target: e.target.value })}><option value="shared">All students</option>{activeStudents.map((student) => <option key={student.id} value={student.id}>{student.display_name}</option>)}</select></label>
            <label>Title<input required placeholder="e.g. Paper 2 essay: school uniforms" value={homeworkForm.title} onChange={(e) => setHomeworkForm({ ...homeworkForm, title: e.target.value })} /></label>
            <label>Instructions<textarea rows={5} value={homeworkForm.instructions} onChange={(e) => setHomeworkForm({ ...homeworkForm, instructions: e.target.value })} /></label>
            <label>Due date<input type="date" value={homeworkForm.due_date} onChange={(e) => setHomeworkForm({ ...homeworkForm, due_date: e.target.value })} /></label>
            <label className="checkbox-label"><input type="checkbox" checked={homeworkForm.published} onChange={(e) => setHomeworkForm({ ...homeworkForm, published: e.target.checked })} /> Published</label>
            <div className="button-row"><button className="primary-button" type="submit">Save homework</button>{homeworkForm.id && <button className="ghost-button" type="button" onClick={() => setHomeworkForm(emptyHomeworkForm)}>Cancel edit</button>}</div>
          </form>
        </section>
        <section className="panel">
          <h2>Homework ({homework.length})</h2>
          <div className="card-list">
            {homework.map((assignment) => {
              const subs = submissions.filter((sub) => sub.assignment_id === assignment.id);
              return (
                <article className="card" key={assignment.id}>
                  <div className="card-topline"><span className="pill soft">{assignment.student_id ? studentById.get(assignment.student_id)?.display_name || 'Student' : 'All students'}</span>{assignment.due_date && <span className="pill">Due {assignment.due_date}</span>}{!assignment.published && <span className="pill status-cancelled">draft</span>}</div>
                  <h3>{assignment.title}</h3>
                  {assignment.instructions && <p style={{ whiteSpace: 'pre-wrap' }}>{assignment.instructions}</p>}
                  <p className="muted small">{subs.length} submission{subs.length === 1 ? '' : 's'}</p>
                  {subs.map((sub) => (
                    <div className="feedback-block" key={sub.id}>
                      <h4>{studentById.get(sub.student_id)?.display_name || 'Student'} · {sub.status} · {formatDateTime(sub.updated_at)}</h4>
                      {sub.content && <p style={{ whiteSpace: 'pre-wrap' }}>{sub.content}</p>}
                      {sub.external_url && <p><a href={sub.external_url} target="_blank" rel="noreferrer">Open submitted link</a></p>}
                      {sub.storage_path && <p><button className="secondary-button" type="button" onClick={() => void openFile(sub.storage_path!)}>Open {sub.file_name || 'submitted file'}</button></p>}
                      <label>Teacher comment<textarea rows={2} value={reviewDrafts[sub.id] ?? sub.teacher_comment ?? ''} onChange={(e) => setReviewDrafts({ ...reviewDrafts, [sub.id]: e.target.value })} /></label>
                      <div className="card-actions inline"><button className="primary-button" type="button" onClick={() => void reviewSubmission(sub)}>Mark reviewed</button></div>
                    </div>
                  ))}
                  <div className="card-actions inline">
                    <button className="secondary-button" type="button" onClick={() => setHomeworkForm({ id: assignment.id, target: assignment.student_id || 'shared', title: assignment.title, instructions: assignment.instructions || '', due_date: assignment.due_date || '', published: assignment.published })}>Edit</button>
                    <button className="danger-button" type="button" onClick={() => void deleteRecord('homework_assignments', assignment.id, assignment.title)}>Delete</button>
                  </div>
                </article>
              );
            })}
            {homework.length === 0 && <EmptyState text="No homework yet. Assign the first one using the form." />}
          </div>
        </section>
      </main>
    );
  }

  if (tab === 'schedule') {
    return (
      <main className="two-column">
        <section className="panel form-panel">
          <h2>{lessonForm.id ? 'Edit lesson' : 'Add lesson'}</h2>
          <form className="stack-form" onSubmit={saveLesson}>
            <label>Student
              <select required value={lessonForm.student_id} onChange={(e) => setLessonForm({ ...lessonForm, student_id: e.target.value })}>
                <option value="">Choose a student</option>
                {activeStudents.map((student) => <option key={student.id} value={student.id}>{student.display_name}</option>)}
              </select>
            </label>
            <label>Lesson title<input value={lessonForm.title} onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })} /></label>
            <label>Starts<input required type="datetime-local" value={lessonForm.starts_at} onChange={(e) => setLessonForm({ ...lessonForm, starts_at: e.target.value })} /></label>
            <label>Ends<input required type="datetime-local" value={lessonForm.ends_at} onChange={(e) => setLessonForm({ ...lessonForm, ends_at: e.target.value })} /></label>
            {!lessonForm.id && (
              <>
                <label className="checkbox-row"><input type="checkbox" checked={lessonForm.repeat_weekly} onChange={(e) => setLessonForm({ ...lessonForm, repeat_weekly: e.target.checked })} /> Repeat every week （每星期重複）— same weekday &amp; time</label>
                {lessonForm.repeat_weekly && <label>Repeat until<input required type="date" value={lessonForm.repeat_until} onChange={(e) => setLessonForm({ ...lessonForm, repeat_until: e.target.value })} /></label>}
              </>
            )}
            <label>Lesson-specific meeting link (optional)<input placeholder="Leave blank to use the student's personal link" value={lessonForm.meeting_url} onChange={(e) => setLessonForm({ ...lessonForm, meeting_url: e.target.value })} /></label>
            <label>Lesson focus<textarea rows={3} placeholder="Paper 2: argumentative essay planning" value={lessonForm.focus} onChange={(e) => setLessonForm({ ...lessonForm, focus: e.target.value })} /></label>
            <label>Status
              <select value={lessonForm.status} onChange={(e) => setLessonForm({ ...lessonForm, status: e.target.value as Lesson['status'] })}>
                <option value="scheduled">Scheduled</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
            <div className="button-row">
              <button className="primary-button" type="submit">{lessonForm.id ? 'Save lesson' : 'Add lesson'}</button>
              {lessonForm.id && <button className="ghost-button" type="button" onClick={() => setLessonForm(emptyLessonForm)}>Cancel edit</button>}
            </div>
          </form>
        </section>

        <section className="panel">
          <h2>All lessons</h2>
          <div className="card-list">
            {[...lessons].sort((a, b) => +new Date(b.starts_at) - +new Date(a.starts_at)).map((lesson) => (
              <LessonCard
                key={lesson.id}
                lesson={lesson}
                student={studentById.get(lesson.student_id)}
                showStudent
                actions={(
                  <>
                    <button className="secondary-button" type="button" onClick={() => setLessonForm({
                      id: lesson.id,
                      student_id: lesson.student_id,
                      title: lesson.title,
                      starts_at: toLocalInput(lesson.starts_at),
                      ends_at: toLocalInput(lesson.ends_at),
                      meeting_url: lesson.meeting_url || '',
                      focus: lesson.focus || '',
                      status: lesson.status,
                      repeat_weekly: false,
                      repeat_until: '',
                    })}>Edit</button>
                    <button className="danger-button" type="button" onClick={() => void deleteRecord('lessons', lesson.id, lesson.title)}>Delete</button>
                  </>
                )}
              />
            ))}
            {lessons.length === 0 && <EmptyState text="No lessons scheduled yet." />}
          </div>
        </section>
      </main>
    );
  }

  if (tab === 'notes') {
    return (
      <main className="two-column">
        <section className="panel form-panel">
          <h2>{resourceForm.id ? 'Edit note/resource' : 'Publish note/resource'}</h2>
          <p className="muted small">Share with all active students, S4 only, S5 only, S6 only, or select specific students. (Set each student's form level to S4/S5/S6 in Students.) You can add a link, upload a file, or both.</p>
          <form className="stack-form" onSubmit={saveResource}>
            <label>Visible to
              <select value={resourceForm.target} onChange={(e) => setResourceForm({ ...resourceForm, target: e.target.value })}>
                <option value="shared">All active students</option>
                <option value="S4">S4 students only</option>
                <option value="S5">S5 students only</option>
                <option value="S6">S6 students only</option>
                <option value="selected">Selected students</option>
              </select>
            </label>
            {resourceForm.target === 'selected' && (
              <fieldset className="stack-form">
                <legend>Select students</legend>
                {activeStudents.map((student) => (
                  <label key={student.id} className="checkbox-label">
                    <input type="checkbox" checked={resourceForm.selectedStudents.includes(student.id)} onChange={(e) => setResourceForm({ ...resourceForm, selectedStudents: e.target.checked ? [...resourceForm.selectedStudents, student.id] : resourceForm.selectedStudents.filter((id) => id !== student.id) })} />
                    {student.display_name}{student.form_level ? ` (${student.form_level})` : ''}
                  </label>
                ))}
                {activeStudents.length === 0 && <p className="small muted">No active students yet.</p>}
              </fieldset>
            )}
            <label>Title<input required value={resourceForm.title} onChange={(e) => setResourceForm({ ...resourceForm, title: e.target.value })} /></label>
            <div className="form-row">
              <label>Paper<input placeholder="Paper 1 / 2 / 3 / 4" value={resourceForm.paper} onChange={(e) => setResourceForm({ ...resourceForm, paper: e.target.value })} /></label>
              <label>Topic<input placeholder="Vocabulary, SBA, listening..." value={resourceForm.topic} onChange={(e) => setResourceForm({ ...resourceForm, topic: e.target.value })} /></label>
            </div>
            <label>Description<textarea rows={3} value={resourceForm.description} onChange={(e) => setResourceForm({ ...resourceForm, description: e.target.value })} /></label>
            <label>External link<input placeholder="https://docs.google.com/..." value={resourceForm.external_url} onChange={(e) => setResourceForm({ ...resourceForm, external_url: e.target.value })} /></label>
            <label>Upload file (max 20 MB)<input type="file" onChange={(e) => setResourceFile(e.target.files?.[0] || null)} /></label>
            {resourceFile && <p className="small muted">Selected: {resourceFile.name}</p>}
            <label className="checkbox-label"><input type="checkbox" checked={resourceForm.published} onChange={(e) => setResourceForm({ ...resourceForm, published: e.target.checked })} /> Published to students</label>
            <div className="button-row">
              <button className="primary-button" type="submit">{resourceForm.id ? 'Save note' : 'Publish note'}</button>
              {resourceForm.id && <button className="ghost-button" type="button" onClick={() => { setResourceForm(emptyResourceForm); setResourceFile(null); }}>Cancel edit</button>}
            </div>
          </form>
        </section>

        <section className="panel">
          <h2>Notes & resources</h2>
          <div className="card-list">
            {resources.filter((resource, index) => !resource.student_id || resources.findIndex((item) => resourceSiblings(resources, resource).some((sibling) => sibling.id === item.id)) === index).map((resource) => (
              <ResourceCard
                key={resource.id}
                resource={resource}
                targetLabel={resource.student_id ? 'Selected students' : resource.audience === 'S4' ? 'S4 only' : resource.audience === 'S5' ? 'S5 only' : resource.audience === 'S6' ? 'S6 only' : 'All active students'}
                openFile={openFile}
                actions={(
                  <>
                    <button className="secondary-button" type="button" onClick={() => {
                      const siblings = resource.student_id ? resourceSiblings(resources, resource) : [];
                      setResourceForm({
                      id: resource.id,
                      target: resource.student_id ? 'selected' : (resource.audience === 'S4' || resource.audience === 'S5' || resource.audience === 'S6' ? resource.audience : 'shared'),
                      selectedStudents: siblings.map((item) => item.student_id as string),
                      groupIds: siblings.map((item) => item.id),
                      title: resource.title,
                      paper: resource.paper || '',
                      topic: resource.topic || '',
                      description: resource.description || '',
                      external_url: resource.external_url || '',
                      storage_path: resource.storage_path || '',
                      file_name: resource.file_name || '',
                      published: resource.published,
                      });
                    }}>Edit</button>
                    <button className="danger-button" type="button" onClick={() => void deleteResource(resource)}>Delete</button>
                  </>
                )}
              />
            ))}
            {resources.length === 0 && <EmptyState text="No notes or resources published yet." />}
          </div>
        </section>
      </main>
    );
  }

  if (tab === 'feedback') {
    return (
      <main className="two-column">
        <section className="panel form-panel">
          <h2>{feedbackForm.id ? 'Edit feedback' : 'Give feedback'}</h2>
          <p className="muted small">Only the selected student can see this feedback.</p>
          <form className="stack-form" onSubmit={saveFeedback}>
            <label>Student
              <select required value={feedbackForm.student_id} onChange={(e) => setFeedbackForm({ ...feedbackForm, student_id: e.target.value })}>
                <option value="">Choose a student</option>
                {activeStudents.map((student) => <option key={student.id} value={student.id}>{student.display_name}</option>)}
              </select>
            </label>
            <label>Title<input required placeholder="Paper 2 essay feedback" value={feedbackForm.title} onChange={(e) => setFeedbackForm({ ...feedbackForm, title: e.target.value })} /></label>
            <label>Score / level<input placeholder="18/21 · Level 5" value={feedbackForm.score} onChange={(e) => setFeedbackForm({ ...feedbackForm, score: e.target.value })} /></label>
            <label>Strengths<textarea rows={3} value={feedbackForm.strengths} onChange={(e) => setFeedbackForm({ ...feedbackForm, strengths: e.target.value })} /></label>
            <label>Corrections<textarea rows={4} value={feedbackForm.corrections} onChange={(e) => setFeedbackForm({ ...feedbackForm, corrections: e.target.value })} /></label>
            <label>Next targets<textarea rows={3} value={feedbackForm.next_targets} onChange={(e) => setFeedbackForm({ ...feedbackForm, next_targets: e.target.value })} /></label>
            <label>Marked-work link<input placeholder="https://docs.google.com/..." value={feedbackForm.external_url} onChange={(e) => setFeedbackForm({ ...feedbackForm, external_url: e.target.value })} /></label>
            <label>Upload marked work (max 20 MB)<input type="file" onChange={(e) => setFeedbackFile(e.target.files?.[0] || null)} /></label>
            {feedbackFile && <p className="small muted">Selected: {feedbackFile.name}</p>}
            <label className="checkbox-label"><input type="checkbox" checked={feedbackForm.published} onChange={(e) => setFeedbackForm({ ...feedbackForm, published: e.target.checked })} /> Published to student</label>
            <div className="button-row">
              <button className="primary-button" type="submit">{feedbackForm.id ? 'Save feedback' : 'Publish feedback'}</button>
              {feedbackForm.id && <button className="ghost-button" type="button" onClick={() => { setFeedbackForm(emptyFeedbackForm); setFeedbackFile(null); }}>Cancel edit</button>}
            </div>
          </form>
        </section>

        <section className="panel">
          <h2>Feedback history</h2>
          <div className="card-list">
            {feedback.map((item) => (
              <FeedbackCard
                key={item.id}
                item={item}
                studentName={studentById.get(item.student_id)?.display_name}
                openFile={openFile}
                actions={(
                  <>
                    <button className="secondary-button" type="button" onClick={() => setFeedbackForm({
                      id: item.id,
                      student_id: item.student_id,
                      title: item.title,
                      score: item.score || '',
                      strengths: item.strengths || '',
                      corrections: item.corrections || '',
                      next_targets: item.next_targets || '',
                      external_url: item.external_url || '',
                      storage_path: item.storage_path || '',
                      file_name: item.file_name || '',
                      published: item.published,
                    })}>Edit</button>
                    <button className="danger-button" type="button" onClick={() => void deleteRecord('feedback', item.id, item.title)}>Delete</button>
                  </>
                )}
              />
            ))}
            {feedback.length === 0 && <EmptyState text="No feedback published yet." />}
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="single-column">
      <section className="panel">
        <h2>Reschedule requests</h2>
        <div className="card-list">
          {requests.map((request) => {
            const lesson = lessons.find((item) => item.id === request.lesson_id);
            return (
              <article className="card" key={request.id}>
                <div className="card-topline">
                  <span className={`pill request-${request.status}`}>{request.status}</span>
                  <span className="pill soft">{studentById.get(request.student_id)?.display_name || 'Student'}</span>
                </div>
                <h3>{lesson?.title || 'Lesson'}</h3>
                {lesson && <p>Current: <strong>{formatDateTime(lesson.starts_at)}</strong></p>}
                <p>Proposed: <strong>{formatDateTime(request.proposed_start)}</strong></p>
                {request.reason && <p className="muted">{request.reason}</p>}
                {request.teacher_reply && <p>Your reply: {request.teacher_reply}</p>}
                {request.status === 'pending' && (
                  <>
                    <label className="standalone-label">Reply to student (optional)
                      <input value={requestReplies[request.id] || ''} onChange={(e) => setRequestReplies({ ...requestReplies, [request.id]: e.target.value })} />
                    </label>
                    <div className="card-actions inline">
                      <button className="primary-button" type="button" onClick={() => void decideRequest(request, 'approved')}>Approve & move lesson</button>
                      <button className="danger-button" type="button" onClick={() => void decideRequest(request, 'declined')}>Decline</button>
                    </div>
                  </>
                )}
              </article>
            );
          })}
          {requests.length === 0 && <EmptyState text="No reschedule requests yet." />}
        </div>
      </section>
    </main>
  );
}

type StudentViewProps = {
  tab: StudentTab;
  setTab: (tab: Tab) => void;
  student: Student;
  lessons: Lesson[];
  upcomingLessons: Lesson[];
  resources: Resource[];
  feedback: Feedback[];
  requests: RescheduleRequest[];
  noteSearch: string;
  setNoteSearch: (value: string) => void;
  paperFilter: string;
  setPaperFilter: (value: string) => void;
  studentRequest: { lesson_id: string; proposed_start: string; reason: string };
  setStudentRequest: (value: { lesson_id: string; proposed_start: string; reason: string }) => void;
  submitReschedule: (event: FormEvent) => Promise<void>;
  dailyEntries: DailyEntry[];
  todos: TodoItem[];
  toggleTodo: (todo: TodoItem) => Promise<void>;
  newTodo: string;
  setNewTodo: (value: string) => void;
  addOwnTodo: (event: FormEvent) => Promise<void>;
  homework: HomeworkAssignment[];
  submissions: HomeworkSubmission[];
  submissionDrafts: Record<string, { content: string; external_url: string }>;
  setSubmissionDrafts: (value: Record<string, { content: string; external_url: string }>) => void;
  submissionFiles: Record<string, File | null>;
  setSubmissionFiles: (value: Record<string, File | null>) => void;
  submitHomework: (assignment: HomeworkAssignment) => Promise<void>;
  settings: Record<string, string | null>;
  openFile: (path: string) => Promise<void>;
};

function StudentView(props: StudentViewProps) {
  const {
    tab, setTab, student, lessons, upcomingLessons, resources, feedback, requests,
    noteSearch, setNoteSearch, paperFilter, setPaperFilter,
    studentRequest, setStudentRequest, submitReschedule, dailyEntries, todos, toggleTodo, newTodo, setNewTodo, addOwnTodo, homework, submissions, submissionDrafts, setSubmissionDrafts, submissionFiles, setSubmissionFiles, submitHomework, settings, openFile,
  } = props;
  const nextLesson = upcomingLessons[0];
  const papers = ['All', ...Array.from(new Set(resources.map((item) => item.paper).filter(Boolean) as string[]))];
  const filteredResources = resources.filter((resource) => {
    const matchesPaper = paperFilter === 'All' || resource.paper === paperFilter;
    const haystack = `${resource.title} ${resource.paper || ''} ${resource.topic || ''} ${resource.description || ''}`.toLowerCase();
    return matchesPaper && haystack.includes(noteSearch.toLowerCase());
  });

  if (tab === 'homework') {
    return (
      <main className="single-column">
        <section className="panel">
          <h2>Homework submission</h2>
          <p className="muted">Submit your writing, a link, or a file for each assignment. You can resubmit to update it.</p>
          <div className="card-list">
            {homework.map((assignment) => {
              const sub = submissions.find((item) => item.assignment_id === assignment.id);
              const draft = submissionDrafts[assignment.id] || { content: sub?.content || '', external_url: sub?.external_url || '' };
              return (
                <article className="card" key={assignment.id}>
                  <div className="card-topline">{assignment.due_date && <span className="pill">Due {assignment.due_date}</span>}<span className={sub ? 'pill status-completed' : 'pill request-pending'}>{sub ? sub.status : 'not submitted'}</span></div>
                  <h3>{assignment.title}</h3>
                  {assignment.instructions && <p style={{ whiteSpace: 'pre-wrap' }}>{assignment.instructions}</p>}
                  {sub?.teacher_comment && <p className="private-note">Teacher: {sub.teacher_comment}</p>}
                  {sub?.storage_path && <p className="muted small">Submitted file: {sub.file_name || 'file'}</p>}
                  <div className="stack-form">
                    <label>My writing / answer<textarea rows={6} value={draft.content} onChange={(e) => setSubmissionDrafts({ ...submissionDrafts, [assignment.id]: { ...draft, content: e.target.value } })} /></label>
                    <label>Link (optional)<input placeholder="https://…" value={draft.external_url} onChange={(e) => setSubmissionDrafts({ ...submissionDrafts, [assignment.id]: { ...draft, external_url: e.target.value } })} /></label>
                    <label>Attach a file (optional, max 20 MB)<input type="file" onChange={(e) => setSubmissionFiles({ ...submissionFiles, [assignment.id]: e.target.files?.[0] || null })} /></label>
                    <button className="primary-button" type="button" onClick={() => void submitHomework(assignment)}>{sub ? 'Resubmit homework' : 'Submit homework'}</button>
                  </div>
                </article>
              );
            })}
            {homework.length === 0 && <EmptyState text="No homework assigned yet." />}
          </div>
        </section>
      </main>
    );
  }

  if (tab === 'daily') {
    const today = todayHK();
    const entry = dailyEntries.find((item) => item.entry_date === today) || dailyEntries[0];
    const shownDate = entry?.entry_date || today;
    const shownTodos = todos.filter((todo) => todo.entry_date === shownDate);
    const pastEntries = dailyEntries.filter((item) => item.id !== entry?.id);
    return (
      <main className="content-grid">
        <section className="hero-panel"><div><p className="eyebrow">今次</p><h2>{shownDate === today ? 'Today' : shownDate}</h2><p className="muted">Your learning content, summary and to-do list.</p></div></section>
        <section className="panel"><h2>今次學習內容</h2>{entry?.learning_content ? <p style={{ whiteSpace: 'pre-wrap' }}>{entry.learning_content}</p> : <EmptyState text="Nothing here yet for today." />}</section>
        <section className="panel"><h2>今次總結</h2>{entry?.summary ? <p style={{ whiteSpace: 'pre-wrap' }}>{entry.summary}</p> : <EmptyState text="Your teacher's summary will appear here." />}</section>
        <section className="panel">
          <h2>To-do list ({shownTodos.filter((t) => t.done).length}/{shownTodos.length} done)</h2>
          <div className="card-list">
            {shownTodos.map((todo) => <label key={todo.id} className="checkbox-label"><input type="checkbox" checked={todo.done} onChange={() => void toggleTodo(todo)} /> <span style={{ textDecoration: todo.done ? 'line-through' : 'none' }}>{todo.title}</span></label>)}
            {shownTodos.length === 0 && <EmptyState text="No to-dos for today. Enjoy!" />}
          </div>
          <form className="stack-form" onSubmit={addOwnTodo}>
            <label>Add my own to-do<input placeholder="e.g. Revise vocab list 5" value={newTodo} onChange={(e) => setNewTodo(e.target.value)} /></label>
            <button className="secondary-button" type="submit">Add to-do</button>
          </form>
        </section>
        {pastEntries.length > 0 && <section className="panel"><h2>Past days</h2><div className="card-list">{pastEntries.map((past) => <article className="card" key={past.id}><span className="pill">{past.entry_date}</span>{past.learning_content && <><h3>學習內容</h3><p style={{ whiteSpace: 'pre-wrap' }}>{past.learning_content}</p></>}{past.summary && <><h3>總結</h3><p style={{ whiteSpace: 'pre-wrap' }}>{past.summary}</p></>}</article>)}</div></section>}
      </main>
    );
  }

  if (tab === 'study') return <StudyGuide sections={parseStudyContent(settings.study_content)} />;
  if (tab === 'home') {
    return (
      <main className="content-grid">
        <section className="hero-panel student-hero">
          <div>
            <p className="eyebrow">Welcome back</p>
            <h2>{student.display_name}</h2>
            <p className="muted">
              {student.form_level ? `${student.form_level} · ` : ''}
              Your lessons, notes and feedback are all here.
            </p>
          </div>
        </section>

        <section className="panel">
          <h2>Meeting link</h2>
          {student.meeting_url ? (
            <>
              <p style={{ wordBreak: 'break-all' }}><a href={student.meeting_url} target="_blank" rel="noreferrer">{student.meeting_url}</a></p>
              <a className="primary-button link-button" href={student.meeting_url} target="_blank" rel="noreferrer">Join lesson</a>
            </>
          ) : <p className="muted">Your teacher has not added your meeting link yet.</p>}
        </section>


        <CountdownCards speakingDate={settings.speaking_exam_date || null} paper1Date={settings.paper1_date || settings.exams_date || null} paper2Date={settings.paper2_date || settings.exams_date || null} paper3Date={settings.paper3_date || null} />

        <section className="panel">
          <div className="section-heading">
            <h2>Latest feedback</h2>
            <button className="ghost-button" type="button" onClick={() => setTab('feedback')}>All feedback</button>
          </div>
          {feedback[0] ? <FeedbackCard item={feedback[0]} openFile={openFile} /> : <EmptyState text="No feedback yet." />}
        </section>

        <section className="panel">
          <div className="section-heading">
            <h2>Latest notes</h2>
            <button className="ghost-button" type="button" onClick={() => setTab('notes')}>All notes</button>
          </div>
          <div className="card-list">
            {resources.slice(0, 3).map((resource) => (
              <ResourceCard key={resource.id} resource={resource} openFile={openFile} />
            ))}
            {resources.length === 0 && <EmptyState text="No notes published yet." />}
          </div>
        </section>
      </main>
    );
  }

  if (tab === 'schedule') {
    return (
      <main className="two-column">
        <section className="panel">
          <h2>My schedule</h2>
          <div className="card-list">
            {[...lessons].sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at)).map((lesson) => (
              <LessonCard key={lesson.id} lesson={lesson} student={student} />
            ))}
            {lessons.length === 0 && <EmptyState text="No lessons scheduled yet." />}
          </div>
        </section>

        <section className="panel form-panel">
          <h2>Request a reschedule</h2>
          <p className="muted small">Your lesson only moves after your teacher approves the request.</p>
          <form className="stack-form" onSubmit={submitReschedule}>
            <label>Lesson
              <select required value={studentRequest.lesson_id || upcomingLessons[0]?.id || ''} onChange={(e) => setStudentRequest({ ...studentRequest, lesson_id: e.target.value })}>
                <option value="">Choose a lesson</option>
                {upcomingLessons.map((lesson) => (
                  <option key={lesson.id} value={lesson.id}>{lesson.title} — {formatDateTime(lesson.starts_at)}</option>
                ))}
              </select>
            </label>
            <label>Proposed new start time
              <input required type="datetime-local" value={studentRequest.proposed_start} onChange={(e) => setStudentRequest({ ...studentRequest, proposed_start: e.target.value })} />
            </label>
            <label>Reason<textarea rows={3} value={studentRequest.reason} onChange={(e) => setStudentRequest({ ...studentRequest, reason: e.target.value })} /></label>
            <button className="primary-button" type="submit" disabled={upcomingLessons.length === 0}>Send request</button>
          </form>

          <h3 className="subsection-title">My requests</h3>
          <div className="card-list">
            {requests.map((request) => (
              <article className="card compact" key={request.id}>
                <span className={`pill request-${request.status}`}>{request.status}</span>
                <p><strong>{formatDateTime(request.proposed_start)}</strong></p>
                {request.reason && <p className="muted">{request.reason}</p>}
                {request.teacher_reply && <p>Teacher: {request.teacher_reply}</p>}
              </article>
            ))}
            {requests.length === 0 && <EmptyState text="No reschedule requests yet." />}
          </div>
        </section>
      </main>
    );
  }

  if (tab === 'notes') {
    return (
      <main className="single-column">
        <section className="panel">
          <h2>My notes & resources</h2>
          <div className="filter-row">
            <input placeholder="Search notes, topics..." value={noteSearch} onChange={(e) => setNoteSearch(e.target.value)} />
            <select value={paperFilter} onChange={(e) => setPaperFilter(e.target.value)}>
              {papers.map((paper) => <option key={paper} value={paper}>{paper}</option>)}
            </select>
          </div>
          <div className="card-grid">
            {filteredResources.map((resource) => (
              <ResourceCard key={resource.id} resource={resource} openFile={openFile} />
            ))}
          </div>
          {filteredResources.length === 0 && <EmptyState text="No notes match your search." />}
        </section>
      </main>
    );
  }

  return (
    <main className="single-column">
      <section className="panel">
        <h2>My feedback</h2>
        <div className="card-list">
          {feedback.map((item) => <FeedbackCard key={item.id} item={item} openFile={openFile} />)}
          {feedback.length === 0 && <EmptyState text="No feedback published yet." />}
        </div>
      </section>
    </main>
  );
}

function AboutView() {
  return (
    <main className="single-column">
      <section className="panel">
        <h2>About Kristine</h2>
        <p className="muted">Diocesan Girls' School (DGS) Class of 2026 graduate. Now studying at the HKUST Business School and a member of a business consulting society.</p>
        <h3>Results</h3>
        <ul>
          <li>DSE English 5** (5* in Reading, 5** in every other paper). In Secondary 4 my compositions scored only around 15 marks; by Secondary 6 my writing was used as a model essay by my teacher. You do not need fancy vocabulary to score highly.</li>
          <li>DSE Chinese 5* (5*/5). Even on a bad day, sitting 12 reading passages almost without preparation, I still kept Reading at 5*.</li>
          <li>IELTS 8.0/9.0 in Secondary 5, without preparation (Listening and Reading 8.5, Writing 7.5, Speaking 7.0).</li>
          <li>Subject prizes in Chinese, Liberal Studies, Putonghua and Music, plus awards in English speech, Putonghua speech and science competitions. CV and transcripts available on request.</li>
        </ul>
        <h3>My path</h3>
        <p>I came from a Band 3B primary school and got into a Band 1A secondary school. In Secondary 1 I ranked second in my form and transferred into Diocesan Girls' School. I know what it takes to climb, because I have done it myself.</p>
        <h3>Languages</h3>
        <p>Fluent in Putonghua, Cantonese and English. Putonghua is my mother tongue and I have lived in Beijing, so I can teach in Putonghua (普教中) if that suits you better.</p>
        <h3>How I teach</h3>
        <ul>
          <li>I know the HKEAA's question-setting style well, and I have notes from top schools, major tutorial centres and my own making for you to learn from.</li>
          <li>I mark papers the way a top-school student would: I point out common mistakes, build your exam mindset, and show you the fastest route to high marks.</li>
          <li>Detailed composition marking with constructive comments. Strong in fast, accurate reading comprehension, composition outline planning and English speaking, with my own templates and notes.</li>
          <li>My notes combine the insights of top scorers and senior schoolmates, with plenty of real top-school exam papers for practice.</li>
          <li>Patient and responsible. I prepare every lesson and provide feedback, notes and exercises. We do not just drill past papers blindly; lessons are tailored to what you need.</li>
          <li>I train humanities thinking skills: careful question reading, connecting ideas, and truly understanding instead of memorising by rote.</li>
        </ul>
        <h3>Experience</h3>
        <ul>
          <li>Three years of volunteering and tutoring experience.</li>
          <li>I understand the difficulties mainland students face when transferring to the DSE. One Primary 6 student I tutored went on to Diocesan Girls' School, and I have tutored students in the elite class at Pui Kiu College who transferred from the mainland system.</li>
        </ul>
        <h3>Lessons</h3>
        <p>Chinese and English, Secondary 4 to Secondary 6 (SBA guidance included for Secondary 6). Lessons are online via Tencent Meeting, Zoom or Google Meet, and I follow your progress closely throughout so you stay focused. You can message me on WeChat or WhatsApp with study questions any time. Feel free to ask me anything.</p>
      </section>
    </main>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="empty-state">{text}</div>;
}
