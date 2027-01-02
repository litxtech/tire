#!/usr/bin/env node
// Sigo çağrı botu hesabı oluşturucu (idempotent).
//
// Görevi: tek telefonla görüntülü görüşme testi için otomatik cevap veren
// bir demo hesap yaratmak. Bot, `call-bot.mjs` ile çalıştırılır.
//
// Yaptıkları:
//  1. Management API'den service_role/publishable anahtarlarını anlık alır
//     (diske yazmaz, ekrana basmaz).
//  2. `sigo.demo.09@litxtech.com` hesabını yaratır (varsa dokunmaz, şifresini
//     yenilemez).
//  3. Profili arama listesinde görünür/çevrimiçi hale getirir.
//  4. Bot kimlik bilgilerini `supabase/demo/.env.call-bot` dosyasına yazar
//     (gitignore kapsamında, depoya GİRMEZ).

import { readFile, writeFile, access } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const DEMO_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(DEMO_DIR, '..', '..');

const PROJECT_REF = 'jcgrzizdcnelaitenczl';
const MANAGEMENT_API = `https://api.supabase.com/v1/projects/${PROJECT_REF}`;

const BOT_EMAIL = 'sigo.demo.09@litxtech.com';
const BOT_USERNAME = 'video_bot_demo';
const BOT_BIRTH = '1998-01-15';
const BOT_COUNTRY = 'TR';
const BOT_LANGUAGE = 'es';
const BOT_PRICE = 20;

function loadEnvFile(file) {
  const out = {};
  for (const line of readFileSyncSafe(file).split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

function readFileSyncSafe(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

// `readFileSync` üstte import ediliyor.
const appEnv = loadEnvFile(path.join(REPO_ROOT, 'app', '.env'));
const SUPABASE_URL = appEnv.EXPO_PUBLIC_SUPABASE_URL;
const MEDIA_API_URL = appEnv.EXPO_PUBLIC_MEDIA_API_URL ?? 'https://tire.litxtech.com';

if (!SUPABASE_URL) {
  console.error('app/.env içinde EXPO_PUBLIC_SUPABASE_URL bulunamadı');
  process.exit(1);
}

async function main() {
  // 1) Management API erişim token'ı (yerel diskte, hiçbir yere kopyalanmaz)
  const tokenPath = path.join(process.env.USERPROFILE ?? '', '.supabase', 'access-token');
  let accessToken;
  try {
    accessToken = (await readFile(tokenPath, 'utf8')).trim();
  } catch {
    console.error(`Supabase erişim token'ı bulunamadı: ${tokenPath}`);
    process.exit(1);
  }

  // 2) Anahtarları anlık getir
  const keysRes = await fetch(`${MANAGEMENT_API}/api-keys?reveal=true`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!keysRes.ok) {
    console.error(`api-keys alınamadı: ${keysRes.status}`);
    process.exit(1);
  }
  const keys = await keysRes.json();
  const serviceRole = keys.find((k) => k.name === 'service_role')?.api_key;
  const publishable = keys.find((k) => k.type === 'publishable')?.api_key;
  if (!serviceRole || !publishable) {
    console.error('service_role/publishable anahtarları bulunamadı');
    process.exit(1);
  }

  const adminHeaders = {
    apikey: serviceRole,
    authorization: `Bearer ${serviceRole}`,
    'content-type': 'application/json',
  };

  // 3) Mevcut bot hesabını ara
  const listRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?per_page=1000`, {
    headers: adminHeaders,
  });
  if (!listRes.ok) {
    console.error(`kullanıcı listesi alınamadı: ${listRes.status}`);
    process.exit(1);
  }
  const { users } = await listRes.json();
  const existing = users.find((u) => (u.email ?? '').toLowerCase() === BOT_EMAIL.toLowerCase());

  let botPassword = null;
  const envPath = path.join(DEMO_DIR, '.env.call-bot');
  let envData = {};
  try {
    await access(envPath);
    envData = loadEnvFile(envPath);
    if (envData.BOT_PASSWORD && existing) botPassword = envData.BOT_PASSWORD;
  } catch {
    // dosya yok — oluşturulacak
  }

  let userId;
  let created = false;
  if (!existing) {
    botPassword = randomBytes(18).toString('base64url');
    const createRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        email: BOT_EMAIL,
        password: botPassword,
        email_confirm: true,
        user_metadata: {
          username: BOT_USERNAME,
          birth_date: BOT_BIRTH,
          country_code: BOT_COUNTRY,
          language: BOT_LANGUAGE,
        },
      }),
    });
    const createdBody = await createRes.json().catch(() => null);
    if (!createRes.ok) {
      console.error(`bot hesabı oluşturulamadı: ${createRes.status} ${JSON.stringify(createdBody)}`);
      process.exit(1);
    }
    userId = createdBody.id;
    created = true;
  } else {
    userId = existing.id;
    if (!botPassword) {
      console.error(
        `${BOT_EMAIL} zaten var ama .env.call-bot içinde şifresi yok. ` +
          `Şifre yalnızca hesap yaratılırken üretilir; botu kullanmak için hesabı silip yeniden çalıştırın ` +
          `(veya şifreyi elle .env.call-bot içine BOT_PASSWORD=... olarak yazın).`
      );
      process.exit(1);
    }
  }

  // 4) Profil + varlık (presence)
  const patch = async (table, query, body) => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${query}`, {
      method: 'PATCH',
      headers: { ...adminHeaders, prefer: 'return=minimal' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`PATCH ${table} -> ${res.status}`);
  };

  await patch('profiles', `?id=eq.${userId}`, {
    first_name: 'Test',
    last_name: 'Bot',
    bio: 'Görüntülü görüşme testi için otomatik yanıt veren demo hesap',
    country_code: BOT_COUNTRY,
    // calls.women_only_callees açıkken erkek profiller aranamaz (callee_unavailable);
    // test botunun aranabilmesi için kadın profille tohumlanır.
    gender: 'female',
    price_per_minute: BOT_PRICE,
    discoverable: true,
  });
  await patch('profiles_private', `?user_id=eq.${userId}`, {
    language: BOT_LANGUAGE,
    show_last_seen: true,
  });

  const presenceRes = await fetch(
    `${SUPABASE_URL}/rest/v1/user_presence?on_conflict=user_id`,
    {
      method: 'POST',
      headers: { ...adminHeaders, prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ user_id: userId, last_seen_at: new Date().toISOString() }]),
    }
  );
  if (!presenceRes.ok) throw new Error(`presence -> ${presenceRes.status}`);

  // 5) Bot ortam dosyasını yaz (depoya girmez)
  await writeFile(
    envPath,
    [
      `SUPABASE_URL=${SUPABASE_URL}`,
      `PUBLISHABLE=${publishable}`,
      `MEDIA_API_URL=${MEDIA_API_URL}`,
      `BOT_EMAIL=${BOT_EMAIL}`,
      `BOT_PASSWORD=${botPassword}`,
      '',
    ].join('\n'),
    { mode: 0o600 }
  );

  console.log(
    `${created ? 'oluşturuldu' : 'mevcut'} ${BOT_USERNAME} (${BOT_EMAIL}) — fiyat ${BOT_PRICE} coin/dk, keşfette çevrimiçi`
  );
  console.log(`bot kimlik bilgileri: ${path.relative(REPO_ROOT, envPath)} (gitignore'da, depoya girmez)`);
  console.log('sıradaki adım: node supabase/demo/call-bot.mjs');
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
