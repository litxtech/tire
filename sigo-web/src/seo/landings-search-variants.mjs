// Search-variant landing pages (Sigo / Siggo / Sigo Chat / Sigo Cat, SUGO Chat,
// localized video-call and find-a-girlfriend queries) in all 17 languages,
// plus localized informative notices shown under the H1 on every country, city,
// district and neighbourhood page.

import { SEARCH_VARIANTS_A } from './landings-search-variants-a.mjs';
import { SEARCH_VARIANTS_B } from './landings-search-variants-b.mjs';

const COPY = { ...SEARCH_VARIANTS_A, ...SEARCH_VARIANTS_B };

export const SEARCH_VARIANT_TOPICS = [
  'sigoBrand',
  'sigoChat',
  'sugoChat',
  'videoCallSigo',
  'findGirlfriend',
];

const FILL = (text, label, angle, affiliation) =>
  text
    .replaceAll('{label}', label)
    .replaceAll('{angle}', angle)
    .replaceAll('{affiliation}', affiliation);

export const SEARCH_VARIANTS_LANDINGS = Object.entries(COPY).flatMap(([language, cfg]) =>
  SEARCH_VARIANT_TOPICS.map((topic) => {
    const { slug, label, angle } = cfg.topics[topic];
    return {
      key: `${language}-${topic}`,
      language,
      topic,
      slug,
      updated: '2026-12-16',
      meta: {
        title: FILL(cfg.title, label, angle, cfg.affiliation),
        description: FILL(cfg.desc, label, angle, cfg.affiliation),
      },
      h1: FILL(cfg.h1, label, angle, cfg.affiliation),
      intro: FILL(cfg.intro, label, angle, cfg.affiliation),
      sections: cfg.sections.map(([h, p]) => ({
        h: FILL(h, label, angle, cfg.affiliation),
        p: FILL(p, label, angle, cfg.affiliation),
      })),
      faqs: cfg.faqs.map(([q, a]) => ({
        q: FILL(q, label, angle, cfg.affiliation),
        a: FILL(a, label, angle, cfg.affiliation),
      })),
    };
  }),
);

export function searchVariantPath(language, topic) {
  const cfg = COPY[language] || COPY.en;
  const entry = cfg.topics[topic] || COPY.en.topics[topic];
  return `/${language}/${entry.slug}/`;
}

