// Supabase Edge Function: emails Kristine when a reschedule request or
// homework submission is created/updated. Triggered by Database Webhooks
// on reschedule_requests and homework_submissions (INSERT + UPDATE).
// Secrets needed: RESEND_API_KEY. Optional: NOTIFY_EMAIL.
Deno.serve(async (req) => {
  const payload = await req.json().catch(() => ({}));
  const table = payload.table as string;
  const record = payload.record ?? {};
  const type = payload.type as string;
  const to = Deno.env.get('NOTIFY_EMAIL') ?? 'teacher@example.com';
  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) return new Response('Missing RESEND_API_KEY', { status: 500 });

  let subject = 'Kristine DSE English portal notification';
  let text = 'Something new happened in your student portal.';
  if (table === 'reschedule_requests') {
    subject = '★ New reschedule request';
    text = `A student requested to reschedule a lesson.\nProposed new time: ${record.proposed_start ?? ''}\nReason: ${record.reason ?? '(none)'}\n\nOpen your portal to approve or decline: https://kristine-dse-english.vercel.app`;
  } else if (table === 'homework_submissions') {
    subject = type === 'INSERT' ? '★ New homework submission' : '★ Homework resubmitted';
    text = `A student ${type === 'INSERT' ? 'submitted' : 'resubmitted'} homework.\n\nOpen your portal to read and comment: https://kristine-dse-english.vercel.app`;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'Kristine DSE English <onboarding@resend.dev>', to: [to], subject, text }),
  });
  return new Response(await res.text(), { status: res.status });
});
