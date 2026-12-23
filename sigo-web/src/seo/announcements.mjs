// Web Duyurular / Haberler modülü — yerelleştirilmiş bölüm adları, URL slug'ları
// ve Worker'ın Supabase'ten çektiği yayınlanmış duyuru listelerinin istek
// içi belleği. Worker her istekte ilgili dilin listesini `setAnnouncements`
// ile buraya koyar; routes/sitemaps/render senkron olarak buradan okur.

export const ANNOUNCEMENT_LANG_CODES = [
  'en', 'tr', 'es', 'ar', 'fil', 'pt', 'fr', 'de', 'ru', 'hi', 'id', 'th', 'ja', 'ko', 'zh', 'ms', 'fa',
];

export const ANNOUNCEMENTS_UI = {
  en: {
    slug: 'announcements', label: 'Announcements', h1: 'Sigo Announcements & News',
    intro: 'Product updates, new features, safety notes and official news from the Sigo team.',
    metaTitle: 'Sigo Announcements & News',
    metaDesc: 'Official announcements, product updates and news from Sigo — new features, safety, events and community updates.',
    all: 'All announcements', geoTitle: 'Latest announcements', geoIntro: 'Official news and product updates from Sigo.',
    published: 'Published', updated: 'Updated', back: 'All announcements',
    emptyTitle: 'No announcements yet', emptyBody: 'Official news and updates from Sigo will appear here.',
    minRead: 'min read',
    categories: { announcement: 'Announcement', news: 'News', update: 'Update', guide: 'Guide' },
  },
  tr: {
    slug: 'duyurular', label: 'Duyurular', h1: 'Sigo Duyuruları ve Haberleri',
    intro: 'Ürün güncellemeleri, yeni özellikler, güvenlik notları ve Sigo ekibinden resmî haberler.',
    metaTitle: 'Sigo Duyuruları ve Haberleri',
    metaDesc: 'Sigo resmî duyuruları, ürün güncellemeleri ve haberler: yeni özellikler, güvenlik, etkinlikler ve topluluk gelişmeleri.',
    all: 'Tüm duyurular', geoTitle: 'Yeni duyurular', geoIntro: 'Sigo’dan resmî haberler ve ürün güncellemeleri.',
    published: 'Yayınlandı', updated: 'Güncellendi', back: 'Tüm duyurular',
    emptyTitle: 'Henüz duyuru yok', emptyBody: 'Sigo’dan resmî haberler ve güncellemeler burada yayınlanacak.',
    minRead: 'dk okuma',
    categories: { announcement: 'Duyuru', news: 'Haber', update: 'Güncelleme', guide: 'Rehber' },
  },
  es: {
    slug: 'anuncios', label: 'Anuncios', h1: 'Anuncios y noticias de Sigo',
    intro: 'Actualizaciones del producto, nuevas funciones, notas de seguridad y noticias oficiales del equipo de Sigo.',
    metaTitle: 'Anuncios y noticias de Sigo',
    metaDesc: 'Anuncios oficiales, actualizaciones del producto y noticias de Sigo: nuevas funciones, seguridad, eventos y novedades de la comunidad.',
    all: 'Todos los anuncios', geoTitle: 'Últimos anuncios', geoIntro: 'Noticias oficiales y actualizaciones del producto de Sigo.',
    published: 'Publicado', updated: 'Actualizado', back: 'Todos los anuncios',
    emptyTitle: 'Aún no hay anuncios', emptyBody: 'Las noticias y actualizaciones oficiales de Sigo aparecerán aquí.',
    minRead: 'min de lectura',
    categories: { announcement: 'Anuncio', news: 'Noticia', update: 'Actualización', guide: 'Guía' },
  },
  ar: {
    slug: 'elanat', label: 'الإعلانات', h1: 'إعلانات وأخبار Sigo',
    intro: 'تحديثات المنتج والميزات الجديدة وملاحظات السلامة والأخبار الرسمية من فريق Sigo.',
    metaTitle: 'إعلانات وأخبار Sigo',
    metaDesc: 'الإعلانات الرسمية وتحديثات المنتج وأخبار Sigo: ميزات جديدة، السلامة، الفعاليات وأخبار المجتمع.',
    all: 'جميع الإعلانات', geoTitle: 'أحدث الإعلانات', geoIntro: 'أخبار رسمية وتحديثات منتج من Sigo.',
    published: 'نُشر في', updated: 'حُدّث في', back: 'جميع الإعلانات',
    emptyTitle: 'لا توجد إعلانات بعد', emptyBody: 'ستظهر هنا الأخبار والتحديثات الرسمية من Sigo.',
    minRead: 'دقيقة قراءة',
    categories: { announcement: 'إعلان', news: 'خبر', update: 'تحديث', guide: 'دليل' },
  },
  fil: {
    slug: 'mga-anunsyo', label: 'Mga Anunsyo', h1: 'Mga Anunsyo at Balita ng Sigo',
    intro: 'Mga update sa produkto, bagong feature, paalala sa kaligtasan at opisyal na balita mula sa team ng Sigo.',
    metaTitle: 'Mga Anunsyo at Balita ng Sigo',
    metaDesc: 'Opisyal na anunsyo, update sa produkto at balita mula sa Sigo — bagong feature, kaligtasan, event at balita sa komunidad.',
    all: 'Lahat ng anunsyo', geoTitle: 'Pinakabagong anunsyo', geoIntro: 'Opisyal na balita at update sa produkto mula sa Sigo.',
    published: 'Nai-publish', updated: 'Na-update', back: 'Lahat ng anunsyo',
    emptyTitle: 'Wala pang anunsyo', emptyBody: 'Lalabas dito ang mga opisyal na balita at update mula sa Sigo.',
    minRead: 'min na pagbasa',
    categories: { announcement: 'Anunsyo', news: 'Balita', update: 'Update', guide: 'Gabay' },
  },
  pt: {
    slug: 'anuncios', label: 'Anúncios', h1: 'Anúncios e notícias da Sigo',
    intro: 'Atualizações do produto, novos recursos, notas de segurança e notícias oficiais da equipe Sigo.',
    metaTitle: 'Anúncios e notícias da Sigo',
    metaDesc: 'Anúncios oficiais, atualizações do produto e notícias da Sigo: novos recursos, segurança, eventos e novidades da comunidade.',
    all: 'Todos os anúncios', geoTitle: 'Últimos anúncios', geoIntro: 'Notícias oficiais e atualizações do produto da Sigo.',
    published: 'Publicado', updated: 'Atualizado', back: 'Todos os anúncios',
    emptyTitle: 'Ainda não há anúncios', emptyBody: 'Notícias e atualizações oficiais da Sigo aparecerão aqui.',
    minRead: 'min de leitura',
    categories: { announcement: 'Anúncio', news: 'Notícia', update: 'Atualização', guide: 'Guia' },
  },
  fr: {
    slug: 'annonces', label: 'Annonces', h1: 'Annonces et actualités Sigo',
    intro: 'Mises à jour du produit, nouvelles fonctionnalités, notes de sécurité et actualités officielles de l’équipe Sigo.',
    metaTitle: 'Annonces et actualités Sigo',
    metaDesc: 'Annonces officielles, mises à jour produit et actualités de Sigo : nouvelles fonctionnalités, sécurité, événements et vie de la communauté.',
    all: 'Toutes les annonces', geoTitle: 'Dernières annonces', geoIntro: 'Actualités officielles et mises à jour produit de Sigo.',
    published: 'Publié', updated: 'Mis à jour', back: 'Toutes les annonces',
    emptyTitle: 'Aucune annonce pour le moment', emptyBody: 'Les actualités et mises à jour officielles de Sigo apparaîtront ici.',
    minRead: 'min de lecture',
    categories: { announcement: 'Annonce', news: 'Actualité', update: 'Mise à jour', guide: 'Guide' },
  },
  de: {
    slug: 'ankuendigungen', label: 'Ankündigungen', h1: 'Sigo Ankündigungen & Neuigkeiten',
    intro: 'Produkt-Updates, neue Funktionen, Sicherheitshinweise und offizielle Neuigkeiten vom Sigo-Team.',
    metaTitle: 'Sigo Ankündigungen & Neuigkeiten',
    metaDesc: 'Offizielle Ankündigungen, Produkt-Updates und Neuigkeiten von Sigo: neue Funktionen, Sicherheit, Events und Community-News.',
    all: 'Alle Ankündigungen', geoTitle: 'Neueste Ankündigungen', geoIntro: 'Offizielle Neuigkeiten und Produkt-Updates von Sigo.',
    published: 'Veröffentlicht', updated: 'Aktualisiert', back: 'Alle Ankündigungen',
    emptyTitle: 'Noch keine Ankündigungen', emptyBody: 'Offizielle Neuigkeiten und Updates von Sigo erscheinen hier.',
    minRead: 'Min. Lesezeit',
    categories: { announcement: 'Ankündigung', news: 'Neuigkeit', update: 'Update', guide: 'Ratgeber' },
  },
  ru: {
    slug: 'obyavleniya', label: 'Объявления', h1: 'Объявления и новости Sigo',
    intro: 'Обновления продукта, новые функции, заметки о безопасности и официальные новости команды Sigo.',
    metaTitle: 'Объявления и новости Sigo',
    metaDesc: 'Официальные объявления, обновления продукта и новости Sigo: новые функции, безопасность, события и жизнь сообщества.',
    all: 'Все объявления', geoTitle: 'Последние объявления', geoIntro: 'Официальные новости и обновления продукта Sigo.',
    published: 'Опубликовано', updated: 'Обновлено', back: 'Все объявления',
    emptyTitle: 'Объявлений пока нет', emptyBody: 'Здесь появятся официальные новости и обновления Sigo.',
    minRead: 'мин чтения',
    categories: { announcement: 'Объявление', news: 'Новость', update: 'Обновление', guide: 'Гид' },
  },
  hi: {
    slug: 'ghoshna', label: 'घोषणाएँ', h1: 'Sigo घोषणाएँ और समाचार',
    intro: 'प्रोडक्ट अपडेट, नए फ़ीचर, सुरक्षा नोट्स और Sigo टीम की आधिकारिक खबरें।',
    metaTitle: 'Sigo घोषणाएँ और समाचार',
    metaDesc: 'Sigo की आधिकारिक घोषणाएँ, प्रोडक्ट अपडेट और समाचार: नए फ़ीचर, सुरक्षा, इवेंट और कम्युनिटी अपडेट।',
    all: 'सभी घोषणाएँ', geoTitle: 'नई घोषणाएँ', geoIntro: 'Sigo की आधिकारिक खबरें और प्रोडक्ट अपडेट।',
    published: 'प्रकाशित', updated: 'अपडेट किया गया', back: 'सभी घोषणाएँ',
    emptyTitle: 'अभी कोई घोषणा नहीं', emptyBody: 'Sigo की आधिकारिक खबरें और अपडेट यहाँ दिखेंगे।',
    minRead: 'मिनट पठन',
    categories: { announcement: 'घोषणा', news: 'समाचार', update: 'अपडेट', guide: 'गाइड' },
  },
  id: {
    slug: 'pengumuman', label: 'Pengumuman', h1: 'Pengumuman & Berita Sigo',
    intro: 'Pembaruan produk, fitur baru, catatan keamanan, dan berita resmi dari tim Sigo.',
    metaTitle: 'Pengumuman & Berita Sigo',
    metaDesc: 'Pengumuman resmi, pembaruan produk, dan berita dari Sigo — fitur baru, keamanan, acara, dan kabar komunitas.',
    all: 'Semua pengumuman', geoTitle: 'Pengumuman terbaru', geoIntro: 'Berita resmi dan pembaruan produk dari Sigo.',
    published: 'Diterbitkan', updated: 'Diperbarui', back: 'Semua pengumuman',
    emptyTitle: 'Belum ada pengumuman', emptyBody: 'Berita dan pembaruan resmi dari Sigo akan muncul di sini.',
    minRead: 'menit baca',
    categories: { announcement: 'Pengumuman', news: 'Berita', update: 'Pembaruan', guide: 'Panduan' },
  },
  th: {
    slug: 'prakat', label: 'ประกาศ', h1: 'ประกาศและข่าวสาร Sigo',
    intro: 'อัปเดตผลิตภัณฑ์ ฟีเจอร์ใหม่ ข้อควรระวังด้านความปลอดภัย และข่าวอย่างเป็นทางการจากทีม Sigo',
    metaTitle: 'ประกาศและข่าวสาร Sigo',
    metaDesc: 'ประกาศอย่างเป็นทางการ อัปเดตผลิตภัณฑ์ และข่าวสารจาก Sigo — ฟีเจอร์ใหม่ ความปลอดภัย กิจกรรม และชุมชน',
    all: 'ประกาศทั้งหมด', geoTitle: 'ประกาศล่าสุด', geoIntro: 'ข่าวอย่างเป็นทางการและอัปเดตผลิตภัณฑ์จาก Sigo',
    published: 'เผยแพร่', updated: 'อัปเดต', back: 'ประกาศทั้งหมด',
    emptyTitle: 'ยังไม่มีประกาศ', emptyBody: 'ข่าวสารและอัปเดตอย่างเป็นทางการจาก Sigo จะแสดงที่นี่',
    minRead: 'นาทีในการอ่าน',
    categories: { announcement: 'ประกาศ', news: 'ข่าวสาร', update: 'อัปเดต', guide: 'คู่มือ' },
  },
  ja: {
    slug: 'oshirase', label: 'お知らせ', h1: 'Sigo お知らせ＆ニュース',
    intro: 'Sigo チームからの製品アップデート、新機能、安全に関する注意、公式ニュース。',
    metaTitle: 'Sigo お知らせ＆ニュース',
    metaDesc: 'Sigo の公式お知らせ、製品アップデート、ニュース：新機能、安全性、イベント、コミュニティの最新情報。',
    all: 'すべてのお知らせ', geoTitle: '最新のお知らせ', geoIntro: 'Sigo の公式ニュースと製品アップデート。',
    published: '公開日', updated: '更新日', back: 'すべてのお知らせ',
    emptyTitle: 'お知らせはまだありません', emptyBody: 'Sigo の公式ニュースとアップデートがここに表示されます。',
    minRead: '分で読了',
    categories: { announcement: 'お知らせ', news: 'ニュース', update: 'アップデート', guide: 'ガイド' },
  },
  ko: {
    slug: 'gongji', label: '공지사항', h1: 'Sigo 공지사항 및 소식',
    intro: 'Sigo 팀의 제품 업데이트, 새로운 기능, 안전 안내, 공식 소식입니다.',
    metaTitle: 'Sigo 공지사항 및 소식',
    metaDesc: 'Sigo 공식 공지, 제품 업데이트, 소식: 새로운 기능, 안전, 이벤트, 커뮤니티 소식.',
    all: '전체 공지사항', geoTitle: '최신 공지사항', geoIntro: 'Sigo의 공식 소식과 제품 업데이트.',
    published: '게시일', updated: '업데이트', back: '전체 공지사항',
    emptyTitle: '아직 공지사항이 없습니다', emptyBody: 'Sigo의 공식 소식과 업데이트가 여기에 표시됩니다.',
    minRead: '분 읽기',
    categories: { announcement: '공지', news: '소식', update: '업데이트', guide: '가이드' },
  },
  zh: {
    slug: 'gonggao', label: '公告', h1: 'Sigo 公告与新闻',
    intro: 'Sigo 团队的产品更新、新功能、安全提示和官方新闻。',
    metaTitle: 'Sigo 公告与新闻',
    metaDesc: 'Sigo 官方公告、产品更新与新闻：新功能上线、安全守则、活动安排与社区动态，第一时间在此查看。',
    all: '全部公告', geoTitle: '最新公告', geoIntro: '来自 Sigo 的官方新闻与产品更新。',
    published: '发布于', updated: '更新于', back: '全部公告',
    emptyTitle: '暂无公告', emptyBody: 'Sigo 的官方新闻与更新将显示在这里。',
    minRead: '分钟阅读',
    categories: { announcement: '公告', news: '新闻', update: '更新', guide: '指南' },
  },
  ms: {
    slug: 'pengumuman', label: 'Pengumuman', h1: 'Pengumuman & Berita Rasmi Sigo',
    intro: 'Kemas kini produk, ciri baharu, nota keselamatan dan berita rasmi daripada pasukan Sigo.',
    metaTitle: 'Pengumuman & Berita Rasmi Sigo',
    metaDesc: 'Pengumuman rasmi, kemas kini produk dan berita daripada Sigo — ciri baharu, keselamatan, acara dan khabar komuniti.',
    all: 'Semua pengumuman', geoTitle: 'Pengumuman terkini', geoIntro: 'Berita rasmi dan kemas kini produk daripada Sigo.',
    published: 'Diterbitkan', updated: 'Dikemas kini', back: 'Semua pengumuman',
    emptyTitle: 'Belum ada pengumuman', emptyBody: 'Berita dan kemas kini rasmi daripada Sigo akan dipaparkan di sini.',
    minRead: 'min bacaan',
    categories: { announcement: 'Pengumuman', news: 'Berita', update: 'Kemas Kini', guide: 'Panduan' },
  },
  fa: {
    slug: 'etelaat', label: 'اطلاعیه‌ها', h1: 'اطلاعیه‌ها و اخبار Sigo',
    intro: 'به‌روزرسانی‌های محصول، قابلیت‌های جدید، نکات ایمنی و اخبار رسمی تیم Sigo.',
    metaTitle: 'اطلاعیه‌ها و اخبار Sigo',
    metaDesc: 'اطلاعیه‌های رسمی، به‌روزرسانی محصول و اخبار Sigo: قابلیت‌های جدید، ایمنی، رویدادها و اخبار انجمن.',
    all: 'همه اطلاعیه‌ها', geoTitle: 'جدیدترین اطلاعیه‌ها', geoIntro: 'اخبار رسمی و به‌روزرسانی‌های محصول از Sigo.',
    published: 'انتشار', updated: 'به‌روزرسانی', back: 'همه اطلاعیه‌ها',
    emptyTitle: 'هنوز اطلاعیه‌ای نیست', emptyBody: 'اخبار و به‌روزرسانی‌های رسمی Sigo در اینجا نمایش داده می‌شود.',
    minRead: 'دقیقه مطالعه',
    categories: { announcement: 'اطلاعیه', news: 'خبر', update: 'به‌روزرسانی', guide: 'راهنما' },
  },
};

