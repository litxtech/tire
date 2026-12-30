-- Tüm aktif kullanıcılara hesap dilinde duyuru bildirimi (uygulama içi + push):
-- hediye kazançları cüzdanlara eklendi, yeni hediyeler anında yansıyacak (ek güvenlik kaldırıldı),
-- cüzdan tasarımı tamamen yenilendi ve daha kolay anlaşılır oldu.
-- Eski sürüm uyumu: kind='system' + data.title/data.body (describe.ts system dalı) ve deep_link='/wallet'.
begin;

create temporary table _wallet_gift_broadcast_msgs (
  lang text primary key,
  title text not null,
  body text not null
) on commit drop;

insert into _wallet_gift_broadcast_msgs (lang, title, body) values
  ('tr',
   'Cüzdan yenilendi: hediye kazançları artık anında cüzdanda',
   'Hediye kazanan kullanıcıların kazançları cüzdanlarına eklendi. Bundan sonra aldığın hediyelerin kazancı anlık olarak cüzdanında görünecek; bu konudaki ek güvenlik kaldırıldı. Cüzdan tasarımı da tamamen yenilendi, artık çok daha kolay anlaşılıyor. Cüzdanını açıp inceleyebilirsin.'),
  ('en',
   'Wallet redesigned: gift earnings now appear instantly',
   'Earnings have been added to the wallets of users who received gifts. From now on, earnings from gifts you receive will appear in your wallet instantly — the extra security hold has been removed. The wallet design has also been completely renewed and is now much easier to understand. Open your wallet to see the new look.'),
  ('es',
   'Billetera renovada: las ganancias por regalos ya aparecen al instante',
   'Las ganancias por regalos se han añadido a la billetera de los usuarios que recibieron regalos. A partir de ahora, las ganancias por los regalos que recibas aparecerán al instante en tu billetera; se ha eliminado la retención de seguridad adicional. Además, el diseño de la billetera se ha renovado por completo y ahora es mucho más fácil de entender. Abre tu billetera para verla.'),
  ('ar',
   'تصميم محفظة جديد: أرباح الهدايا تظهر في محفظتك فورًا',
   'تمت إضافة أرباح الهدايا إلى محافظ المستخدمين الذين تلقوا هدايا. من الآن فصاعدًا، ستظهر أرباح الهدايا التي تتلقاها في محفظتك فورًا، حيث تمت إزالة فترة الأمان الإضافية. كما تم تجديد تصميم المحفظة بالكامل وأصبح أسهل بكثير في الفهم. افتح محفظتك للاطلاع على التصميم الجديد.'),
  ('fr',
   'Portefeuille repensé : les gains des cadeaux apparaissent instantanément',
   'Les gains des cadeaux ont été ajoutés au portefeuille des utilisateurs qui ont reçu des cadeaux. Désormais, les gains des cadeaux que vous recevez apparaîtront instantanément dans votre portefeuille ; la période de sécurité supplémentaire a été supprimée. Le design du portefeuille a également été entièrement renouvelé et est maintenant beaucoup plus clair. Ouvrez votre portefeuille pour découvrir le nouveau design.'),
  ('ru',
   'Кошелёк обновлён: доход от подарков теперь зачисляется мгновенно',
   'Доход от подарков добавлен в кошельки пользователей, получавших подарки. Теперь доход от полученных вами подарков будет появляться в кошельке мгновенно — дополнительная защитная задержка отменена. Дизайн кошелька также полностью обновлён и стал гораздо понятнее. Откройте кошелёк, чтобы увидеть новый дизайн.'),
  ('pt',
   'Carteira renovada: ganhos com presentes já aparecem na hora',
   'Os ganhos com presentes foram adicionados à carteira dos usuários que receberam presentes. A partir de agora, os ganhos dos presentes que você receber aparecerão instantaneamente na sua carteira; a retenção de segurança extra foi removida. O design da carteira também foi totalmente renovado e ficou muito mais fácil de entender. Abra sua carteira para ver o novo visual.'),
  ('id',
   'Dompet didesain ulang: penghasilan hadiah kini langsung masuk',
   'Penghasilan dari hadiah telah ditambahkan ke dompet pengguna yang menerima hadiah. Mulai sekarang, penghasilan dari hadiah yang kamu terima akan langsung muncul di dompetmu — masa keamanan tambahan telah dihapus. Desain dompet juga telah diperbarui sepenuhnya dan kini jauh lebih mudah dipahami. Buka dompetmu untuk melihat tampilan barunya.'),
  ('de',
   'Wallet neu gestaltet: Geschenk-Einnahmen erscheinen jetzt sofort',
   'Die Einnahmen aus Geschenken wurden den Wallets der Nutzer hinzugefügt, die Geschenke erhalten haben. Ab sofort erscheinen die Einnahmen aus Geschenken, die du erhältst, sofort in deinem Wallet; die zusätzliche Sicherheitsfrist wurde entfernt. Auch das Wallet-Design wurde komplett erneuert und ist jetzt viel übersichtlicher. Öffne dein Wallet, um das neue Design zu sehen.'),
  ('fa',
   'طراحی جدید کیف پول: درآمد هدایا اکنون فوراً نمایش داده می‌شود',
   'درآمد حاصل از هدایا به کیف پول کاربرانی که هدیه دریافت کرده‌اند اضافه شد. از این پس، درآمد هدایایی که دریافت می‌کنید بلافاصله در کیف پول شما ظاهر می‌شود و محدودیت امنیتی اضافی حذف شده است. طراحی کیف پول نیز به طور کامل بازطراحی شده و اکنون بسیار ساده‌تر و قابل فهم‌تر است. برای دیدن ظاهر جدید، کیف پول خود را باز کنید.'),
  ('zh',
   '钱包全新升级：礼物收益现在即时到账',
   '收到礼物的用户，其礼物收益已添加到钱包。从现在起，你收到的礼物收益会立即显示在钱包中——额外的安全等待期已取消。钱包设计也已全面改版，更加简单易懂。打开钱包即可查看全新设计。'),
  ('ms',
   'Dompet direka baharu: hasil hadiah kini muncul serta-merta',
   'Hasil daripada hadiah telah ditambah ke dalam dompet pengguna yang menerima hadiah. Mulai sekarang, hasil daripada hadiah yang anda terima akan muncul serta-merta dalam dompet anda — tempoh keselamatan tambahan telah dibuang. Reka bentuk dompet juga telah diperbaharui sepenuhnya dan kini lebih mudah difahami. Buka dompet anda untuk melihat reka bentuk baharu.'),
  ('ko',
   '지갑 새 디자인: 선물 수익이 이제 바로 표시됩니다',
   '선물을 받은 사용자의 지갑에 선물 수익이 추가되었습니다. 이제부터 받은 선물의 수익이 지갑에 즉시 표시되며, 추가 보안 대기 기간이 삭제되었습니다. 지갑 디자인도 완전히 새로워져 훨씬 이해하기 쉬워졌습니다. 새 디자인을 확인하려면 지갑을 열어 보세요.'),
  ('ja',
   'ウォレットが新しくなりました：ギフト収益がすぐに反映',
   'ギフトを受け取ったユーザーのウォレットに収益が追加されました。今後、受け取ったギフトの収益はすぐにウォレットに表示されます（追加のセキュリティ保留は廃止されました）。ウォレットのデザインも全面刷新され、より分かりやすくなりました。新しいデザインはウォレットを開いて確認できます。'),
  ('th',
   'ดีไซน์กระเป๋าเงินใหม่: รายได้จากของขวัญแสดงทันที',
   'รายได้จากของขวัญถูกเพิ่มเข้ากระเป๋าเงินของผู้ใช้ที่ได้รับของขวัญแล้ว ตั้งแต่นี้ไป รายได้จากของขวัญที่คุณได้รับจะแสดงในกระเป๋าเงินทันที โดยไม่มีการพักเพื่อความปลอดภัยเพิ่มเติมอีก ดีไซน์กระเป๋าเงินก็เปลี่ยนใหม่ทั้งหมด เข้าใจง่ายขึ้นมาก เปิดกระเป๋าเงินเพื่อดูหน้าตาใหม่'),
  ('hi',
   'वॉलेट का नया डिज़ाइन: गिफ्ट कमाई अब तुरंत दिखेगी',
   'जिन उपयोगकर्ताओं को गिफ्ट मिले हैं, उनके वॉलेट में गिफ्ट की कमाई जोड़ दी गई है। अब से आपको मिलने वाले गिफ्ट की कमाई तुरंत आपके वॉलेट में दिखेगी — अतिरिक्त सुरक्षा रोक हटा दी गई है। वॉलेट का डिज़ाइन भी पूरी तरह बदल दिया गया है और अब यह समझना बहुत आसान है। नया डिज़ाइन देखने के लिए अपना वॉलेट खोलें।'),
  ('fil',
   'Bagong disenyo ng wallet: agad nang lumalabas ang kita sa regalo',
   'Naidagdag na ang kita mula sa regalo sa wallet ng mga user na nakatanggap ng regalo. Mula ngayon, agad nang lalabas sa iyong wallet ang kita mula sa mga regalong natatanggap mo — inalis na ang karagdagang security hold. Ganap ding binago ang disenyo ng wallet at mas madali na itong maintindihan. Buksan ang iyong wallet para makita ang bagong disenyo.');

