/**
 * Destek / Fastcoin yanıt önerileri: kullanıcının şikâyet metnine, talep
 * kategorisine ve konusuna göre yöneticiye hazır yanıt taslakları üretir.
 * Tamamen deterministiktir; sunucuya veya yapay zekâ servisine istek atmaz.
 */

export type SuggestionTopic =
  | 'account'
  | 'payment'
  | 'withdrawal'
  | 'kyc'
  | 'technical'
  | 'safety'
  | 'fastcoin'
  | 'general';

export interface SupportSuggestion {
  id: string;
  /** Kısa çip etiketi. */
  label: string;
  /** Yazı alanına eklenecek yanıt taslağı. */
  text: string;
  topic: SuggestionTopic;
}

export interface SuggestionMessage {
  body?: string | null;
  fromUser: boolean;
  deleted?: boolean;
}

export interface SuggestionContext {
  kind?: 'ticket' | 'official' | 'fastcoin';
  category?: string | null;
  subject?: string | null;
  messages?: SuggestionMessage[];
}

interface TopicRule {
  topic: SupportTopicKey;
  categoryHints: string[];
  pattern: RegExp;
  suggestions: { id: string; label: string; text: string }[];
}

type SupportTopicKey = Exclude<SuggestionTopic, 'general'>;