export function announcementUi(code) {
  return ANNOUNCEMENTS_UI[code] || ANNOUNCEMENTS_UI.en;
}

export function announcementSlug(code) {
  return announcementUi(code).slug;
}

export function announcementIndexPath(lang) {
  return `/${lang.code}/${announcementSlug(lang.code)}/`;
}

export function announcementPath(lang, slug) {
  return `/${lang.code}/${announcementSlug(lang.code)}/${slug}/`;
}

/** Yol duyuru bölümüne aitse dil kodunu döndürür (veri senkronu için ön kontrol). */
export function announcementRouteLocale(pathname) {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const segments = clean.split('/').filter(Boolean);
  if (segments.length !== 2 && segments.length !== 3) return null;
  const code = segments[0];
  if (!ANNOUNCEMENT_LANG_CODES.includes(code)) return null;
  if (segments[1] !== announcementSlug(code)) return null;
  return code;
}

// ---------------------------------------------------------------------------
// İstek içi veri (Worker Supabase'ten doldurur)
// ---------------------------------------------------------------------------

const localeLists = new Map();
let indexItems = [];

export function setAnnouncements(locale, list) {
  localeLists.set(locale, Array.isArray(list) ? list : []);
}

export function getAnnouncements(locale) {
  return localeLists.get(locale) || [];
}