-- 1) Uygulama içi bildirim: aktif + profilini tamamlamış + duyuru izni açık tüm kullanıcılar
insert into public.notifications (user_id, kind, entity_type, data)
select
  t.user_id,
  'system',
  'broadcast',
  jsonb_build_object(
    'source', 'broadcast',
    'event', 'wallet_gift_earnings_v1',
    'title', coalesce(m.title, en.title),
    'body', coalesce(m.body, en.body),
    'deep_link', '/wallet',
    'dedupe_key', 'wallet_gift_broadcast_v1:' || t.user_id::text
  )
from (
  select pp.user_id,
         coalesce(nullif(lower(left(pp.language, 2)), ''), 'en') as lang
  from public.profiles_private pp
  left join public.push_preferences pref on pref.user_id = pp.user_id
  where pp.onboarding_completed
    and pp.status = 'active'
    and coalesce(pref.announcements, true)
) t
left join _wallet_gift_broadcast_msgs m on m.lang = t.lang
cross join (
  select title, body from _wallet_gift_broadcast_msgs where lang = 'en'
) en
where not exists (
  select 1
  from public.notifications n
  where n.user_id = t.user_id
    and n.kind = 'system'
    and n.entity_type = 'broadcast'
    and n.data->>'event' = 'wallet_gift_earnings_v1'
);