const RULES: TopicRule[] = [
  {
    topic: 'account',
    categoryHints: ['account'],
    pattern:
      /\b(hesab\w*|giris\w*|giremiyorum|sifre\w*|oturum\w*|ban\w*|engel\w*|kisitla\w*|askiya\w*|login|password|account|suspend\w*|banned|unban)\b/i,
    suggestions: [
      {
        id: 'account-status',
        label: 'Hesap durumu',
        text: 'Merhaba, hesabınızın güncel durumunu kontrol ediyorum. İnceleme tamamlandığında sonucu buradan paylaşacağım.',
      },
      {
        id: 'account-login',
        label: 'Giriş sorunu',
        text: 'Giriş yapamadığınız için üzgünüm. Lütfen uygulamayı kapatıp yeniden açın ve kullanıcı adınız ile şifrenizi kontrol ederek tekrar deneyin. Sorun sürerse ekran görüntüsünü paylaşabilir misiniz?',
      },
      {
        id: 'account-restriction',
        label: 'Kısıtlama itirazı',
        text: 'Hesabınızdaki kısıtlamayı inceliyorum. İnceleme için ek bilgi veya belge gerekiyorsa bunları paylaşmanızı rica ederim.',
      },
    ],
  },
  {
    topic: 'safety',
    categoryHints: ['abuse'],
    pattern:
      /\b(sikayet\w*|taciz\w*|kufur\w*|tehdit\w*|dolandir\w*|sahte\w*|rahatsiz\w*|guvenlik|engelle\w*|abuse|harass\w*|scam\w*|threat\w*|report\w*|safety)\b/i,
    suggestions: [
      {
        id: 'safety-report',
        label: 'Şikâyet kaydı',
        text: 'Bildiriminiz için teşekkürler. Şikâyetinizi ilgili kullanıcı ve içerikle birlikte incelemeye aldım; sonucu buradan paylaşacağım.',
      },
      {
        id: 'safety-block',
        label: 'Engelleme adımı',
        text: 'Rahatsız edildiğiniz için üzgünüm. İlgili kullanıcıyı profilindeki menüden engelleyebilir ve şikâyet edebilirsiniz. İncelemeyi biz de sürdürüyoruz.',
      },
      {
        id: 'safety-warning',
        label: 'Güvenlik uyarısı',
        text: 'Sizden asla şifre, doğrulama kodu veya ödeme bilgisi istemiyoruz. Bu bilgileri kimseyle paylaşmayın; şüpheli hesapları bize bildirebilirsiniz.',
      },
    ],
  },
  {
    topic: 'withdrawal',
    categoryHints: ['withdrawal'],
    pattern:
      /\b(cekim\w*|iban\w*|banka\w*|hakedis\w*|payout\w*|withdraw\w*|odeme\s+al\w*|para\s+cek\w*|havale\w*)\b/i,
    suggestions: [
      {
        id: 'withdrawal-status',
        label: 'Çekim durumu',
        text: 'Çekim talebinizin durumunu kontrol ediyorum. Ödeme sıraya alındığında güncellemeyi buradan paylaşacağım.',
      },
      {
        id: 'withdrawal-iban',
        label: 'IBAN doğrulama',
        text: 'IBAN ve hesap sahibi bilgilerinizin eksiksiz ve size ait olduğundan emin olun. Hatalı bilgi çekim sürecini uzatır.',
      },
      {
        id: 'withdrawal-pending',
        label: 'Bekleyen çekim',
        text: 'Çekim talebiniz işlemdedir. Kimlik doğrulaması veya ödeme bilgisi eksikse sizinle yeniden iletişime geçeceğiz.',
      },
    ],
  },
  {
    topic: 'kyc',
    categoryHints: ['kyc'],
    pattern:
      /\b(kimlik\w*|dogrula\w*|kyc\w*|selfie\w*|belge\w*|pasaport\w*|verification|verify|identity)\b/i,
    suggestions: [
      {
        id: 'kyc-docs',
        label: 'Belge isteği',
        text: 'Kimlik doğrulaması için net ve okunaklı bir kimlik belgesi ile özçekim paylaşmanızı rica ederim. Belgenin süresi dolmamış olmalıdır.',
      },
      {
        id: 'kyc-status',
        label: 'Doğrulama durumu',
        text: 'Kimlik doğrulama başvurunuzu kontrol ediyorum. İnceleme sonucunu buradan paylaşacağım.',
      },
      {
        id: 'kyc-retry',
        label: 'Belge yeniden yükleme',
        text: 'Yüklediğiniz belge okunamadığı için doğrulama tamamlanamadı. Lütfen daha net bir fotoğraf veya PDF yükleyip tekrar deneyin.',
      },
    ],
  },
  {
    topic: 'fastcoin',
    categoryHints: [],
    pattern:
      /\b(fastcoin\w*|fast\s*coin\w*|paket\w*|siparis\w*|teklif\w*|satici\w*|seller\w*|order\w*|offer\w*|package\w*)\b/i,
    suggestions: [
      {
        id: 'fastcoin-packages',
        label: 'Paket bilgisi',
        text: 'İlgilendiğiniz paketlerin güncel coin ve fiyat bilgisini paylaşabilirim. Hangi paketi düşündüğünüzü yazabilirsiniz.',
      },
      {
        id: 'fastcoin-order',
        label: 'Sipariş durumu',
        text: 'Siparişinizin durumunu kontrol ediyorum. Ödeme sonrası coinlerin hesabınıza geçip geçmediğini birlikte doğrulayalım.',
      },
      {
        id: 'fastcoin-payment',
        label: 'Ödeme adımı',
        text: 'Siparişi tamamlamak için size uygun paketi ve ödeme yöntemini seçtikten sonra adımları paylaşacağım. Takıldığınız adımı yazabilirsiniz.',
      },
    ],
  },
  {
    topic: 'payment',
    categoryHints: ['payment'],
    pattern:
      /\b(odeme\w*|coin\w*|kart\w*|satin\s+al\w*|yuklen\w*|iade\w*|para\w*|refund\w*|payment\w*|purchase\w*|charge\w*|billing)\b/i,
    suggestions: [
      {
        id: 'payment-check',
        label: 'Ödeme kontrolü',
        text: 'Ödemenizi kontrol ediyorum. Lütfen işlem referans numaranızı ve ödeme tarihini paylaşır mısınız?',
      },
      {
        id: 'payment-coins',
        label: 'Coin yükleme',
        text: 'Ödemeniz onaylandığında coinler hesabınıza otomatik yüklenir. Gecikme varsa işlem numarasıyla kontrol edip size bilgi vereceğim.',
      },
      {
        id: 'payment-refund',
        label: 'İade talebi',
        text: 'İade talebinizi aldım. Ödeme sağlayıcısının kurallarına göre inceleyip sonucu en kısa sürede buradan paylaşacağım.',
      },
    ],
  },
  {
    topic: 'technical',
    categoryHints: ['technical'],
    pattern:
      /\b(hata\w*|acilmiyor|calismiyor|cokuyor|donuyor|yuklenmiyor|gelmiyor|baglanmiyor|kamera\w*|mikrofon\w*|ses\w*|bildirim\w*|crash\w*|bug\w*|error\w*|broken|not\s+working)\b/i,
    suggestions: [
      {
        id: 'technical-investigate',
        label: 'Sorun inceleme',
        text: 'Yaşadığınız sorun için üzgünüm. Sorunu inceleyebilmemiz için cihaz modeli, uygulama sürümü ve mümkünse ekran görüntüsü paylaşır mısınız?',
      },
      {
        id: 'technical-restart',
        label: 'Yeniden başlatma',
        text: 'Lütfen uygulamayı tamamen kapatıp yeniden açın ve güncel sürümü kullandığınızdan emin olun. Sorun sürerse tekrar yazın.',
      },
      {
        id: 'technical-call',
        label: 'Arama sorunu',
        text: 'Arama bağlantısı için kamera ve mikrofon izinlerinin açık olduğundan emin olun. Sorun devam ederse arama zamanı ve cihaz bilgisini paylaşın.',
      },
    ],
  },
];

