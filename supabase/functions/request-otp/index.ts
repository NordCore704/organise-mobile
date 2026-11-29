// supabase/functions/request-otp/index.ts
// @ts-ignore Deno resolves this URL import at runtime.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function hashCode(code: string, pepper: string) {
  const data = new TextEncoder().encode(`${pepper}:${code}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const { email } = await req.json();
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized || !normalized.includes('@')) {
      return json({ error: 'Valid email required' }, 400);
    }

    const code = String(Math.floor(100000 + Math.random() * 900000)); // 6 digits
    const pepper = Deno.env.get('OTP_PEPPER') || 'dev-pepper';
    const codeHash = await hashCode(code, pepper);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 min

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { error: dbError } = await supabase.from('email_otps').upsert({
      email: normalized,
      code_hash: codeHash,
      expires_at: expiresAt,
      attempts: 0,
      created_at: new Date().toISOString(),
    });

    if (dbError) {
      console.error(dbError);
      return json({ error: 'Could not store OTP' }, 500);
    }

    const resendKey = Deno.env.get('RESEND_API_KEY');
    const from = Deno.env.get('RESEND_FROM') || 'onboarding@resend.dev';

    if (!resendKey) {
      return json({ error: 'Email not configured' }, 500);
    }

    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [normalized],
        subject: 'Your Organise sign-in code',
        text: `Your sign-in code is ${code}. It expires in 10 minutes.`,
      }),
    });

    if (!mailRes.ok) {
      const t = await mailRes.text();
      console.error('Resend error', t);
      return json({ error: 'Could not send email' }, 500);
    }

    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: 'Server error' }, 500);
  }
});