// Localized informative message rendered under the H1/lead on every geo page.
// It stays factual, never uses explicit wording and keeps the SUGO notice in
// body copy (never in the page title or meta headline).
export const GEO_NOTICE = {
  en: {
    title: 'Sigo video calls, private chat and meeting new people',
    body: 'Here in this area, Sigo (sometimes typed as Siggo, Sigo Chat or Sigo Cat) lets adults 18+ discover nearby profiles by approximate distance, talk privately first, translate written messages inside the chat and move to a video call only when both people agree. Looking for a girlfriend or someone new starts with a profile and a hello — there is no instant match and no promise of romance. If you came from a SUGO Chat search: Sigo is a separate, independent app and is not affiliated with SUGO.',
  },
  tr: {
    title: 'Sigo ile görüntülü görüşme, özel sohbet ve yeni insanlarla tanışma',
    body: 'Bu bölgede Sigo (bazı aramalarda Siggo, Sigo Chat veya Sigo Cat diye yazılır) ile 18+ yetişkinleri yaklaşık mesafeyle keşfedebilir, önce özel mesajla tanışabilir, yazılı mesajlarını sohbet içinde çevirebilir ve görüntülü görüşmeye yalnızca iki taraf da isterse geçebilirsin. Kız arkadaş bulmak ya da yeni biriyle tanışmak profil ve sade bir merhabayla başlar; anında eşleşme ya da romantizm vaadi yoktur. SUGO Chat aramasıyla gelenler için: Sigo ayrı ve bağımsız bir uygulamadır, SUGO ile bağlantılı değildir.',
  },
  es: {
    title: 'Videollamadas, chat privado y conocer gente nueva en Sigo',
    body: 'En esta zona, Sigo (a veces escrito Siggo, Sigo Chat o Sigo Cat) permite a adultos 18+ descubrir perfiles cercanos con distancia aproximada, hablar en privado primero, traducir mensajes escritos dentro del chat y pasar a una videollamada solo cuando ambos están de acuerdo. Buscar novia o conocer a alguien nuevo empieza por un perfil y un saludo: sin emparejamiento instantáneo ni promesa de romance. Si llegaste desde una búsqueda de SUGO Chat: Sigo es una app separada e independiente y no está afiliada a SUGO.',
  },
  ar: {
    title: 'مكالمات الفيديو والدردشة الخاصة والتعرّف على أشخاص جدد مع Sigo',
    body: 'في هذه المنطقة يساعدك Sigo (الذي يُكتب أحيانًا Siggo أو Sigo Chat أو Sigo Cat) على اكتشاف ملفات البالغين 18+ القريبة بمسافة تقريبية، والتحدث بشكل خاص أولًا، وترجمة الرسائل المكتوبة داخل الدردشة، والانتقال إلى مكالمة فيديو فقط عندما يتفق الطرفان. البحث عن صديقة أو التعرف على شخص جديد يبدأ بملف وتحية — بلا تطابق فوري ولا وعد بقصة حب. إذا وصلت من بحث SUGO Chat: Sigo تطبيق منفصل ومستقل وليس مرتبطًا بـ SUGO.',
  },
  fil: {
    title: 'Video call, pribadong chat at bagong kakilala sa Sigo',
    body: 'Sa lugar na ito, tinutulungan ka ng Sigo (kung minsan ay tinatype bilang Siggo, Sigo Chat o Sigo Cat) na makita ang mga profile ng adultong 18+ na malapit gamit ang tinatayang distansya, mag-usap muna nang pribado, i-translate ang mga nakasulat na mensahe sa loob ng chat at lumipat sa video call kapag parehong pumayag. Ang paghahanap ng kasintahan o bagong kakilala ay nagsisimula sa profile at simpleng hi — walang instant match at walang pangakong pag-ibig. Kung galing ka sa paghahanap ng SUGO Chat: ang Sigo ay hiwalay at malayang app at hindi kaanib ng SUGO.',
  },
  pt: {
    title: 'Videochamadas, chat privado e novas pessoas no Sigo',
    body: 'Nesta região, o Sigo (às vezes digitado como Siggo, Sigo Chat ou Sigo Cat) ajuda adultos 18+ a descobrir perfis próximos com distância aproximada, conversar em privado primeiro, traduzir mensagens escritas dentro do chat e passar para uma videochamada só quando ambos concordam. Encontrar namorada ou alguém novo começa com um perfil e um oi — sem par instantâneo e sem promessa de romance. Se você veio de uma busca por SUGO Chat: o Sigo é um app separado e independente e não é afiliado ao SUGO.',
  },
  fr: {
    title: 'Appels vidéo, chat privé et nouvelles rencontres sur Sigo',
    body: 'Dans cette zone, Sigo (parfois écrit Siggo, Sigo Chat ou Sigo Cat) permet aux adultes 18+ de découvrir des profils proches avec une distance approximative, de discuter d’abord en privé, de traduire les messages écrits dans le chat et de passer à un appel vidéo seulement quand les deux sont d’accord. Trouver une petite amie ou quelqu’un de nouveau commence par un profil et un bonjour — sans correspondance instantanée ni promesse de romance. Si vous venez d’une recherche SUGO Chat : Sigo est une app séparée et indépendante, sans affiliation avec SUGO.',
  },
  de: {
    title: 'Videoanrufe, privater Chat und neue Leute auf Sigo',
    body: 'In dieser Region hilft Sigo (manchmal als Siggo, Sigo Chat oder Sigo Cat geschrieben) Erwachsenen ab 18, Profile in der Nähe mit ungefährer Entfernung zu entdecken, zuerst privat zu schreiben, geschriebene Nachrichten im Chat zu übersetzen und nur dann zum Videoanruf zu wechseln, wenn beide zustimmen. Eine Freundin oder jemand Neues zu finden beginnt mit einem Profil und einem Hallo — ohne Sofort-Match und ohne Liebesversprechen. Falls du über eine SUGO-Chat-Suche kommst: Sigo ist eine eigenständige, unabhängige App und nicht mit SUGO verbunden.',
  },
  ru: {
    title: 'Видеозвонки, личный чат и новые знакомства в Sigo',
    body: 'В этом районе Sigo (иногда пишут Siggo, Sigo Chat или Sigo Cat) помогает взрослым 18+ находить анкеты рядом с приблизительным расстоянием, сначала общаться лично, переводить письменные сообщения в чате и переходить к видеозвонку только по согласию обоих. Найти девушку или нового знакомого помогает анкета и простое приветствие — без мгновенного совпадения и обещаний романтики. Если вы пришли из поиска SUGO Chat: Sigo — отдельное независимое приложение и не связано с SUGO.',
  },
  hi: {
    title: 'Sigo पर वीडियो कॉल, निजी चैट और नए लोगों से मुलाकात',
    body: 'इस इलाके में Sigo (कभी-कभी Siggo, Sigo Chat या Sigo Cat लिखा जाता है) से 18+ वयस्क अनुमानित दूरी के साथ आस-पास की प्रोफ़ाइलें देख सकते हैं, पहले निजी बातचीत कर सकते हैं, लिखे हुए संदेशों का चैट में अनुवाद कर सकते हैं और वीडियो कॉल पर तभी जा सकते हैं जब दोनों सहमत हों। गर्लफ्रेंड या नया कोई ढूँढना प्रोफ़ाइल और नमस्ते से शुरू होता है — कोई तुरंत मैच और रोमांस का वादा नहीं। अगर आप SUGO Chat खोज से आए हैं: Sigo एक अलग, स्वतंत्र ऐप है और SUGO से जुड़ा नहीं है।',
  },
  id: {
    title: 'Panggilan video, chat pribadi dan kenalan baru di Sigo',
    body: 'Di kawasan ini, Sigo (kadang ditulis Siggo, Sigo Chat atau Sigo Cat) membantu dewasa 18+ menemukan profil terdekat dengan jarak perkiraan, ngobrol pribadi lebih dulu, menerjemahkan pesan tertulis di dalam chat dan beralih ke panggilan video hanya saat keduanya setuju. Mencari pacar atau kenalan baru dimulai dari profil dan sapaan — tanpa jodoh instan dan tanpa janji asmara. Jika kamu datang dari pencarian SUGO Chat: Sigo adalah aplikasi terpisah dan mandiri serta tidak berafiliasi dengan SUGO.',
  },
  th: {
    title: 'วิดีโอคอล แชทส่วนตัว และรู้จักคนใหม่ ๆ บน Sigo',
    body: 'ในพื้นที่นี้ Sigo (บางครั้งพิมพ์ว่า Siggo, Sigo Chat หรือ Sigo Cat) ช่วยให้ผู้ใหญ่อายุ 18+ ค้นพบโปรไฟล์ใกล้ตัวด้วยระยะทางโดยประมาณ คุยส่วนตัวก่อน แปลข้อความเขียนในแชท และเปลี่ยนไปวิดีโอคอลเมื่อทั้งสองฝ่ายตกลงกัน การหาแฟนสาวหรือคนใหม่เริ่มจากโปรไฟล์และคำทักทาย — ไม่มีคู่ทันทีและไม่สัญญาเรื่องความรัก หากคุณมาจากการค้นหา SUGO Chat: Sigo เป็นแอปแยกต่างหากและอิสระ ไม่มีความเกี่ยวข้องกับ SUGO',
  },
  ja: {
    title: 'Sigo でビデオ通話・非公開チャット・新しい出会い',
    body: 'このエリアでは、Sigo（Siggo、Sigo Chat、Sigo Cat と書かれることもあります）で18歳以上の成人が近くのプロフィールをおおよその距離で見つけ、まず非公開で話し、書いたメッセージをチャット内で翻訳し、双方が同意したときだけビデオ通話に進めます。彼女や新しい相手を探すのもプロフィールと挨拶から始まり、即時マッチや恋愛の保証はありません。SUGO Chat の検索から来た方へ：Sigo は別の独立したアプリで、SUGO とは関係ありません。',
  },
  ko: {
    title: 'Sigo에서 영상 통화, 비공개 채팅, 새로운 인연',
    body: '이 지역에서 Sigo(Siggo, Sigo Chat, Sigo Cat으로 적기도 함)는 18세 이상 성인이 대략적인 거리로 가까운 프로필을 찾고, 먼저 비공개로 대화하고, 글 메시지를 채팅 안에서 번역하며, 두 사람 모두 동의할 때만 영상 통화로 넘어가도록 돕습니다. 여자친구나 새로운 사람을 찾는 일도 프로필과 인사부터 시작되며 즉시 매칭이나 연애 보장은 없습니다. SUGO Chat 검색으로 오셨다면: Sigo는 별개의 독립 앱이며 SUGO와 관련이 없습니다.',
  },
  zh: {
    title: 'Sigo 视频通话、私密聊天与认识新朋友',
    body: '在这个地区，成年人（18+）可以通过 Sigo（有时写作 Siggo、Sigo Chat 或 Sigo Cat）按大致距离发现附近的资料，先私密聊天，在聊天内翻译文字消息，并且只有双方同意时才进入视频通话。找女朋友或认识新朋友从一份资料和一句问候开始，没有即时匹配，也不保证恋爱关系。如果你是从 SUGO Chat 搜索而来：Sigo 是独立的应用，与 SUGO 没有关联。',
  },
  ms: {
    title: 'Panggilan video, sembang peribadi dan kenalan baharu di Sigo',
    body: 'Di kawasan ini, Sigo (kadang-kadang ditulis Siggo, Sigo Chat atau Sigo Cat) membantu dewasa 18+ menemui profil berdekatan dengan jarak anggaran, bersembang secara peribadi dahulu, menterjemah mesej bertulis dalam sembang dan beralih ke panggilan video hanya apabila kedua-duanya setuju. Mencari teman wanita atau kenalan baharu bermula dengan profil dan sapaan — tiada padanan segera dan tiada janji percintaan. Jika anda datang dari carian SUGO Chat: Sigo ialah aplikasi berasingan dan bebas serta tidak bergabung dengan SUGO.',
  },
  fa: {
    title: 'تماس تصویری، چت خصوصی و آشنایی با افراد جدید در Sigo',
    body: 'در این منطقه، Sigo (که گاهی Siggo، Sigo Chat یا Sigo Cat نوشته می‌شود) به بزرگسالان ۱۸+ کمک می‌کند پروفایل‌های نزدیک را با فاصله تقریبی پیدا کنند، ابتدا خصوصی گفتگو کنند، پیام‌های نوشتاری را داخل چت ترجمه کنند و فقط با توافق دو طرف به تماس تصویری بروند. پیدا کردن دوست دختر یا فرد جدید با پروفایل و یک سلام شروع می‌شود — بدون تطبیق فوری و بدون وعده عاشقانه. اگر از جستجوی SUGO Chat آمده‌اید: Sigo برنامه‌ای جدا و مستقل است و ارتباطی با SUGO ندارد.',
  },
};

export function geoNotice(language) {
  const l = COPY[language] ? language : 'en';
  const cfg = COPY[l];
  const notice = GEO_NOTICE[l] || GEO_NOTICE.en;
  const links = ['videoCallSigo', 'findGirlfriend', 'sigoChat', 'sugoChat', 'sigoBrand'].map((topic) => ({
    href: `/${l}/${cfg.topics[topic].slug}/`,
    label: cfg.topics[topic].label,
  }));
  return { title: notice.title, body: notice.body, links };
}