const GENERAL: SupportSuggestion[] = [
  {
    id: 'general-greeting',
    label: 'Karşılama',
    text: 'Merhaba, mesajınız için teşekkürler. Konuyu inceleyip en kısa sürede size dönüş yapacağım.',
    topic: 'general',
  },
  {
    id: 'general-details',
    label: 'Detay isteği',
    text: 'Konuyu daha iyi inceleyebilmemiz için lütfen yaşadığınız durumu, tarihini ve varsa ekran görüntüsünü paylaşır mısınız?',
    topic: 'general',
  },
  {
    id: 'general-closing',
    label: 'Kapanış',
    text: 'Konuyu çözdüğünüzü teyit ederseniz talebi kapatabiliriz. Başka bir sorunuz olursa buradan yazabilirsiniz.',
    topic: 'general',
  },
];

function normalize(value: string | null | undefined): string {
  // Türkçe karakterleri ASCII karşılığına indirger: desenler aksanlı
  // yazımda da (şikâyet/ödeme/çekim/giriş…) güvenle eşleşir.
  return (value ?? '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u');
}

/**
 * Son kullanıcı mesajları + konu başlığından konu tespit edip en fazla dört
 * yanıt önerisi döndürür. Hiçbir eşleşme yoksa genel karşılama önerileri gelir.
 */
export function supportSuggestions(
  context: SuggestionContext,
  limit = 4
): SupportSuggestion[] {
  const incoming = (context.messages ?? [])
    .filter((message) => message.fromUser && !message.deleted && message.body)
    .map((message) => message.body as string);
  const recent = incoming.slice(-4).join(' ');
  const haystack = normalize(`${context.subject ?? ''} ${recent}`);
  const category = normalize(context.category);

  const scored = RULES.map((rule, order) => {
    let score = 0;
    if (rule.pattern.test(haystack)) score += 4;
    if (context.kind === 'fastcoin' && rule.topic === 'fastcoin') score += 3;
    if (rule.topic === 'fastcoin' && context.kind === 'fastcoin') score += 1;
    if (category && rule.categoryHints.some((hint) => category.includes(hint))) {
      score += 6;
    }
    return { rule, score, order };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order);

  const picks: SupportSuggestion[] = [];
  for (const entry of scored) {
    for (const item of entry.rule.suggestions) {
      if (picks.length >= limit) break;
      picks.push({ ...item, topic: entry.rule.topic });
    }
    if (picks.length >= limit) break;
  }

  if (picks.length === 0) return GENERAL.slice(0, limit);
  if (picks.length < limit) {
    // Konuya özel taslakların yanına kapatıcı genel öneriyi ekle.
    const closing = GENERAL[GENERAL.length - 1];
    picks.push({ ...closing });
  }
  return picks.slice(0, limit);
}
