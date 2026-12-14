# Kristine's DSE English Student Portal ★

A private, phone-friendly student portal built for a small Hong Kong DSE English tutorial practice — and a working example of how independent tutors can give every student a personal learning home without buying an expensive learning-management system.

**Live demo (login required):** https://kristine-dse-english.vercel.app

## Why this exists

Independent DSE tutors usually run their practice across scattered chat threads, shared drives and spreadsheets. Notes get buried, feedback is hard to find again, meeting links are resent before every lesson, and homework arrives in five different places. Worse, the obvious fixes — a shared folder, a group chat, a public page — expose one student's private feedback and progress to everyone else.

This portal solves that with **one link and one private account per student**:

- The teacher pre-registers each student with a hard-to-guess username. The student types their name and that username — no password, no email, no Google login — and instantly opens only their own records, on any device.
- Privacy is enforced in the database, not just hidden in the interface. Supabase Row Level Security (RLS) means a student cannot read another student's notes, feedback, meeting link or homework even by guessing IDs or changing URLs. This was verified with a two-dummy-student privacy test before real students were invited.

## What it does

### For students
- **Home** — personal meeting link with a Join lesson button, a 2027 DSE countdown (Speaking, plus Paper 1 / Paper 2 / Paper 3 under Written Exams), latest feedback and latest notes
- **今次 (This lesson)** — what was learned this lesson （今次學習內容）, the teacher's summary （今次總結） and a to-do checklist they can tick off and add to
- **Homework** — assignments with due dates; submit writing, a link or a file, resubmit to update, and see the teacher's comment and reviewed status
- **My notes** — searchable notes/resources, visible only to the right audience (all students, S4/S5/S6 only, or one student)
- **My feedback** — private feedback history with score, strengths, corrections, next targets and marked work
- **About** — the teacher's introduction: background, results, teaching approach, experience and lesson arrangements (no prices)
- **Three languages** — 简体中文 / 繁體中文 / English switcher (bottom-right, remembered per device), because Hong Kong classrooms are multilingual

### For the teacher
- **Overview** — student counts and editable 2027 DSE countdown dates (Speaking and each paper set separately)
- **Students** — pre-registered usernames, form level, target grade (teacher-only, never shown to students), personal meeting link, private notes, filters by form level / target grade, access reset, and cleanup of unmatched accounts
- **今次 Daily** — write each student's learning content, summary and to-dos per lesson
- **Homework** — assign to one student or everyone, review submissions, comment, mark reviewed; an email notification arrives on every submission/resubmission
- **Notes** — publish by audience (all / S4 / S5 / S6 / individual) with links and private file uploads
- **Feedback** — structured, private, per student
- **About** — preview of the teacher introduction students see

Deliberately removed after real use: schedule tab, next-lesson boxes, reschedule requests and the self-study tab. A small practice does not need a calendar system — it needs the few things students actually open every week, done privately and well.

## How it works

```text
Student / teacher browser
        │  React + Vite single-page app (Vercel)
        ▼
Supabase
  ├─ Auth (anonymous student sessions + teacher email magic link)
  ├─ Postgres with Row Level Security on every table
  ├─ Private storage bucket (signed URLs, per-student / per-form-level folders)
  └─ Edge Function + database webhook → Resend email on homework submission
```

- **Username-as-key login.** The teacher creates the username; knowing it is what opens the record, so usernames are hard to guess (e.g. `amy.chan.7k2`), given privately, and can be reset by the teacher to sign out all devices. This trades password friction — the number-one reason students never log in — for a secret only the student and teacher share.
- **RLS as the privacy boundary.** Every table has policies keyed to the signed-in student's record and form level. Group notes check the student's exact form level (S4/S5/S6) in both the database and file-storage policies.
- **Near-zero running cost.** Free tiers of Vercel, Supabase and Resend comfortably serve a practice of around ten students, so the portal costs the tutor nothing to keep online.
- **Phone-first.** Responsive layout, large tap targets and a language switcher, because students open it on their phones between lessons.

## Contribution to the DSE English tutorial sector

Most DSE English tutoring in Hong Kong is delivered by solo tutors and small centres who cannot justify enterprise LMS pricing, yet their students deserve the same continuity as a big school: feedback they can revisit before the exam, notes organised by paper and form level, homework with a clear submission trail, and a visible countdown to the real 2027 paper dates.

This project shows that a single tutor can now ship that experience in a day with modern free-tier tools — and, just as importantly, shows the design decisions that matter in this sector:

1. **Privacy before features.** Minors' feedback and progress are sensitive. RLS-enforced isolation and a dummy-student privacy test should be the starting point, not an afterthought.
2. **Remove friction, keep control.** Pre-registered usernames remove sign-up drop-off while the teacher keeps full control of who gets in.
3. **Design for the local classroom.** Simplified/Traditional Chinese + English, form-level audiences, 今次 lesson summaries and paper-by-paper countdowns reflect how DSE teaching actually works.
4. **Subtract ruthlessly.** Features that duplicated chat apps (scheduling, reschedule requests) were deleted after real use, keeping the portal focused on learning records.

Other tutors are welcome to fork this, adapt the branding and countdown dates, and run their own portal for their own students.

## Tech stack

- React + TypeScript + Vite
- Supabase (Auth, Postgres + RLS, Storage, Edge Functions)
- Vercel hosting
- Resend for homework-submission email notifications

## Run it yourself

You need your own Supabase and Vercel accounts. Never commit `.env.local` or share your Supabase `service_role`/secret key or database password — the frontend only uses the project URL and publishable key.

```bash
npm install
cp .env.example .env.local   # fill in your Supabase URL + publishable key
npm run dev
```

1. Create a Supabase project and run `supabase/schema.sql`, then every file in `supabase/migration-*.sql`, in the SQL Editor. All of them are required: the portal reads countdown dates from `portal_settings` and note audiences from `resources.audience`.
2. Add your teacher email to `public.teacher_emails` before first sign-in.
3. In Supabase Auth: enable anonymous sign-ins and email magic links, disable third-party providers, set Site URL / redirect URLs to your deployed domain.
4. Deploy to Vercel as a Vite project (`npm run build`, output `dist`) with `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_PORTAL_NAME` environment variables.
5. Optional: deploy `supabase/functions/notify-teacher` and add a database webhook on `homework_submissions` (INSERT/UPDATE) with a `RESEND_API_KEY` secret for email notifications.
6. Privacy-test with two dummy students (different form levels) before inviting real students.

## Privacy and safety notes

- Collect only the student information you need; do not store HKID numbers or unnecessary identifiers.
- Usernames are effectively passwords: make them hard to guess, share them privately (never in a group chat), and reset access if one leaks.
- Use unique meeting links per student with waiting rooms/passcodes where possible; a student can copy their own link.
- Uploaded files live in a private bucket and open through temporary signed URLs. If a note's audience changes after upload, re-upload the file so its storage path matches.
- Consider parent/guardian consent and a retention policy if students are minors.

## Project structure

```text
src/App.tsx                       Teacher and student interface
src/i18n.tsx / src/i18n-data.ts   简体 / 繁體 / English language switcher
src/lib/supabase.ts               Supabase browser client
src/types.ts                      Database record types
src/styles.css                    Responsive sea-coloured theme
supabase/schema.sql               Tables, roles, RLS policies, private storage
supabase/migration-*.sql          Username login, daily pages, homework,
                                  countdown settings, note audiences
supabase/functions/notify-teacher  Homework-submission email notifications
```
