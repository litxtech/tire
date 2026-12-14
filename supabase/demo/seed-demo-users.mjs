#!/usr/bin/env node
// Sigo demo kullanıcıları: ekleme / dokunma / kaldırma.
//
// Kullanım:
//   SUPABASE_URL=... SERVICE_ROLE=... PUBLISHABLE=... DEMO_PASSWORD=... \
//   MEDIA_API_URL=https://tire.litxtech.com AVATAR_DIR=<dir> \
//   node seed-demo-users.mjs [--touch | --clean]
//
// --touch: presence zaman damgalarını tazeler (çevrimiçi rozetleri için).
// --clean: sigo.demo. ile başlayan e-posta adresindeki tüm demo hesapları siler.

import { readFile } from 'node:fs/promises';
import path from 'node:path';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE = process.env.SERVICE_ROLE;
const PUBLISHABLE = process.env.PUBLISHABLE;
const DEMO_PASSWORD = process.env.DEMO_PASSWORD;
const MEDIA_API_URL = process.env.MEDIA_API_URL ?? 'https://tire.litxtech.com';
const AVATAR_DIR = process.env.AVATAR_DIR;

if (!SUPABASE_URL || !SERVICE_ROLE) {
  console.error('SUPABASE_URL ve SERVICE_ROLE gerekli');
  process.exit(1);
}

const EMAIL_DOMAIN = 'litxtech.com';
const EMAIL_LOCAL = 'sigo.demo';

const DEMO_USERS = [
  { username: 'valentina_rodriguez', first: 'Valentina', last: 'Rodríguez', country: 'VE', gender: 'female', birth: '1998-04-12', language: 'es', price: 45, bio: 'Caracas, playa, música y buena conversación 🌅' },
  { username: 'santiago_gomez', first: 'Santiago', last: 'Gómez', country: 'CO', gender: 'male', birth: '1996-09-03', language: 'es', price: 30, bio: 'Medellín — gym, fútbol y un buen tinto ☕' },
  { username: 'camila_torres', first: 'Camila', last: 'Torres', country: 'CO', gender: 'female', birth: '1999-02-21', language: 'es', price: 50, bio: 'Bogotá ✈️ diseño, libros y cafés largos' },
  { username: 'alejandro_rios', first: 'Alejandro', last: 'Ríos', country: 'VE', gender: 'male', birth: '1994-06-30', language: 'es', price: 25, bio: 'Maracaibo — atardeceres, guitarra y fotos 📷' },
  { username: 'isabella_mendoza', first: 'Isabella', last: 'Mendoza', country: 'VE', gender: 'female', birth: '2000-11-08', language: 'es', price: 60, bio: 'Valencia 💃 baile, gym y viajes' },
  { username: 'andres_molina', first: 'Andrés', last: 'Molina', country: 'CO', gender: 'male', birth: '2002-01-17', language: 'es', price: 20, bio: 'Cali — salsa, cine y amigos 🎶' },
  { username: 'luisa_fernandez', first: 'Luisa', last: 'Fernández', country: 'CO', gender: 'female', birth: '1997-08-25', language: 'es', price: 55, bio: 'Cartagena de Indias 🌊 mar, sol y ceviche' },
  { username: 'diego_hernandez', first: 'Diego', last: 'Hernández', country: 'VE', gender: 'male', birth: '1995-03-12', language: 'es', price: 40, bio: 'Caracas — running, cine y asado los domingos 🎬' },
];

const emailFor = (i) => `${EMAIL_LOCAL}.${String(i + 1).padStart(2, '0')}@${EMAIL_DOMAIN}`;

