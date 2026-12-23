# Kristine's DSE English Student Portal ★

Hi, I'm Kristine. I tutor DSE English in Hong Kong, with fewer than 10 students. This is the little system I made for them after my exams, mostly because I got tired of how scattered everything was.

**Live site (login required):** https://kristine-dse-english.vercel.app

## Why I made this

Having few students did not make things easy to manage. One student sent homework photos on WeChat, another sent a PDF on WhatsApp, another emailed me a Google Drive link. My feedback ended up buried in different chat threads, files kept piling up, and every so often a student told me they could not find their old homework or notes, so I had to dig it out and send it again.

The obvious fixes did not feel right either. A shared folder or a group chat means everyone can see everyone else's feedback, and feedback is quite private.

So I made one link, with one account per student:

- I pre-register each student with a hard-to-guess username. They type their name and that username, no password, no email, no Google login, and they open only their own records, on any device.
- The privacy is enforced in the database with Supabase Row Level Security, not just hidden in the interface. A student cannot read another student's notes, feedback, meeting link or homework, even by guessing IDs or changing URLs. I tested this with two dummy students before inviting any real ones, and their records really were invisible to each other.

## What students see

- **Home**: their personal meeting link with a Join lesson button, a 2027 DSE countdown (Speaking, plus Paper 1 / Paper 2 / Paper 3 under Written Exams), latest feedback and latest notes
- **今次 (This lesson)**: what we learned this lesson （今次學習內容）, my summary （今次總結） and a to-do checklist they can tick off and add to
- **Homework**: assignments with due dates. They submit writing, a link or a file, can resubmit to update it, and see my comment and reviewed status
- **My notes**: searchable notes, shown only to the right people (everyone, S4/S5/S6 only, or specific students I select)
- **My feedback**: their private feedback history, with score, strengths, corrections, next targets and marked work
- **About**: a short introduction about me, my background, results, teaching approach and lesson arrangements. No prices listed
- **Three languages**: 简体中文 / 繁體中文 / English switcher at the bottom right, remembered per device. I teach in Simplified Chinese, but not everyone reads it, so students can pick

## What I see as the teacher

- **Overview**: student counts and the 2027 DSE countdown dates, which I can edit (Speaking and each paper separately)
- **Students**: pre-registered usernames, form level, target grade (for my own use only, never shown to students), personal meeting link, private notes, filters by form level and target grade, access reset, and cleanup of unmatched accounts
- **今次 Daily**: each student's learning content, summary and to-dos for the lesson, with a student filter on the daily pages list
- **Homework**: assign to one student or everyone, review submissions, comment, mark reviewed. I get an email every time someone submits or resubmits, which is honestly the notification I care about most
- **Notes**: publish by audience (all / S4 / S5 / S6 / selected students, tick as many as needed), with links and private file uploads
- **Feedback**: structured and private, per student
- **About**: preview of the introduction students see

I also removed things after trying them: a schedule tab, next-lesson boxes, reschedule requests and a self-study tab. A small practice like mine does not need a calendar system. It needs the few things students actually open every week, done privately and properly.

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

A few choices worth explaining:

- **Username as the key.** I create the username, and knowing it is what opens the record, so usernames are hard to guess (like `amy.chan.7k2`), given out privately, and I can reset access to sign out all devices if one leaks. Passwords are the number one reason students never log in, so I traded that friction for a secret only the student and I share.
- **RLS as the privacy boundary.** Every table has policies tied to the signed-in student's record and form level. Group notes check the student's exact form level (S4/S5/S6) in both the database and the file storage rules.
- **Near-zero running cost.** The free tiers of Vercel, Supabase and Resend are more than enough for around ten students, so this costs me nothing to keep online.
- **Phone-first.** Students open it on their phones between lessons, so the layout, tap targets and language switcher are built for that.

## Why this might matter for other tutors

Most DSE English tutoring in Hong Kong is done by solo tutors and small centres. We cannot justify paying for a big learning management system, but our students still deserve the same continuity as a big school: feedback they can revisit before the exam, notes organised by paper and form level, homework with a clear submission trail, and a countdown to the real 2027 paper dates.

I am still learning, and this is a small project, but it shows a single tutor can now build that experience with free tools. The decisions I would pass on:

1. **Privacy before features.** Feedback and progress are sensitive, especially for minors. Database-enforced isolation and a dummy-student privacy test should come first, not as an afterthought.
2. **Remove friction, keep control.** Pre-registered usernames mean no sign-up drop-off, while I still control exactly who gets in.
3. **Build for the local classroom.** Simplified and Traditional Chinese plus English, form-level audiences, 今次 lesson summaries and paper-by-paper countdowns are just how DSE teaching works here.
4. **Delete ruthlessly.** Anything that duplicated a chat app got removed. The portal stays focused on learning records.

If you also tutor and this looks useful, feel free to fork it, change the branding and countdown dates, and run your own. Or come and chat with me about it.

## Tech stack

- React + TypeScript + Vite
- Supabase (Auth, Postgres + RLS, Storage, Edge Functions)
- Vercel hosting
- Resend for homework-submission email notifications

## Run it yourself

You need your own Supabase and Vercel accounts. Never commit `.env.local`, and never share your Supabase `service_role`/secret key or database password. The frontend only uses the project URL and publishable key.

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
6. Privacy-test with two dummy students (different form levels) before inviting real students. I did, and it caught the things I needed to check.

## Privacy and safety notes

- Collect only the student information you need. Do not store HKID numbers or unnecessary identifiers.
- Usernames are effectively passwords: make them hard to guess, share them privately (never in a group chat), and reset access if one leaks.
- Use unique meeting links per student, with waiting rooms or passcodes where possible. A student can copy their own link.
- Uploaded files live in a private bucket and open through temporary signed URLs. If a note's audience changes after upload, re-upload the file so its storage path matches.
- Consider parent or guardian consent and a retention policy if your students are minors.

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
