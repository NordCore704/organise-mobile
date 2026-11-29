import { signInWithCustomToken } from 'firebase/auth';
import { auth } from '../config/firebase';
import { ensureUserProfile } from './auth';


const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL;


const PUBLISHABLE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

async function postFunction(path: string, body: object) {
  if (!PUBLISHABLE_KEY) {
    throw new Error('Supabase publishable key is not configured');
  }

  const res = await fetch(`${SUPABASE_URL}/functions/v1/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: PUBLISHABLE_KEY,
      
    },
    body: JSON.stringify(body),
  });

  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    /* non-JSON */
  }

  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data;
}

/** Send 6-digit code to email */
export async function requestEmailOtp(email: string) {
  return postFunction('request-otp', {
    email: email.trim().toLowerCase(),
  });
}


export async function verifyEmailOtpCode(email: string, code: string) {
  return postFunction('verify-otp', {
    email: email.trim().toLowerCase(),
    code: code.trim(),
  });
}