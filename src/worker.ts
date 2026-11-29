// Cloudflare Worker in front of the static site.
//
// Almost every request is handed straight to the built site (env.ASSETS).
// The exception is /ee/*: a stand-in for Adobe's Edge Network, so the Web SDK
// can run for real on this site without an Adobe account. It accepts the same
// requests Adobe's edge would, returns a minimal valid response (including a
// fake ECID so the SDK's identity step completes), and sends nothing to Adobe.

interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  // Contact form (see handleContact below)
  CONTACT_EMAIL?: { send: (msg: Record<string, unknown>) => Promise<unknown> };
  CONTACT_TO?: string;   // secret: where messages are delivered (a verified address)
  CONTACT_FROM?: string; // optional: sender address on this domain
}

const ORG_COOKIE = (orgId: string) => `kndctr_${orgId.replace('@', '_')}_identity`;

function fakeEcid(): string {
  // 38 digits, the same shape as a real Experience Cloud ID
  let s = '';
  for (let i = 0; i < 38; i++) s += Math.floor(Math.random() * 10);
  return s;
}

// The identity cookie is encoded in the format the Web SDK expects: URL-safe base64 of a small protobuf
// message (field 1, length-delimited) that holds the ECID. The Web SDK decodes it (alloy "getEcidFromCookie").
// If it can't, the SDK thinks the visitor has no identity yet and fetches an ECID before EVERY event,
// which also stops it from using sendBeacon (so a click that leaves the page loses its hit).
function encodeIdentityCookie(ecid: string): string {
  const bytes = new TextEncoder().encode(ecid);
  const msg = new Uint8Array(2 + bytes.length); // ECIDs are 38 characters, so the length fits in one byte
  msg[0] = 0x0a; msg[1] = bytes.length; msg.set(bytes, 2);
  return btoa(String.fromCharCode(...msg)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeIdentityCookie(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const bin = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
    if (bin.charCodeAt(0) !== 0x0a) return undefined;
    return bin.slice(2, 2 + bin.charCodeAt(1));
  } catch { return undefined; }
}

function readCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.get('cookie') ?? '';
  const hit = raw.split(/;\s*/).find((c) => c.startsWith(name + '='));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : undefined;
}

async function mockEdge(req: Request, url: URL): Promise<Response> {
  const cors = {
    'access-control-allow-origin': req.headers.get('origin') ?? '*',
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'POST, GET, OPTIONS',
    'x-lab-mock-edge': 'true',
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

  // sendBeacon-style /collect calls expect no body.
  if (url.pathname.includes('/collect')) return new Response(null, { status: 204, headers: cors });

  let body: any = {};
  try { body = await req.json(); } catch { /* empty or non-JSON body */ }

  const orgId: string = body?.meta?.configOverrides?.orgId
    ?? url.searchParams.get('orgId') ?? 'MARKDLAB000000000000000@AdobeOrg';
  const cookieName = ORG_COOKIE(orgId);
  // Reuse the visitor's fake ECID if the SDK already stored one, else mint one
  const existing = readCookie(req, cookieName);
  const ecid = decodeIdentityCookie(existing) ?? fakeEcid();

  const response = {
    requestId: url.searchParams.get('requestId') ?? crypto.randomUUID(),
    handle: [
      {
        type: 'state:store',
        payload: [{ key: cookieName, value: encodeIdentityCookie(ecid), maxAge: 34128000 }],
      },
      {
        type: 'identity:result',
        payload: [{ id: ecid, namespace: { code: 'ECID' } }],
      },
      {
        // Echo back what was received, so it can be read in DevTools > Network > Response
        type: 'lab:received',
        payload: (body?.events ?? []).map((e: any) => ({ eventType: e?.xdm?.eventType, xdm: e?.xdm, data: e?.data })),
      },
    ],
  };

  return new Response(JSON.stringify(response), {
    status: 200,
    headers: { 'content-type': 'application/json', ...cors },
  });
}

// ---------------------------------------------------------------------------
// Contact form: POST /api/contact
//
// The visitor's message is emailed to CONTACT_TO, a secret set in the
// Cloudflare dashboard, so the owner's address never appears in the site or
// the repository. Nothing is stored: the message exists only in that email.
// Spam checks: a hidden honeypot field, a minimum time on page, and size limits.
// ---------------------------------------------------------------------------
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);

async function handleContact(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false, error: 'Use POST.' }, 405);

  let f: Record<string, unknown> = {};
  try { f = await req.json(); } catch { return json({ ok: false, error: 'The form data could not be read.' }, 400); }

  // Messages come back in the language of the page that sent the form.
  const fr = f.lang === 'fr';
  const msg = (en: string, frText: string) => (fr ? frText : en);

  // Bots fill the hidden field or submit instantly; pretend success so they move on.
  const elapsed = Date.now() - Number(f.startedAt ?? 0);
  if (String(f.website ?? '') !== '' || !(elapsed > 3000)) return json({ ok: true });

  const name = clean(f.name, 100);
  const email = clean(f.email, 200);
  const topic = clean(f.topic, 60) || 'General';
  const message = String(f.message ?? '').trim().slice(0, 5000);

  if (!name) return json({ ok: false, field: 'name', error: msg('Add your name.', 'Indiquez votre nom.') }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, field: 'email', error: msg('Add an email address I can reply to.', 'Indiquez une adresse courriel à laquelle je peux répondre.') }, 400);
  if (message.length < 10) return json({ ok: false, field: 'message', error: msg('Add a message of at least a sentence.', 'Écrivez un message d’au moins une phrase.') }, 400);

  if (!env.CONTACT_EMAIL || !env.CONTACT_TO) {
    return json({ ok: false, error: msg('The contact form isn\'t switched on yet. Please try again later.', 'Le formulaire de contact n’est pas encore activé. Réessayez plus tard.') }, 503);
  }

  const host = new URL(req.url).hostname.replace(/^www\./, '');
  try {
    await env.CONTACT_EMAIL.send({
      to: env.CONTACT_TO,
      from: { email: env.CONTACT_FROM || `contact@${host}`, name: `${host} contact form` },
      replyTo: { email, name },
      subject: `[${host}] ${topic}: message from ${name}`,
      text: `From: ${name} <${email}>\nTopic: ${topic}\nLanguage: ${fr ? 'French' : 'English'}\n\n${message}\n\n--\nSent from the contact form on ${host}. Reply to this email to answer ${name} directly.`,
    });
  } catch (e: any) {
    console.error('contact send failed', e?.code, e?.message);
    return json({ ok: false, error: msg('The message couldn\'t be sent right now. Please try again in a few minutes.', 'Le message n’a pas pu être envoyé. Réessayez dans quelques minutes.') }, 502);
  }
  return json({ ok: true });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/ee/')) return mockEdge(req, url);
    if (url.pathname === '/api/contact') return handleContact(req, env);
    return env.ASSETS.fetch(req);
  },
};