async function supabaseFetch(p, { method = 'GET', body, headers = {}, key = SERVICE_ROLE } = {}) {
  const res = await fetch(`${SUPABASE_URL}${p}`, {
    method,
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = data?.msg ?? data?.message ?? data?.error_description ?? data?.error ?? text;
    const err = new Error(`${method} ${p} -> ${res.status}: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function listAuthUsers() {
  const all = [];
  for (let page = 1; page <= 50; page += 1) {
    const rows = await supabaseFetch(`/auth/v1/admin/users?page=${page}&per_page=1000`);
    const users = rows?.users ?? [];
    all.push(...users);
    if (users.length < 1000) break;
  }
  return all;
}

async function ensureAuthUser(existing, email, meta) {
  const found = existing.find((u) => (u.email ?? '').toLowerCase() === email.toLowerCase());
  if (found) return { user: found, created: false };
  const user = await supabaseFetch('/auth/v1/admin/users', {
    method: 'POST',
    body: {
      email,
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: meta,
    },
  });
  return { user, created: true };
}

async function signIn(email) {
  return supabaseFetch('/auth/v1/token?grant_type=password', {
    method: 'POST',
    key: PUBLISHABLE,
    body: { email, password: DEMO_PASSWORD },
  });
}

async function uploadAvatar(userId, filePath) {
  const bytes = await readFile(filePath);
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: 'image/jpeg' }), path.basename(filePath));
  form.append('folder', `avatars/${userId}`);
  const { access_token } = await signIn(demoEmailByUser.get(userId));
  const res = await fetch(`${MEDIA_API_URL}/upload`, {
    method: 'POST',
    headers: { authorization: `Bearer ${access_token}` },
    body: form,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`avatar upload ${res.status}: ${data?.error ?? 'unknown'}`);
  return data;
}

async function patch(table, query, body, prefer = 'return=minimal') {
  return supabaseFetch(`/rest/v1/${table}${query}`, {
    method: 'PATCH',
    headers: { prefer },
    body,
  });
}

const demoEmailByUser = new Map();

async function seed() {
  if (!DEMO_PASSWORD) throw new Error('DEMO_PASSWORD gerekli (--clean için gerekmez)');
  const existing = await listAuthUsers();
  const result = [];

  for (const [i, u] of DEMO_USERS.entries()) {
    const email = emailFor(i);
    const { user, created } = await ensureAuthUser(existing, email, {
      username: u.username,
      birth_date: u.birth,
      country_code: u.country,
      language: u.language,
    });
    demoEmailByUser.set(user.id, email);

    await patch('profiles', `?id=eq.${user.id}`, {
      first_name: u.first,
      last_name: u.last,
      bio: u.bio,
      country_code: u.country,
      gender: u.gender,
      price_per_minute: u.price,
      discoverable: true,
    });
    await patch('profiles_private', `?user_id=eq.${user.id}`, {
      language: u.language,
      show_last_seen: true,
    });

    let avatar = null;
    if (AVATAR_DIR) {
      try {
        const filePath = path.join(AVATAR_DIR, `${u.username}.jpg`);
        const up = await uploadAvatar(user.id, filePath);
        await patch('profiles', `?id=eq.${user.id}`, { avatar_url: up.url, avatar_key: up.key });
        avatar = up.url;
      } catch (e) {
        console.warn(`avatar skipped for ${u.username}: ${e.message}`);
      }
    }

    result.push({ email, id: user.id, username: u.username, created, avatar: Boolean(avatar) });
  }

  await touchPresence(result.map((r) => r.id));
  return result;
}

async function touchPresence(ids) {
  const rows = ids.map((id) => ({ user_id: id, last_seen_at: new Date().toISOString() }));
  await supabaseFetch('/rest/v1/user_presence?on_conflict=user_id', {
    method: 'POST',
    headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
    body: rows,
  });
}

async function clean() {
  const users = await listAuthUsers();
  const demo = users.filter((u) => (u.email ?? '').toLowerCase().startsWith(`${EMAIL_LOCAL}.`) && (u.email ?? '').toLowerCase().endsWith(`@${EMAIL_DOMAIN}`));
  for (const u of demo) {
    await supabaseFetch(`/auth/v1/admin/users/${u.id}`, { method: 'DELETE' });
    console.log(`deleted ${u.email}`);
  }
  console.log(`toplam ${demo.length} demo hesabı silindi`);
}

async function verify() {
  if (!DEMO_PASSWORD) throw new Error('verify için DEMO_PASSWORD gerekli');
  const email = emailFor(0);
  const { access_token } = await signIn(email);
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/discover_users`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE, authorization: `Bearer ${access_token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_limit: 50 }),
  });
  const rows = await res.json();
  if (!res.ok) throw new Error(`discover_users ${res.status}: ${JSON.stringify(rows)}`);
  console.log(`verify: ${email} keşfet listesinde ${rows.length} kişi görüyor`);
  for (const r of rows) console.log(` - ${r.username} ${r.country_code} ${r.price_per_minute}coin online=${r.is_online} avatar=${r.avatar_url ? 'yes' : 'no'}`);
}

const mode = process.argv.includes('--clean')
  ? 'clean'
  : process.argv.includes('--touch')
    ? 'touch'
    : process.argv.includes('--watch')
      ? 'watch'
      : 'seed';

async function demoIds() {
  const users = await listAuthUsers();
  return users
    .filter((u) => (u.email ?? '').toLowerCase().startsWith(`${EMAIL_LOCAL}.`))
    .map((u) => u.id);
}

try {
  if (mode === 'clean') {
    await clean();
  } else if (mode === 'touch') {
    const ids = await demoIds();
    await touchPresence(ids);
    console.log(`presence tazelendi: ${ids.length} hesap`);
  } else if (mode === 'watch') {
    for (;;) {
      const ids = await demoIds();
      await touchPresence(ids);
      console.log(`presence tazelendi: ${ids.length} hesap (${new Date().toLocaleTimeString()})`);
      await new Promise((r) => setTimeout(r, 60_000));
    }
  } else {
    const rows = await seed();
    for (const r of rows) console.log(`${r.created ? 'created' : 'exists '} ${r.username.padEnd(14)} ${r.email} avatar=${r.avatar}`);
    await verify();
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