export function setAnnouncementIndex(items) {
  indexItems = Array.isArray(items) ? items : [];
}

export function getAnnouncementIndex() {
  return indexItems;
}

/** Duyurunun yayınlanmış çevirilerinin bulunduğu dil kodları. */
export function announcementLocalesFor(slug) {
  const hit = indexItems.find((item) => item && item.slug === slug);
  return hit && Array.isArray(hit.locales) ? hit.locales : [];
}

export function latestAnnouncementDate(locale) {
  let max = null;
  for (const item of getAnnouncements(locale)) {
    const raw = item?.updated_at || item?.published_at;
    if (!raw) continue;
    const day = String(raw).slice(0, 10);
    if (!max || day > max) max = day;
  }
  return max;
}

// ---------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------

export function announcementDay(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}

export function readingMinutes(blocks) {
  if (!Array.isArray(blocks)) return 1;
  let words = 0;
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    if (block.type === 'list' && Array.isArray(block.items)) {
      for (const entry of block.items) words += String(entry || '').split(/\s+/).filter(Boolean).length;
      continue;
    }
    if (block.type === 'divider' || block.type === 'image' || block.type === 'video') continue;
    words += String(block.text || '').split(/\s+/).filter(Boolean).length;
    if (block.type === 'cta') words += String(block.title || '').split(/\s+/).filter(Boolean).length;
  }
  return Math.max(1, Math.round(words / 200));
}