-- 2) Push kuyruğu: cihazı kayıtlı, bildirimi kapatılmamış hedefler (dil hesap diline göre)
insert into public.push_queue (user_id, kind, dedupe_key, payload)
select
  t.user_id,
  'system',
  'wallet_gift_broadcast_v1:' || t.user_id::text,
  jsonb_build_object(
    'title', coalesce(m.title, en.title),
    'body', coalesce(m.body, en.body),
    'data', jsonb_build_object(
      'deep_link', '/wallet',
      'type', 'system',
      'source', 'broadcast',
      'event', 'wallet_gift_earnings_v1'
    )
  )
from (
  select pp.user_id,
         coalesce(nullif(lower(left(pp.language, 2)), ''), 'en') as lang
  from public.profiles_private pp
  left join public.push_preferences pref on pref.user_id = pp.user_id
  join public.push_devices d on d.user_id = pp.user_id and not d.disabled
  where pp.onboarding_completed
    and pp.status = 'active'
    and coalesce(pref.announcements, true)
  group by pp.user_id, pp.language
) t
left join _wallet_gift_broadcast_msgs m on m.lang = t.lang
cross join (
  select title, body from _wallet_gift_broadcast_msgs where lang = 'en'
) en
on conflict (dedupe_key) do nothing;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270319000000', 'localized_wallet_gift_broadcast')
on conflict (version) do nothing;

commit;
