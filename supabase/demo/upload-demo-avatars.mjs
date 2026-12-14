#!/usr/bin/env node
// Demo avatarlarını R2'ye yükleyip profillere bağlar.
// Şifre gerektirmez: yönetici magic-link ile her demo hesabı için oturum üretir.
//
// Kullanım:
//   SUPABASE_ACCESS_TOKEN=... node upload-demo-avatars.mjs [--dry]
//   (token yoksa ~/.supabase/access-token okunur)

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const REF = 'jcgrzizdcnelaitenczl';
const SUPABASE_URL = `https://${REF}.supabase.co`;
const MEDIA_API_URL = process.env.MEDIA_API_URL ?? 'https://tire.litxtech.com';
const AVATAR_DIR = path.join(import.meta.dirname, 'avatars');
const EMAIL_LOCAL = 'sigo.demo';
const EMAIL_DOMAIN = 'litxtech.com';
const dry = process.argv.includes('--dry');

async function accessToken() {
  if (process.env.SUPABASE_ACCESS_TOKEN) return process.env.SUPABASE_ACCESS_TOKEN.trim();
  const file = path.join(os.homedir(), '.supabase', 'access-token');
  return (await readFile(file, 'utf8')).trim();
}

async function main() {
  const pat = await accessToken();
  const keysRes = await fetch(`https://api.supabase.com/v1/projects/${REF}/api-keys?reveal=true`, {
    headers: { authorization: `Bearer ${pat}` },
  });
  if (!keysRes.ok) throw new Error(`api-keys ${keysRes.status}`);
  const keys = await keysRes.json();
  const serviceRole = keys.find((k) => k.name === 'service_role')?.api_key;
  const anon = keys.find((k) => k.name === 'anon')?.api_key;
  if (!serviceRole || !anon) throw new Error('service_role/anon anahtarı bulunamadı');

  const usersRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?page=1&per_page=1000`, {
    headers: { apikey: serviceRole, authorization: `Bearer ${serviceRole}` },
  });
  if (!usersRes.ok) throw new Error(`admin users ${usersRes.status}`);
  const { users } = await usersRes.json();
  const demos = users.filter((u) =>
    (u.email ?? '').toLowerCase().match(new RegExp(`^${EMAIL_LOCAL}\\.\\d+@${EMAIL_DOMAIN}$`))
  );
  if (demos.length === 0) throw new Error('demo hesap yok');
  console.log(`${demos.length} demo hesap bulundu`);

  for (const user of demos) {
    const username = user.user_metadata?.username ?? user.email;
    const avatarPath = path.join(AVATAR_DIR, `${username}.jpg`);
    let bytes;
    try {
      bytes = await readFile(avatarPath);
    } catch {
      console.log(`skip ${username}: ${avatarPath} yok`);
      continue;
    }
    if (dry) {
      console.log(`dry ${username} (${Math.round(bytes.length / 1024)} KB)`);
      continue;
    }

    const linkRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/generate_link`, {
      method: 'POST',
      headers: { apikey: serviceRole, authorization: `Bearer ${serviceRole}`, 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'magiclink', email: user.email }),
    });
    if (!linkRes.ok) throw new Error(`generate_link ${user.email} ${linkRes.status}`);
    const link = await linkRes.json();
    const hashedToken = link?.hashed_token ?? link?.properties?.hashed_token;
    if (!hashedToken) throw new Error(`hashed_token yok: ${user.email}`);

    const verifyRes = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
      method: 'POST',
      headers: { apikey: anon, 'content-type': 'application/json' },
      body: JSON.stringify({ token_hash: hashedToken, type: 'magiclink' }),
    });
    if (!verifyRes.ok) throw new Error(`verify ${user.email} ${verifyRes.status}`);
    const session = await verifyRes.json();
    const accessTokenValue = session?.access_token;
    if (!accessTokenValue) throw new Error(`access_token yok: ${user.email}`);

    const form = new FormData();
    form.append('file', new Blob([bytes], { type: 'image/jpeg' }), `${username}.jpg`);
    form.append('folder', `avatars/${user.id}`);
    const upRes = await fetch(`${MEDIA_API_URL}/upload`, {
      method: 'POST',
      headers: { authorization: `Bearer ${accessTokenValue}` },
      body: form,
    });
    const up = await upRes.json().catch(() => null);
    if (!upRes.ok) throw new Error(`upload ${username} ${upRes.status}: ${up?.error ?? 'unknown'}`);

    const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${user.id}`, {
      method: 'PATCH',
      headers: {
        apikey: serviceRole,
        authorization: `Bearer ${serviceRole}`,
        'content-type': 'application/json',
        prefer: 'return=minimal',
      },
      body: JSON.stringify({ avatar_url: up.url, avatar_key: up.key }),
    });
    if (!patchRes.ok) throw new Error(`profiles patch ${username} ${patchRes.status}`);

    console.log(`ok ${username} -> ${up.key}`);
  }
  console.log('bitti');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
