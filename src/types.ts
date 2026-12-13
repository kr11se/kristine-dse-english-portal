export type Profile = {
  id: string;
  email: string | null;
  username: string | null;
  display_name: string | null;
  role: 'teacher' | 'student';
  created_at: string;
};

export type Student = {
  id: string;
  profile_id: string | null;
  display_name: string;
  username: string | null;
  email: string | null;
  form_level: string | null;
  target_grade: string | null;
  meeting_url: string | null;
  teacher_notes: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type Lesson = {
  id: string;
  student_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  meeting_url: string | null;
  focus: string | null;
  status: 'scheduled' | 'completed' | 'cancelled';
  created_at: string;
  updated_at: string;
};

export type Resource = {
  id: string;
  student_id: string | null;
  audience: string | null;
  title: string;
  paper: string | null;
  topic: string | null;
  description: string | null;
  external_url: string | null;
  storage_path: string | null;
  file_name: string | null;
  published: boolean;
  created_at: string;
  updated_at: string;
};

export type Feedback = {
  id: string;
  student_id: string;
  lesson_id: string | null;
  title: string;
  score: string | null;
  strengths: string | null;
  corrections: string | null;
  next_targets: string | null;
  external_url: string | null;
  storage_path: string | null;
  file_name: string | null;
  published: boolean;
  created_at: string;
  updated_at: string;
};

export type RescheduleRequest = {
  id: string;
  student_id: string;
  lesson_id: string | null;
  proposed_start: string;
  reason: string | null;
  status: 'pending' | 'approved' | 'declined';
  teacher_reply: string | null;
  created_at: string;
  updated_at: string;
};

export type DailyEntry = { id: string; student_id: string; entry_date: string; learning_content: string | null; summary: string | null; published: boolean; created_at: string; updated_at: string; };
export type TodoItem = { id: string; student_id: string; entry_date: string; title: string; done: boolean; created_at: string; };

export type HomeworkAssignment = { id: string; student_id: string | null; title: string; instructions: string | null; due_date: string | null; published: boolean; created_at: string; };
export type HomeworkSubmission = { id: string; assignment_id: string; student_id: string; content: string | null; external_url: string | null; storage_path: string | null; file_name: string | null; status: 'submitted' | 'reviewed'; teacher_comment: string | null; created_at: string; updated_at: string; };
