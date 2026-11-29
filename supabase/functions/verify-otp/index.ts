// supabase/functions/verify-otp/index.ts
// @ts-ignore Deno resolves this URL import at runtime.
import { create as createJwt } from "https://deno.land/x/djwt@v3.0.2/mod.ts";
// @ts-ignore Deno resolves this URL import at runtime.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

async function hashCode(code: string, pepper: string) {
  const data = new TextEncoder().encode(`${pepper}:${code}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Create Firebase custom token (JWT signed with service account) */
async function createFirebaseCustomToken(
  serviceAccount: {
    client_email: string;
    private_key: string;
    project_id: string;
  },
  uid: string,
) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: serviceAccount.client_email,
    sub: serviceAccount.client_email,
    aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
    iat: now,
    exp: now + 3600,
    uid,
  };

  const pem = serviceAccount.private_key.replace(/\\n/g, "\n");
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(pem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );

  return await createJwt({ alg: "RS256", typ: "JWT" }, payload, key);
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s/g, "");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const { email, code } = await req.json();
    const normalized = String(email || "")
      .trim()
      .toLowerCase();
    const otp = String(code || "").trim();

    if (!normalized || !/^\d{6}$/.test(otp)) {
      return json({ error: "Email and 6-digit code required" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: row, error } = await supabase
      .from("email_otps")
      .select("*")
      .eq("email", normalized)
      .maybeSingle();

    if (error || !row) {
      return json({ error: "Invalid or expired code" }, 400);
    }

    if (row.attempts >= 5) {
      return json({ error: "Too many attempts. Request a new code." }, 429);
    }

    if (new Date(row.expires_at).getTime() < Date.now()) {
      return json({ error: "Code expired. Request a new one." }, 400);
    }

    const pepper = Deno.env.get("OTP_PEPPER") || "dev-pepper";
    const codeHash = await hashCode(otp, pepper);

    if (codeHash !== row.code_hash) {
      await supabase
        .from("email_otps")
        .update({ attempts: row.attempts + 1 })
        .eq("email", normalized);
      return json({ error: "Invalid code" }, 400);
    }

    // Consume OTP
    await supabase.from("email_otps").delete().eq("email", normalized);

    // Stable uid from email (or look up existing Firebase user via Admin REST if you prefer)
    const uid = await emailToUid(normalized);

    const saRaw = Deno.env.get("FIREBASE_SERVICE_ACCOUNT");
    if (!saRaw) return json({ error: "Auth not configured" }, 500);
    const sa = JSON.parse(saRaw);

    const token = await createFirebaseCustomToken(sa, uid);

    return json({ token, uid, email: normalized });
  } catch (e) {
    console.error(e);
    return json({ error: "Server error" }, 500);
  }
});

/** Deterministic uid so the same email maps to the same Firebase user */
async function emailToUid(email: string): Promise<string> {
  const data = new TextEncoder().encode(`organise-email:${email}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  const hex = [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `em_${hex.slice(0, 28)}`;
}
