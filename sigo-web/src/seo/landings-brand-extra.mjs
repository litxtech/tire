// Brand and SUGO comparison landing pages for the 10 languages that did not
// yet have them. Each page names SUGO only as a nominative comparison and
// clearly states that Sigo is a separate app with no affiliation to SUGO.

function page(language, topic, slug, title, description, h1, intro, sections, faqs) {
  return {
    key: `${language}-${topic}`,
    language,
    topic,
    slug,
    meta: { title, description },
    h1,
    intro,
    sections: sections.map(([h, p]) => ({ h, p })),
    faqs: faqs.map(([q, a]) => ({ q, a })),
  };
}

export const BRAND_EXTRA_LANDINGS = [
  // ---------------------------------------------------------------- French
  page(
    'fr', 'brand', 'sigo-chat',
    'Sigo Chat — chat privé 18+, profils à proximité et appels vidéo',
    'Sigo Chat (sigochat.com) : app 18+ de chat privé 1v1 avec profils à proximité, appels vidéo ou vocaux optionnels et traduction intégrée. App distincte de Sugo.',
    'Sigo Chat : un chat privé 18+ entre adultes à proximité.',
    'Sigo Chat est une application de discussion privée pour adultes de 18 ans et plus. Les profils se découvrent par distance approximative, les messages restent en tête-à-tête et les appels vidéo ou vocaux ne démarrent que si les deux personnes sont d’accord.',
    [
      ['Des profils à proximité, pas l’obligation d’un fil public', 'Tu parcoures des profils d’adultes à proximité triés par distance approximative et par dernière activité. Il n’y a ni fil public, ni diffusion en direct, ni salons de groupe : quand tu ouvres un profil, la conversation reste entre vous deux.'],
      ['Messages privés et traduction intégrée', 'Chaque conversation est privée et en tête-à-tête. Si vous ne parlez pas la même langue, les messages peuvent être traduits dans le chat pour éviter les malentendus. Les photos et vidéos partagées dans le chat restent dans la conversation.'],
      ['Appels optionnels et limites claires', 'Les appels vocaux et vidéo sont facultatifs et commencent depuis le chat, avec l’accord de l’autre personne. Certains appels vidéo ont un tarif par minute en pièces affiché avant l’appel ; tu peux rester écrire ou refuser l’appel. La position exacte n’est jamais montrée et bloquer ou signaler est accessible partout.'],
      ['Une app distincte, sans lien avec Sugo', 'Sigo Chat est éditée par LitxTech sur sigochat.com. Sigo n’est pas Sugo : SUGO est une autre application, éditée par une autre société, orientée salons vocaux et soirées. Sigo n’a aucun lien, partenariat ou parrainage avec SUGO ni avec ses marques ; les noms cités appartiennent à leurs propriétaires.'],
    ],
    [
      ['Sigo Chat est-il le même que Sugo ?', 'Non. Sigo Chat est une application distincte éditée par LitxTech, sans lien d’affiliation, d’approbation ou de parrainage avec SUGO.'],
      ['Sigo Chat est-il gratuit ?', 'Oui. Parcourir les profils, envoyer des messages et lancer un appel est gratuit. Les pièces sont optionnelles et servent aux cadeaux virtuels et à certaines options.'],
      ['Sigo Chat a-t-il des salons de groupe ou un fil public ?', 'Non. Sigo Chat se concentre sur les messages privés 1v1 et les appels optionnels, avec un fil optionnel ni salons de groupe.'],
    ]
  ),
  page(
    'fr', 'vsSugo', 'sigo-ou-sugo',
    'Sigo ou Sugo ? — Deux applications différentes à ne pas confondre',
    'Sigo et Sugo sont deux apps distinctes : Sigo privilégie le chat privé 1v1 et les appels optionnels ; SUGO est une app de salons vocaux et de soirées. Formats et usages comparés.',
    'Sigo ou Sugo ? Deux applications à ne pas confondre.',
    'Les noms se ressemblent, mais Sigo et SUGO sont deux applications séparées avec des formats différents. Voici comment elles se distinguent et pourquoi Sigo n’a aucun lien avec SUGO.',
    [
      ['Deux noms proches, deux produits séparés', 'Sigo Chat est éditée par LitxTech (sigochat.com). SUGO est une application distincte, éditée par une autre entreprise ; son nom et son logo appartiennent à leurs propriétaires. Sigo n’est pas SUGO et n’a aucun lien d’affiliation, d’approbation ou de parrainage avec elle.'],
      ['Deux formats, deux usages', 'Les fiches officielles de SUGO décrivent une app de chat vocal et de salles de soirée par thèmes, où l’on rejoint des conversations de groupe. Sigo suit un autre chemin : des profils d’adultes à proximité, des messages privés 1v1 et des appels vidéo ou vocaux facultatifs, sans salons publics ni fil public.'],
      ['La confidentialité en 1v1', 'Sur Sigo, la conversation commence par un profil et reste privée. La distance affichée est approximative, l’accès est réservé aux 18 ans et plus, et la traduction intégrée aide quand les langues diffèrent. Bloquer ou signaler fonctionne depuis le profil, le chat et l’appel.'],
      ['Comment choisir sans se tromper', 'Si tu recherches des salles vocales thématiques et des soirées de groupe, regarde l’application officielle SUGO. Si tu préfères une conversation privée à deux avec des adultes à proximité et des appels optionnels, essaie Sigo Chat. Vérifie toujours le nom de l’éditeur avant d’installer une app.'],
    ],
    [
      ['Sigo est-il SUGO ?', 'Non. Sigo et SUGO sont deux applications différentes éditées par des sociétés distinctes ; Sigo n’est ni affiliée, ni approuvée, ni parrainée par SUGO.'],
      ['Pourquoi les noms se ressemblent-ils ?', 'Il s’agit d’une coïncidence de nom : Sigo Chat est la marque de LitxTech sur sigochat.com, tandis que SUGO appartient à son propre propriétaire.'],
      ['Laquelle est gratuite ?', 'Sigo est gratuit pour discuter et démarrer un appel ; les pièces sont optionnelles. Pour les tarifs et conditions de SUGO, consulte sa fiche officielle dans ton magasin d’applications.'],
    ]
  ),
  page(
    'fr', 'sugoAlt', 'alternative-a-sugo',
    'Alternative à Sugo — Sigo, le chat privé 1v1 et les appels optionnels',
    'Tu cherches une alternative à Sugo ? Sigo est une app distincte, sans lien avec SUGO : profils d’adultes à proximité, chat privé 1v1, appels optionnels et traduction intégrée.',
    'Alternative à Sugo : le chat privé 1v1 avec Sigo.',
    'Si les salons vocaux et les soirées de groupe ne te correspondent pas, Sigo propose une autre façon de rencontrer des adultes : des profils à proximité, des messages privés à deux et des appels seulement quand tu le décides.',
    [
      ['Pourquoi chercher une alternative', 'SUGO est connue pour ses salons vocaux et ses soirées à thème, où plusieurs personnes se rejoignent. Ce format convient à ceux qui aiment le groupe. Si tu préfères une conversation calme et privée, Sigo Chat est une application distincte pensée pour le 1v1.'],
      ['Ce que propose Sigo', 'Sigo montre des profils d’adultes à proximité par distance approximative. Tu ouvres un profil, envoies un message privé et poursuis la discussion en texte, en vocal ou en vidéo si l’autre personne accepte. La traduction intégrée facilite les échanges entre langues.'],
      ['Appels, pièces et sécurité', 'Les appels vocaux et vidéo sont facultatifs ; certains appels vidéo affichent un tarif par minute en pièces avant de commencer. Les pièces servent aussi aux cadeaux virtuels et ne sont ni une monnaie réelle ni un solde bancaire. L’âge minimum est de 18 ans, bloquer et signaler sont disponibles, et la position exacte n’est jamais partagée.'],
      ['Aucun lien avec SUGO', 'Sigo est éditée par LitxTech sur sigochat.com. Sigo n’est pas SUGO et n’entretient aucun lien d’affiliation, d’approbation ou de parrainage avec SUGO ; le nom SUGO et ses logos appartiennent à leur propriétaire. Cette page compare deux formats différents pour t’aider à choisir.'],
    ],
    [
      ['Sigo est-il une copie de Sugo ?', 'Non. Sigo est une application indépendante de LitxTech, avec son propre éditeur et son propre format de chat privé 1v1 ; elle n’est pas affiliée à SUGO.'],
      ['Puis-je utiliser Sigo gratuitement ?', 'Oui. Discuter et lancer un appel ne coûte rien ; les pièces sont optionnelles et servent aux cadeaux virtuels et à certains extras.'],
      ['Sigo a-t-il des salons vocaux de groupe ?', 'Non. Sigo privilégie la conversation privée, avec des salons et un fil optionnels : les conversations sont privées en tête-à-tête et les appels sont facultatifs.'],
    ]
  ),

  // ----------------------------------------------------------------- German
  page(
    'de', 'brand', 'sigo-chat',
    'Sigo Chat — privater 18+-Chat, Profile in der Nähe und Videoanrufe',
    'Sigo Chat (sigochat.com) ist eine 18+-App für privaten 1v1-Chat mit Profilen in der Nähe, optionalen Video- oder Sprachanrufen und Übersetzung. Eigene App, nicht SUGO.',
    'Sigo Chat: privater Chat für Erwachsene in der Nähe.',
    'Sigo Chat ist eine private Chat-App für Erwachsene ab 18 Jahren. Profile werden nach ungefährer Entfernung entdeckt, Nachrichten bleiben privat unter vier Augen und Video- oder Sprachanrufe starten nur, wenn beide zustimmen.',
    [
      ['Profile in der Nähe statt öffentlicher Feed', 'Du siehst Profile von Erwachsenen in der Nähe, sortiert nach ungefährer Entfernung und letzter Aktivität. Es gibt einen optionalen Feed, und Live-Übertragungen sowie Gruppenräume sind optional: Sobald du ein Profil öffnest, bleibt das Gespräch zwischen euch beiden.'],
      ['Private Nachrichten und Übersetzung', 'Jeder Chat ist privat und eins zu eins. Wenn ihr unterschiedliche Sprachen sprecht, können Nachrichten im Chat übersetzt werden, damit Missverständnisse seltener werden. Fotos und Videos, die du im Chat teilst, bleiben in der Unterhaltung.'],
      ['Optionale Anrufe und klare Grenzen', 'Sprach- und Videoanrufe sind optional und starten aus dem Chat mit Zustimmung der anderen Person. Manche Videoanrufe zeigen vor Beginn einen Minutenpreis in Coins; du kannst beim Schreiben bleiben oder den Anruf ablehnen. Der genaue Standort wird nie angezeigt, und Melden oder Blockieren ist überall verfügbar.'],
      ['Eigene App, keine Verbindung zu SUGO', 'Sigo Chat wird von LitxTech auf sigochat.com veröffentlicht. Sigo ist nicht SUGO: SUGO ist eine andere App eines anderen Unternehmens mit Fokus auf Sprach-Räume und Party-Rooms. Sigo hat keine Verbindung, Partnerschaft oder Sponsoring durch SUGO oder deren Marken; genannte Namen gehören ihren Inhabern.'],
    ],
    [
      ['Ist Sigo Chat dasselbe wie SUGO?', 'Nein. Sigo Chat ist eine eigene App von LitxTech und weder mit SUGO verbunden noch unterstützt oder gesponsert.'],
      ['Ist Sigo Chat kostenlos?', 'Ja. Stöbern, Nachrichten und das Starten eines Anrufs sind kostenlos. Coins sind optional und dienen virtuellen Geschenken und ausgewählten Extras.'],
      ['Hat Sigo Chat Gruppenräume oder einen öffentlichen Feed?', 'Nein. Sigo Chat setzt auf private 1v1-Nachrichten und optionale Anrufe, mit optionalem Feed und optionalen Gruppenräumen.'],
    ]
  ),
  page(
    'de', 'vsSugo', 'sigo-oder-sugo',
    'Sigo oder SUGO? — Zwei verschiedene Apps, nicht verwechseln',
    'Sigo und SUGO sind zwei verschiedene Apps: Sigo setzt auf privaten 1v1-Chat und optionale Anrufe; SUGO ist eine App für Sprach-Räume und Party-Rooms. Formate und Zwecke im Vergleich.',
    'Sigo oder SUGO? Zwei Apps, die nichts miteinander zu tun haben.',
    'Die Namen klingen ähnlich, aber Sigo und SUGO sind getrennte Anwendungen mit unterschiedlichen Formaten. Hier erfährst du, worin sie sich unterscheiden und warum Sigo keine Verbindung zu SUGO hat.',
    [
      ['Zwei ähnliche Namen, zwei getrennte Produkte', 'Sigo Chat wird von LitxTech (sigochat.com) herausgegeben. SUGO ist eine separate App eines anderen Unternehmens; Name und Logo gehören ihren jeweiligen Inhabern. Sigo ist nicht SUGO und hat keine Verbindung, Unterstützung oder Sponsoring durch SUGO.'],
      ['Zwei Formate, zwei Nutzungen', 'Laut den offiziellen Store-Einträgen ist SUGO eine App für Sprach-Chat und thematische Party-Rooms, in denen man Gruppen-Gesprächen beitritt. Sigo geht einen anderen Weg: Profile von Erwachsenen in der Nähe, private 1v1-Nachrichten und optionale Video- oder Sprachanrufe, mit optionalen Räumen und mit optionalem Feed.'],
      ['Privatsphäre im 1v1', 'Auf Sigo beginnt ein Gespräch über ein Profil und bleibt privat. Die angezeigte Entfernung ist ungefähr, der Zugang ist ab 18 Jahren und die integrierte Übersetzung hilft bei verschiedenen Sprachen. Blockieren und Melden funktioniert in Profilen, Chats und Anrufen.'],
      ['So wählst du ohne Verwechslung', 'Wenn du thematische Sprach-Räume und Gruppen-Partys suchst, schau dir die offizielle SUGO-App an. Wenn du private Gespräche zu zweit mit Erwachsenen in der Nähe und optionale Anrufe bevorzugst, teste Sigo Chat. Prüfe vor der Installation immer den Namen des Herausgebers.'],
    ],
    [
      ['Ist Sigo SUGO?', 'Nein. Sigo und SUGO sind zwei verschiedene Apps unterschiedlicher Unternehmen; Sigo ist weder verbunden noch unterstützt oder gesponsert von SUGO.'],
      ['Warum klingen die Namen ähnlich?', 'Es ist ein Namenszufall: Sigo Chat ist die Marke von LitxTech auf sigochat.com, während SUGO seinem eigenen Inhaber gehört.'],
      ['Welche App ist kostenlos?', 'Sigo ist für Chat und Anrufstart kostenlos; Coins sind optional. Zu Preisen und Bedingungen von SUGO informiert der offizielle Store-Eintrag.'],
    ]
  ),
  page(
    'de', 'sugoAlt', 'sugo-alternative',
    'SUGO-Alternative — privater 1v1-Chat und optionale Anrufe mit Sigo',
    'Du suchst eine SUGO-Alternative? Sigo ist eine eigene App ohne Verbindung zu SUGO: Profile von Erwachsenen in der Nähe, privater 1v1-Chat, optionale Anrufe und Übersetzung.',
    'SUGO-Alternative: privater 1v1-Chat mit Sigo.',
    'Wenn Sprach-Räume und Gruppen-Partys nicht zu dir passen, bietet Sigo einen anderen Weg, Erwachsene kennenzulernen: Profile in der Nähe, private Nachrichten unter vier Augen und Anrufe nur, wenn du es willst.',
    [
      ['Warum eine Alternative suchen', 'SUGO ist bekannt für Sprach-Räume und Themen-Partys, in denen mehrere Personen zusammenkommen. Das Format passt zu Gruppenfans. Wenn du ruhige, private Gespräche bevorzugst, ist Sigo Chat eine eigenständige App für 1v1.'],
      ['Was Sigo bietet', 'Sigo zeigt Profile von Erwachsenen in der Nähe nach ungefährer Entfernung. Du öffnest ein Profil, schickst eine private Nachricht und sprichst per Text, Sprache oder Video weiter, wenn die andere Person zustimmt. Die integrierte Übersetzung erleichtert Gespräche über Sprachgrenzen.'],
      ['Anrufe, Coins und Sicherheit', 'Sprach- und Videoanrufe sind optional; manche Videoanrufe zeigen vorher einen Minutenpreis in Coins. Coins dienen auch virtuellen Geschenken und sind weder echtes Geld noch ein Bankguthaben. Das Mindestalter ist 18, Melden und Blockieren sind verfügbar und der genaue Standort wird nie geteilt.'],
      ['Keine Verbindung zu SUGO', 'Sigo wird von LitxTech auf sigochat.com herausgegeben. Sigo ist nicht SUGO und hat keine Verbindung, Unterstützung oder Sponsoring durch SUGO; der Name SUGO und seine Logos gehören ihrem Inhaber. Diese Seite vergleicht zwei verschiedene Formate, damit du wählen kannst.'],
    ],
    [
      ['Ist Sigo eine Kopie von SUGO?', 'Nein. Sigo ist eine eigenständige App von LitxTech mit eigenem Herausgeber und eigenem 1v1-Chat-Format; sie ist nicht mit SUGO verbunden.'],
      ['Kann ich Sigo kostenlos nutzen?', 'Ja. Chatten und Anrufstart sind kostenlos; Coins sind optional und dienen virtuellen Geschenken und einigen Extras.'],
      ['Hat Sigo Gruppen-Sprach-Räume?', 'Nein. Sigo ist chat-first: Gruppenräume und Feed sind optional: Gespräche bleiben privat unter vier Augen und Anrufe sind optional.'],
    ]
  ),

  // ---------------------------------------------------------------- Russian
  page(
    'ru', 'brand', 'sigo-chat',
    'Sigo Chat — приватный чат 18+, профили рядом и видеозвонки',
    'Sigo Chat (sigochat.com) — приложение 18+ для приватного чата 1 на 1 с профилями рядом, необязательных видео- и голосовых звонков и перевода. Отдельное приложение, не SUGO.',
    'Sigo Chat: приватный чат для взрослых рядом.',
    'Sigo Chat — приложение для приватного общения взрослых 18+. Профили находятся по примерному расстоянию, сообщения остаются личными один на один, а видео- и голосовые звонки начинаются только по согласию обоих.',
    [
      ['Профили рядом, а не публичная лента', 'Вы смотрите профили взрослых рядом, отсортированные по примерному расстоянию и последней активности. Здесь публичная лента необязательна, прямых трансляций и групповых комнат: открыв профиль, вы общаетесь только вдвоём.'],
      ['Личные сообщения и перевод', 'Каждый чат приватный и ведётся один на один. Если вы говорите на разных языках, сообщения можно перевести прямо в чате, чтобы реже возникало недопонимание. Фото и видео, отправленные в чате, остаются внутри беседы.'],
      ['Необязательные звонки и понятные границы', 'Голосовые и видеозвонки необязательны и начинаются из чата с согласия собеседника. У некоторых видеозвонков до начала показана цена за минуту в монетах; вы можете продолжить переписку или отклонить звонок. Точное местоположение не показывается, а жалоба и блокировка доступны везде.'],
      ['Отдельное приложение, без связи с SUGO', 'Sigo Chat выпускает LitxTech на sigochat.com. Sigo — не SUGO: SUGO это другое приложение другой компании с фокусом на голосовых комнатах и вечеринках. Sigo не связан, не поддерживается и не спонсируется SUGO или её брендами; упомянутые названия принадлежат их владельцам.'],
    ],
    [
      ['Sigo Chat — это то же самое, что SUGO?', 'Нет. Sigo Chat — отдельное приложение LitxTech, не связанное с SUGO, не поддерживаемое и не спонсируемое ею.'],
      ['Sigo Chat бесплатный?', 'Да. Просмотр, сообщения и начало звонка бесплатны. Монеты необязательны и нужны для виртуальных подарков и отдельных дополнений.'],
      ['Есть ли в Sigo Chat групповые комнаты или публичная лента?', 'Нет. Sigo Chat сосредоточен на приватных сообщениях 1 на 1 и необязательных звонках, публичная лента — по желанию и групповых комнат.'],
    ]
  ),
  page(
    'ru', 'vsSugo', 'sigo-ili-sugo',
    'Sigo или SUGO? — Два разных приложения, которые путают',
    'Sigo и SUGO — два разных приложения: Sigo делает ставку на приватный чат 1 на 1 и необязательные звонки; SUGO — приложение голосовых комнат и вечеринок. Сравнение форматов и назначения.',
    'Sigo или SUGO? Два приложения, у которых нет связи.',
    'Названия звучат похоже, но Sigo и SUGO — отдельные приложения с разными форматами. Разберём, чем они отличаются и почему Sigo не имеет отношения к SUGO.',
    [
      ['Похожие названия, разные продукты', 'Sigo Chat выпускает LitxTech (sigochat.com). SUGO — отдельное приложение другой компании; его название и логотип принадлежат соответствующим владельцам. Sigo — не SUGO и не имеет связи, поддержки или спонсорства со стороны SUGO.'],
      ['Два формата, два сценария', 'В официальных магазинных описаниях SUGO представлен как приложение голосового чата и тематических вечеринок, где присоединяются к групповым беседам. Sigo идёт другим путём: профили взрослых рядом, приватные сообщения 1 на 1 и необязательные видеозвонки или голосовые вызовы; комнаты и лента — по желанию.'],
      ['Приватность один на один', 'В Sigo разговор начинается с профиля и остаётся приватным. Показанное расстояние приблизительное, доступ с 18 лет, а встроенный перевод помогает при разных языках. Блокировка и жалоба работают в профилях, чатах и звонках.'],
      ['Как выбрать и не перепутать', 'Если вам нужны тематические голосовые комнаты и групповые вечеринки, смотрите официальное приложение SUGO. Если вы предпочитаете приватный разговор вдвоём со взрослыми рядом и необязательные звонки, попробуйте Sigo Chat. Перед установкой всегда проверяйте имя разработчика.'],
    ],
    [
      ['Sigo — это SUGO?', 'Нет. Sigo и SUGO — разные приложения разных компаний; Sigo не связан с SUGO, не поддерживается и не спонсируется ею.'],
      ['Почему названия похожи?', 'Это совпадение названий: Sigo Chat — бренд LitxTech на sigochat.com, а SUGO принадлежит своему владельцу.'],
      ['Какое приложение бесплатное?', 'Sigo бесплатен для общения и начала звонка; монеты необязательны. О ценах и условиях SUGO смотрите его официальную страницу в магазине.'],
    ]
  ),
  page(
    'ru', 'sugoAlt', 'alternativa-sugo',
    'Альтернатива SUGO — приватный чат 1 на 1 и звонки в Sigo',
    'Ищете альтернативу SUGO? Sigo — отдельное приложение без связи с SUGO: профили взрослых рядом, приватный чат 1 на 1, необязательные звонки и перевод.',
    'Альтернатива SUGO: приватный чат 1 на 1 в Sigo.',
    'Если голосовые комнаты и групповые вечеринки вам не близки, Sigo предлагает другой способ знакомиться со взрослыми: профили рядом, личные сообщения вдвоём и звонки только по вашему желанию.',
    [
      ['Зачем искать альтернативу', 'SUGO известен голосовыми комнатами и тематическими вечеринками, где собирается несколько человек. Такой формат подходит любителям групп. Если вы предпочитаете спокойный приватный разговор, Sigo Chat — отдельное приложение для общения 1 на 1.'],
      ['Что предлагает Sigo', 'Sigo показывает профили взрослых рядом по примерному расстоянию. Вы открываете профиль, пишете личное сообщение и продолжаете текстом, голосом или видео, если другой человек согласен. Встроенный перевод помогает общаться на разных языках.'],
      ['Звонки, монеты и безопасность', 'Голосовые и видеозвонки необязательны; у некоторых видеозвонков до начала показана цена за минуту в монетах. Монеты также нужны для виртуальных подарков и не являются реальными деньгами или банковским балансом. Минимальный возраст — 18 лет, жалоба и блокировка доступны, а точное местоположение не передаётся.'],
      ['Никакой связи с SUGO', 'Sigo выпускает LitxTech на sigochat.com. Sigo — не SUGO и не имеет связи, одобрения или спонсорства со стороны SUGO; название SUGO и логотипы принадлежат их владельцу. Эта страница нейтрально сравнивает два разных формата, чтобы вы могли выбрать.'],
    ],
    [
      ['Sigo — копия SUGO?', 'Нет. Sigo — самостоятельное приложение LitxTech со своим разработчиком и форматом приватного чата 1 на 1; оно не связано с SUGO.'],
      ['Можно ли пользоваться Sigo бесплатно?', 'Да. Общение и начало звонка бесплатны; монеты необязательны и нужны для виртуальных подарков и некоторых дополнений.'],
      ['Есть ли в Sigo групповые голосовые комнаты?', 'Нет. В Sigo нет групповых комнат и публичной ленты: разговоры остаются приватными один на один, а звонки необязательны.'],
    ]
  ),

  // ------------------------------------------------------------- Indonesian
  page(
    'id', 'brand', 'sigo-chat',
    'Sigo Chat — chat privat 18+, profil terdekat, dan panggilan video',
    'Sigo Chat (sigochat.com) adalah aplikasi 18+ untuk chat privat 1v1 dengan profil terdekat, panggilan video atau suara opsional, dan terjemahan. Aplikasi terpisah, bukan SUGO.',
    'Sigo Chat: chat privat untuk orang dewasa terdekat.',
    'Sigo Chat adalah aplikasi obrolan privat untuk orang dewasa 18+. Profil ditemukan berdasarkan jarak perkiraan, pesan tetap privat satu lawan satu, dan panggilan video atau suara hanya dimulai jika keduanya setuju.',
    [
      ['Profil terdekat, bukan feed publik', 'Kamu menjelajahi profil orang dewasa terdekat yang diurutkan berdasarkan jarak perkiraan dan aktivitas terakhir. Feed bersifat opsional, siaran langsung, atau ruang grup: setelah membuka profil, obrolan tetap hanya antara kalian berdua.'],
      ['Pesan privat dan terjemahan', 'Setiap obrolan bersifat privat dan satu lawan satu. Jika bahasa kalian berbeda, pesan bisa diterjemahkan di dalam chat agar lebih sedikit salah paham. Foto dan video yang dibagikan di chat tetap berada di dalam percakapan.'],
      ['Panggilan opsional dan batas jelas', 'Panggilan suara dan video bersifat opsional dan dimulai dari chat dengan persetujuan orang lain. Beberapa panggilan video menampilkan tarif per menit dalam koin sebelum dimulai; kamu bisa tetap menulis atau menolak panggilan. Lokasi persis tidak pernah ditampilkan, dan blokir atau laporkan tersedia di mana saja.'],
      ['Aplikasi terpisah, tanpa hubungan dengan SUGO', 'Sigo Chat diterbitkan oleh LitxTech di sigochat.com. Sigo bukan SUGO: SUGO adalah aplikasi lain dari perusahaan berbeda yang berfokus pada ruang suara dan pesta. Sigo tidak memiliki hubungan, kemitraan, atau sponsor dari SUGO maupun mereknya; nama yang disebut milik pemiliknya masing-masing.'],
    ],
    [
      ['Apakah Sigo Chat sama dengan SUGO?', 'Tidak. Sigo Chat adalah aplikasi terpisah dari LitxTech dan tidak berafiliasi, didukung, atau disponsori oleh SUGO.'],
      ['Apakah Sigo Chat gratis?', 'Ya. Menjelajah profil, mengirim pesan, dan memulai panggilan gratis. Koin opsional dan hanya untuk hadiah virtual serta fitur tambahan tertentu.'],
      ['Apakah Sigo Chat punya ruang grup atau feed publik?', 'Tidak. Sigo Chat berfokus pada pesan privat 1v1 dan panggilan opsional, dengan feed dan ruang grup yang opsional.'],
    ]
  ),
  page(
    'id', 'vsSugo', 'sigo-atau-sugo',
    'Sigo atau SUGO? — Dua aplikasi berbeda yang sering tertukar',
    'Sigo dan SUGO adalah dua aplikasi berbeda: Sigo fokus pada chat privat 1v1 dan panggilan opsional; SUGO adalah aplikasi ruang suara dan pesta. Bandingkan format, tujuan, dan fiturnya.',
    'Sigo atau SUGO? Dua aplikasi yang tidak saling terhubung.',
    'Namanya mirip, tetapi Sigo dan SUGO adalah dua aplikasi terpisah dengan format berbeda. Berikut perbedaannya dan alasan Sigo tidak memiliki hubungan dengan SUGO.',
    [
      ['Nama mirip, produk terpisah', 'Sigo Chat diterbitkan oleh LitxTech (sigochat.com). SUGO adalah aplikasi terpisah dari perusahaan lain; nama dan logonya milik pemilik masing-masing. Sigo bukan SUGO dan tidak memiliki hubungan, dukungan, atau sponsor dari SUGO.'],
      ['Dua format, dua kegunaan', 'Daftar resmi di toko aplikasi menggambarkan SUGO sebagai aplikasi chat suara dan ruang pesta bertema tempat orang bergabung dalam obrolan grup. Sigo mengambil jalur lain: profil orang dewasa terdekat, pesan privat 1v1, dan panggilan video atau suara opsional, dengan ruang serta feed yang opsional.'],
      ['Privasi satu lawan satu', 'Di Sigo, percakapan dimulai dari profil dan tetap privat. Jarak yang ditampilkan bersifat perkiraan, akses 18+, dan terjemahan bawaan membantu saat bahasa berbeda. Blokir dan laporkan berfungsi di profil, chat, dan panggilan.'],
      ['Cara memilih tanpa tertukar', 'Jika kamu mencari ruang suara bertema dan pesta grup, lihat aplikasi resmi SUGO. Jika kamu lebih suka percakapan privat berdua dengan orang dewasa terdekat dan panggilan opsional, coba Sigo Chat. Selalu periksa nama pengembang sebelum memasang aplikasi.'],
    ],
    [
      ['Apakah Sigo adalah SUGO?', 'Tidak. Sigo dan SUGO adalah dua aplikasi berbeda dari perusahaan berbeda; Sigo tidak berafiliasi, didukung, atau disponsori oleh SUGO.'],
      ['Mengapa namanya mirip?', 'Itu kebetulan nama: Sigo Chat adalah merek LitxTech di sigochat.com, sedangkan SUGO milik pemiliknya sendiri.'],
      ['Aplikasi mana yang gratis?', 'Sigo gratis untuk mengobrol dan memulai panggilan; koin bersifat opsional. Untuk harga dan ketentuan SUGO, lihat halaman resminya di toko aplikasi.'],
    ]
  ),
  page(
    'id', 'sugoAlt', 'alternatif-sugo',
    'Alternatif SUGO — chat privat 1v1 dan panggilan opsional di Sigo',
    'Mencari alternatif SUGO? Sigo adalah aplikasi terpisah tanpa hubungan dengan SUGO: profil orang dewasa terdekat, chat privat 1v1, panggilan opsional, dan terjemahan.',
    'Alternatif SUGO: chat privat 1v1 dengan Sigo.',
    'Jika ruang suara dan pesta grup bukan gaya kamu, Sigo menawarkan cara lain untuk bertemu orang dewasa: profil terdekat, pesan privat berdua, dan panggilan hanya saat kamu menginginkannya.',
    [
      ['Kenapa mencari alternatif', 'SUGO dikenal karena ruang suara dan pesta bertema tempat beberapa orang berkumpul. Format itu cocok bagi yang suka suasana grup. Jika kamu lebih menyukai percakapan tenang dan privat, Sigo Chat adalah aplikasi terpisah untuk 1v1.'],
      ['Apa yang ditawarkan Sigo', 'Sigo menampilkan profil orang dewasa terdekat berdasarkan jarak perkiraan. Kamu membuka profil, mengirim pesan privat, lalu lanjut lewat teks, suara, atau video jika orang lain setuju. Terjemahan bawaan memudahkan percakapan lintas bahasa.'],
      ['Panggilan, koin, dan keamanan', 'Panggilan suara dan video opsional; beberapa panggilan video menampilkan tarif per menit dalam koin sebelum dimulai. Koin juga untuk hadiah virtual dan bukan uang sungguhan atau saldo bank. Usia minimal 18 tahun, blokir dan laporkan tersedia, dan lokasi persis tidak pernah dibagikan.'],
      ['Tanpa hubungan dengan SUGO', 'Sigo diterbitkan oleh LitxTech di sigochat.com. Sigo bukan SUGO dan tidak memiliki hubungan, dukungan, atau sponsor dari SUGO; nama SUGO dan logonya milik pemiliknya. Halaman ini membandingkan dua format berbeda agar kamu bisa memilih.'],
    ],
    [
      ['Apakah Sigo tiruan SUGO?', 'Tidak. Sigo adalah aplikasi mandiri dari LitxTech dengan pengembang dan format chat privat 1v1 sendiri; Sigo tidak berafiliasi dengan SUGO.'],
      ['Bisakah memakai Sigo gratis?', 'Ya. Mengobrol dan memulai panggilan gratis; koin opsional dan hanya untuk hadiah virtual serta beberapa fitur tambahan.'],
      ['Apakah Sigo punya ruang suara grup?', 'Tidak. Sigo tidak punya ruang grup dan feed publik: percakapan tetap privat berdua dan panggilan bersifat opsional.'],
    ]
  ),

  // ------------------------------------------------------------------- Thai
  page(
    'th', 'brand', 'sigo-chat',
    'Sigo Chat — แชทส่วนตัว 18+ โปรไฟล์ใกล้เคียง และวิดีโอคอล',
    'Sigo Chat (sigochat.com) เป็นแอปสำหรับผู้ใหญ่อายุ 18+ สำหรับแชทส่วนตัว 1 ต่อ 1 กับโปรไฟล์ใกล้เคียง วิดีโอหรือเสียงคอลเสริมได้ และมีระบบแปลภาษา เป็นแอปแยกต่างหาก ไม่ใช่ SUGO',
    'Sigo Chat: แชทส่วนตัวสำหรับผู้ใหญ่ที่อยู่ใกล้เคียง',
    'Sigo Chat เป็นแอปสนทนาส่วนตัวสำหรับผู้ใหญ่อายุ 18 ปีขึ้นไป ค้นพบโปรไฟล์ตามระยะทางโดยประมาณ ข้อความยังเป็นส่วนตัวแบบหนึ่งต่อหนึ่ง และวิดีโอหรือเสียงคอลจะเริ่มเมื่อทั้งสองฝ่ายตกลงเท่านั้น',
    [
      ['โปรไฟล์ใกล้เคียง ไม่ใช่ฟีดสาธารณะ', 'คุณดูโปรไฟล์ผู้ใหญ่ใกล้เคียงที่เรียงตามระยะทางโดยประมาณและกิจกรรมล่าสุด ฟีดสาธารณะและห้องรวมเป็นตัวเลือก, ไลฟ์ก็เปิดได้เมื่อต้องการ เมื่อเปิดโปรไฟล์ บทสนทนาจะอยู่ระหว่างคุณสองคนเท่านั้น'],
      ['ข้อความส่วนตัวและการแปลภาษา', 'ทุกแชทเป็นส่วนตัวแบบหนึ่งต่อหนึ่ง หากคุณพูดคนละภาษา สามารถแปลข้อความในแชทเพื่อลดความเข้าใจผิด รูปและวิดีโอที่แชร์ในแชทจะยังอยู่ในบทสนทนา'],
      ['การโทรเสริมและขอบเขตที่ชัดเจน', 'เสียงและวิดีโอคอลเป็นตัวเลือกเสริมและเริ่มจากแชทเมื่ออีกฝ่ายยินยอม วิดีโอคอลบางรายการแสดงอัตราต่อเหรียญต่อนาทีก่อนเริ่ม คุณเลือกคุยข้อความต่อหรือปฏิเสธสายได้ ตำแหน่งที่แน่นอนไม่แสดง และบล็อกหรือรายงานได้ทุกที่'],
      ['แอปแยกต่างหาก ไม่เกี่ยวข้องกับ SUGO', 'Sigo Chat เผยแพร่โดย LitxTech ที่ sigochat.com Sigo ไม่ใช่ SUGO: SUGO เป็นแอปอีกตัวจากอีกบริษัทที่เน้นห้องเสียงและปาร์ตี้ Sigo ไม่มีความเกี่ยวข้อง ความร่วมมือ หรือการสนับสนุนจาก SUGO หรือแบรนด์ของ SUGO ชื่อที่กล่าวถึงเป็นของเจ้าของแต่ละราย'],
    ],
    [
      ['Sigo Chat เหมือนกับ SUGO ไหม', 'ไม่ Sigo Chat เป็นแอปแยกต่างหากของ LitxTech และไม่มีความเกี่ยวข้อง ไม่ได้รับการสนับสนุนหรือสปอนเซอร์จาก SUGO'],
      ['Sigo Chat ฟรีไหม', 'ฟรี การดูโปรไฟล์ ส่งข้อความ และเริ่มคอลไม่มีค่าใช้จ่าย เหรียญเป็นตัวเลือกเสริมและใช้สำหรับของขวัญเสมือนกับฟีเจอร์เพิ่มเติมบางอย่างเท่านั้น'],
      ['Sigo Chat มีห้องรวมหรือฟีดสาธารณะไหม', 'ไม่มี Sigo Chat เน้นข้อความส่วนตัว 1 ต่อ 1 และการโทรเสริม โดยฟีดสาธารณะและห้องรวมเป็นตัวเลือก'],
    ]
  ),
  page(
    'th', 'vsSugo', 'sigo-ru-sugo',
    'Sigo หรือ SUGO? — สองแอปที่ต่างกันแต่มักสับสน',
    'Sigo และ SUGO เป็นสองแอปที่ต่างกัน: Sigo เน้นแชทส่วนตัว 1 ต่อ 1 และคอลเสริม ส่วน SUGO เป็นแอปห้องเสียงและปาร์ตี้ เปรียบเทียบรูปแบบ การใช้งาน และลิงก์ทางการ',
    'Sigo หรือ SUGO? สองแอปที่ไม่มีความเกี่ยวข้องกัน',
    'ชื่อฟังดูคล้ายกัน แต่ Sigo และ SUGO เป็นคนละแอปที่มีรูปแบบต่างกัน มาดูความต่างและเหตุผลที่ Sigo ไม่มีความเกี่ยวข้องกับ SUGO',
    [
      ['ชื่อคล้ายกัน แต่เป็นคนละผลิตภัณฑ์', 'Sigo Chat เผยแพร่โดย LitxTech (sigochat.com) ส่วน SUGO เป็นแอปแยกต่างหากของอีกบริษัท ชื่อและโลโก้เป็นของเจ้าของแต่ละราย Sigo ไม่ใช่ SUGO และไม่มีความเกี่ยวข้อง การสนับสนุน หรือการสปอนเซอร์จาก SUGO'],
      ['คนละรูปแบบ คนละการใช้งาน', 'หน้าร้านอย่างเป็นทางการอธิบาย SUGO ว่าเป็นแอปแชทเสียงและห้องปาร์ตี้ตามธีมที่ผู้คนเข้าร่วมบทสนทนากลุ่ม Sigo ไปอีกทาง: โปรไฟล์ผู้ใหญ่ใกล้เคียง ข้อความส่วนตัว 1 ต่อ 1 และวิดีโอหรือเสียงคอลเสริม โดยห้องสาธารณะและฟีดเป็นเรื่องเลือกเอง'],
      ['ความเป็นส่วนตัวแบบหนึ่งต่อหนึ่ง', 'บน Sigo บทสนทนาเริ่มจากโปรไฟล์และเป็นส่วนตัว ระยะทางที่แสดงเป็นเพียงค่าประมาณ ใช้งานได้ตั้งแต่อายุ 18 ปี และระบบแปลช่วยเมื่อคนละภาษา การบล็อกและรายงานใช้ได้กับโปรไฟล์ แชท และการโทร'],
      ['เลือกอย่างไรไม่ให้สับสน', 'หากต้องการห้องเสียงตามธีมและปาร์ตี้กลุ่ม ให้ดูแอป SUGO ทางการ หากชอบคุยส่วนตัวสองต่อสองกับผู้ใหญ่ใกล้เคียงและการโทรเสริม ลอง Sigo Chat และตรวจชื่อผู้พัฒนาทุกครั้งก่อนติดตั้ง'],
    ],
    [
      ['Sigo เหมือน SUGO ไหม', 'ไม่ Sigo และ SUGO เป็นคนละแอปจากคนละบริษัท Sigo ไม่มีความเกี่ยวข้อง ไม่ได้รับการสนับสนุนหรือสปอนเซอร์จาก SUGO'],
      ['ทำไมชื่อจึงคล้ายกัน', 'เป็นความบังเอิญของชื่อ: Sigo Chat เป็นแบรนด์ของ LitxTech ที่ sigochat.com ส่วน SUGO เป็นของเจ้าของตัวเอง'],
      ['แอปไหนฟรี', 'Sigo ฟรีสำหรับการแชทและเริ่มคอล เหรียญเป็นตัวเลือกเสริม สำหรับราคาและเงื่อนไขของ SUGO โปรดดูหน้าร้านทางการ'],
    ]
  ),
  page(
    'th', 'sugoAlt', 'thang-lueak-sugo',
    'ทางเลือกแทน SUGO — แชทส่วนตัว 1 ต่อ 1 และคอลเสริมบน Sigo',
    'กำลังมองหาทางเลือกแทน SUGO อยู่ไหม Sigo เป็นแอปแยกต่างหากที่ไม่เกี่ยวข้องกับ SUGO: โปรไฟล์ผู้ใหญ่ใกล้เคียง แชทส่วนตัว 1 ต่อ 1 คอลเสริม และแปลภาษา',
    'ทางเลือกแทน SUGO: แชทส่วนตัว 1 ต่อ 1 กับ Sigo',
    'หากห้องเสียงและปาร์ตี้กลุ่มไม่ใช่สไตล์ของคุณ Sigo เสนอวิธีอื่นในการพบผู้ใหญ่: โปรไฟล์ใกล้เคียง ข้อความส่วนตัวสองต่อสอง และการโทรเมื่อคุณต้องการเท่านั้น',
    [
      ['ทำไมจึงมองหาทางเลือก', 'SUGO เป็นที่รู้จักเรื่องห้องเสียงและปาร์ตี้ตามธีมที่หลายคนรวมตัวกัน รูปแบบนั้นเหมาะกับคนชอบกลุ่ม หากคุณชอบบทสนทนาส่วนตัวที่สงบ Sigo Chat เป็นแอปแยกต่างหากสำหรับ 1 ต่อ 1'],
      ['Sigo มีอะไรบ้าง', 'Sigo แสดงโปรไฟล์ผู้ใหญ่ใกล้เคียงตามระยะทางโดยประมาณ คุณเปิดโปรไฟล์ ส่งข้อความส่วนตัว แล้วคุยต่อด้วยข้อความ เสียง หรือวิดีโอหากอีกฝ่ายตกลง ระบบแปลช่วยให้คุยข้ามภาษาได้ง่ายขึ้น'],
      ['การโทร เหรียญ และความปลอดภัย', 'เสียงและวิดีโอคอลเป็นตัวเลือกเสริม วิดีโอคอลบางรายการแสดงค่าใช้จ่ายต่อนาทีเป็นเหรียญก่อนเริ่ม เหรียญยังใช้สำหรับของขวัญเสมือนและไม่ใช่เงินจริงหรือยอดเงินในธนาคาร อายุขั้นต่ำ 18 ปี มีบล็อกและรายงาน และไม่แชร์ตำแหน่งที่แน่นอน'],
      ['ไม่มีความเกี่ยวข้องกับ SUGO', 'Sigo เผยแพร่โดย LitxTech ที่ sigochat.com Sigo ไม่ใช่ SUGO และไม่มีความเกี่ยวข้อง การสนับสนุน หรือการสปอนเซอร์จาก SUGO ชื่อ SUGO และโลโก้เป็นของเจ้าของ หน้านี้เปรียบเทียบสองรูปแบบอย่างเป็นกลางเพื่อให้คุณเลือก'],
    ],
    [
      ['Sigo เป็นสำเนาของ SUGO ไหม', 'ไม่ Sigo เป็นแอปอิสระของ LitxTech ที่มีผู้พัฒนาและรูปแบบแชทส่วนตัว 1 ต่อ 1 ของตัวเอง และไม่เกี่ยวข้องกับ SUGO'],
      ['ใช้ Sigo ฟรีไหม', 'ฟรี การแชทและเริ่มคอลไม่มีค่าใช้จ่าย เหรียญเป็นตัวเลือกเสริมและใช้สำหรับของขวัญเสมือนกับฟีเจอร์เพิ่มเติมบางอย่าง'],
      ['Sigo มีห้องเสียงรวมไหม', 'ไม่มี Sigo มีห้องรวมได้ถ้าคุณเปิดเอง และฟีดก็เป็นตัวเลือก บทสนทนายังเป็นส่วนตัวแบบสองต่อสองและการโทรเป็นตัวเลือกเสริม'],
    ]
  ),

  // --------------------------------------------------------------- Japanese
  page(
    'ja', 'brand', 'sigo-chat',
    'Sigo Chat — 18歳以上の非公開チャット、近くのプロフィール、通話',
    'Sigo Chat（sigochat.com）は18歳以上の大人向けの非公開1対1チャットアプリです。近くのプロフィール、任意のビデオ・音声通話、翻訳機能を備え、SUGOとは別のアプリです。',
    'Sigo Chat：近くの大人と楽しむ非公開チャット。',
    'Sigo Chatは18歳以上の大人向けの非公開チャットアプリです。プロフィールはおおよその距離で見つかり、メッセージは1対1のまま。ビデオ・音声通話は双方が同意したときだけ始まります。',
    [
      ['公開フィードではなく、近くのプロフィール', '近くの大人のプロフィールを、おおよその距離と最終アクティビティ順に表示します。公開フィード、ライブ配信、グループルームはありません。プロフィールを開いた会話は二人だけのものです。'],
      ['非公開メッセージと翻訳機能', 'チャットはすべて非公開の1対1です。言語が違う場合はチャット内でメッセージを翻訳できるため、誤解を減らせます。チャットで共有した写真や動画はその会話の中に残ります。'],
      ['任意の通話と明確な境界線', '音声・ビデオ通話は任意で、相手の同意があるときだけチャットから始まります。一部のビデオ通話は開始前に1分あたりのコイン料金が表示されます。テキストのまま続けることも、着信を断ることもできます。正確な位置は表示されず、ブロックと通報はどこからでも使えます。'],
      ['別のアプリ、SUGOとの関係なし', 'Sigo ChatはLitxTechがsigochat.comで提供しています。SigoはSUGOではなく、SUGOは別会社が提供する音声ルームとパーティー中心の別アプリです。SigoはSUGOやそのブランドと提携・承認・スポンサー関係がありません。記載の名称は各所有者のものです。'],
    ],
    [
      ['Sigo ChatはSUGOと同じですか？', 'いいえ。Sigo ChatはLitxTechの別アプリで、SUGOとの提携・承認・スポンサー関係はありません。'],
      ['Sigo Chatは無料ですか？', 'はい。閲覧、メッセージ、通話開始は無料です。コインは任意で、バーチャルギフトと一部の追加機能に使います。'],
      ['Sigo Chatにグループルームや公開フィードはありますか？', 'いいえ。Sigo Chatは非公開の1対1メッセージと任意の通話に特化し、公開フィードやグループルームはありません。'],
    ]
  ),
  page(
    'ja', 'vsSugo', 'sigo-to-sugo',
    'SigoとSUGOの違い — 似た名前の別アプリを比較',
    'SigoとSUGOは別のアプリです。Sigoは非公開1対1チャットと任意の通話に特化し、SUGOは音声ルームとパーティー中心のアプリです。形式、目的、公式リンクの違いを比較します。',
    'SigoとSUGO：つながりのない二つのアプリ。',
    '名前は似ていますが、SigoとSUGOは形式の異なる別々のアプリです。違いと、SigoがSUGOと関係ない理由を説明します。',
    [
      ['似た名前、別々の製品', 'Sigo ChatはLitxTech（sigochat.com）のアプリです。SUGOは別会社の独立したアプリで、名称とロゴはそれぞれの所有者に帰属します。SigoはSUGOではなく、提携・承認・スポンサー関係もありません。'],
      ['二つの形式、二つの使い方', '公式ストアの説明では、SUGOは音声チャットとテーマ別パーティールームでグループ会話に参加するアプリとされています。Sigoは別の道をとり、近くの大人のプロフィール、非公開1対1メッセージ、任意のビデオ・音声通話を提供し、公開ルームや公開フィードを持ちません。'],
      ['1対1のプライバシー', 'Sigoでは会話はプロフィールから始まり非公開のままです。表示される距離はおおよそで、18歳以上のみ利用でき、言語が違うときは翻訳機能が役立ちます。ブロックと通報はプロフィール、チャット、通話で使えます。'],
      ['間違えないための選び方', 'テーマ別の音声ルームやグループパーティーが欲しいならSUGOの公式アプリを確認してください。近くの大人と二人で非公開に話し、任意の通話を使いたいならSigo Chatが合います。インストール前に必ず開発者名を確認しましょう。'],
    ],
    [
      ['SigoはSUGOですか？', 'いいえ。SigoとSUGOは別会社の別アプリで、SigoはSUGOとの提携・承認・スポンサー関係がありません。'],
      ['なぜ名前が似ているのですか？', '名前の偶然です。Sigo ChatはLitxTechのブランドで、SUGOは独自の所有者のものです。'],
      ['無料なのはどちらですか？', 'Sigoはチャットと通話開始が無料で、コインは任意です。SUGOの料金と条件は公式ストアページを確認してください。'],
    ]
  ),
  page(
    'ja', 'sugoAlt', 'sugo-no-daitai',
    'SUGOの代替 — Sigoで非公開1対1チャットと任意の通話',
    'SUGOの代替をお探しですか？SigoはSUGOと関係のない別アプリです。近くの大人のプロフィール、非公開1対1チャット、任意の通話、翻訳機能を提供し、18歳以上向けです。',
    'SUGOの代替：Sigoで非公開1対1チャット。',
    '音声ルームやグループパーティーが自分のスタイルでないなら、Sigoは近くの大人と出会う別の方法を提案します。近くのプロフィール、二人だけの非公開メッセージ、そして自分が望むときだけの通話です。',
    [
      ['代替を探す理由', 'SUGOは音声ルームとテーマ別パーティーで複数の人が集まることで知られています。それはグループ好きに向いた形式です。落ち着いた非公開の会話を好むなら、Sigo Chatは1対1のための別アプリです。'],
      ['Sigoの特徴', 'Sigoは近くの大人のプロフィールをおおよその距離で表示します。プロフィールを開いて非公開メッセージを送り、相手が同意すればテキスト・音声・ビデオで続けられます。翻訳機能で言語の壁を越えやすくなります。'],
      ['通話、コイン、安全性', '音声・ビデオ通話は任意で、一部のビデオ通話は開始前に1分あたりのコイン料金が表示されます。コインはバーチャルギフトにも使われ、現金や銀行残高ではありません。18歳以上のみ利用でき、ブロックと通報があり、正確な位置は共有されません。'],
      ['SUGOとの関係なし', 'SigoはLitxTechがsigochat.comで提供しています。SigoはSUGOではなく、SUGOとの提携・承認・スポンサー関係はありません。SUGOの名称とロゴはその所有者のものです。このページは二つの異なる形式を中立的に比較するものです。'],
    ],
    [
      ['SigoはSUGOのコピーですか？', 'いいえ。SigoはLitxTechの独立したアプリで、独自の開発者と1対1非公開チャットの形式を持ち、SUGOと提携関係はありません。'],
      ['Sigoは無料で使えますか？', 'はい。チャットと通話開始は無料で、コインは任意です。バーチャルギフトと一部の追加機能に使います。'],
      ['Sigoにグループ音声ルームはありますか？', 'いいえ。Sigoではグループルームも公開フィードも任意で、会話は二人だけの非公開です。'],
    ]
  ),

  // ----------------------------------------------------------------- Korean
  page(
    'ko', 'brand', 'sigo-chat',
    'Sigo Chat — 18세 이상 비공개 채팅, 주변 프로필, 영상 통화',
    'Sigo Chat(sigochat.com)는 18세 이상 성인을 위한 비공개 1대1 채팅 앱입니다. 주변 프로필, 선택형 영상·음성 통화, 번역 기능을 제공하며 SUGO와는 별개 앱입니다.',
    'Sigo Chat: 주변 성인과 나누는 비공개 채팅.',
    'Sigo Chat은 18세 이상 성인을 위한 비공개 채팅 앱입니다. 프로필은 대략적인 거리로 찾고 메시지는 1대1로 비공개 유지되며, 영상·음성 통화는 양쪽이 동의할 때만 시작됩니다.',
    [
      ['공개 피드가 아닌 주변 프로필', '주변 성인 프로필을 대략적인 거리와 최근 활동 순으로 봅니다. 공개 피드, 라이브 방송, 그룹 방은 없습니다. 프로필을 열면 대화는 두 사람만의 것입니다.'],
      ['비공개 메시지와 번역 기능', '모든 채팅은 1대1 비공개입니다. 언어가 다르면 채팅 안에서 메시지를 번역해 오해를 줄일 수 있습니다. 채팅에서 공유한 사진과 영상은 그 대화 안에 남습니다.'],
      ['선택형 통화와 명확한 경계', '음성·영상 통화는 선택이며 상대의 동의가 있을 때만 채팅에서 시작됩니다. 일부 영상 통화는 시작 전 분당 코인 요금이 표시됩니다. 문자로 계속하거나 통화를 거절할 수 있습니다. 정확한 위치는 표시되지 않고 차단과 신고는 어디서나 가능합니다.'],
      ['별개 앱, SUGO와 무관', 'Sigo Chat은 LitxTech가 sigochat.com에서 제공합니다. Sigo는 SUGO가 아니며, SUGO는 다른 회사의 음성 방과 파티 중심 별개 앱입니다. Sigo는 SUGO 및 그 브랜드와 제휴·승인·후원 관계가 없습니다. 언급된 이름은 각 소유자의 것입니다.'],
    ],
    [
      ['Sigo Chat은 SUGO와 같은 앱인가요?', '아니요. Sigo Chat은 LitxTech의 별개 앱이며 SUGO와 제휴·승인·후원 관계가 없습니다.'],
      ['Sigo Chat은 무료인가요?', '네. 둘러보기, 메시지, 통화 시작은 무료입니다. 코인은 선택이며 가상 선물과 일부 부가 기능에 쓰입니다.'],
      ['Sigo Chat에 그룹 방이나 공개 피드가 있나요?', '없습니다. Sigo Chat은 비공개 1대1 메시지와 선택형 통화에 집중하며 공개 피드와 그룹 방이 없습니다.'],
    ]
  ),
  page(
    'ko', 'vsSugo', 'sigo-wa-sugo',
    'Sigo와 SUGO 차이 — 이름은 비슷하지만 다른 앱',
    'Sigo와 SUGO는 다른 앱입니다. Sigo는 비공개 1대1 채팅과 선택형 통화에 집중하고, SUGO는 음성 방과 파티 중심 앱입니다. 형식, 목적, 공식 링크의 차이를 비교합니다.',
    'Sigo와 SUGO: 서로 관련 없는 두 앱.',
    '이름은 비슷하지만 Sigo와 SUGO는 형식이 다른 별개의 앱입니다. 차이와 Sigo가 SUGO와 무관한 이유를 알아보세요.',
    [
      ['비슷한 이름, 별개 제품', 'Sigo Chat은 LitxTech(sigochat.com)가 제공합니다. SUGO는 다른 회사의 별개 앱이며 이름과 로고는 각 소유자에게 있습니다. Sigo는 SUGO가 아니고 제휴·승인·후원 관계도 없습니다.'],
      ['두 형식, 두 용도', '공식 스토어 설명에 따르면 SUGO는 음성 채팅과 테마 파티룸에서 그룹 대화에 참여하는 앱입니다. Sigo는 다른 길을 택합니다. 주변 성인 프로필, 비공개 1대1 메시지, 선택형 영상·음성 통화를 제공하며 공개 방과 공개 피드는 없습니다.'],
      ['1대1 개인정보 보호', 'Sigo에서 대화는 프로필에서 시작해 비공개로 유지됩니다. 표시되는 거리는 대략적이고 18세 이상만 이용하며, 언어가 다를 때 번역 기능이 도움이 됩니다. 차단과 신고는 프로필, 채팅, 통화에서 작동합니다.'],
      ['헷갈리지 않는 선택법', '테마 음성 방과 그룹 파티를 원하면 공식 SUGO 앱을 확인하세요. 주변 성인과 둘만 비공개로 대화하고 선택형 통화를 원하면 Sigo Chat을 사용해 보세요. 설치 전에 항상 개발자 이름을 확인하세요.'],
    ],
    [
      ['Sigo는 SUGO인가요?', '아니요. Sigo와 SUGO는 다른 회사의 다른 앱이며 Sigo는 SUGO와 제휴·승인·후원 관계가 없습니다.'],
      ['이름이 비슷한 이유는요?', '이름이 우연히 비슷할 뿐입니다. Sigo Chat은 LitxTech의 브랜드이고 SUGO는 자체 소유자의 것입니다.'],
      ['어느 것이 무료인가요?', 'Sigo는 채팅과 통화 시작이 무료이고 코인은 선택입니다. SUGO의 요금과 조건은 공식 스토어 페이지를 확인하세요.'],
    ]
  ),
  page(
    'ko', 'sugoAlt', 'sugo-daean',
    'SUGO 대안 — Sigo에서 비공개 1대1 채팅과 선택형 통화',
    'SUGO 대안을 찾나요? Sigo는 SUGO와 관련 없는 별개 앱입니다. 주변 성인 프로필, 비공개 1대1 채팅, 선택형 통화, 번역 기능을 제공합니다.',
    'SUGO 대안: Sigo에서 비공개 1대1 채팅.',
    '음성 방과 그룹 파티가 스타일이 아니라면 Sigo는 주변 성인을 만나는 다른 방법을 제안합니다. 주변 프로필, 둘만의 비공개 메시지, 원할 때만 시작하는 통화입니다.',
    [
      ['대안을 찾는 이유', 'SUGO는 음성 방과 테마 파티에서 여러 사람이 모이는 것으로 알려져 있습니다. 그런 형식은 그룹을 좋아하는 사람에게 맞습니다. 조용하고 비공개 대화를 선호한다면 Sigo Chat은 1대1을 위한 별개 앱입니다.'],
      ['Sigo가 제공하는 것', 'Sigo는 주변 성인 프로필을 대략적인 거리로 보여 줍니다. 프로필을 열고 비공개 메시지를 보낸 뒤 상대가 동의하면 문자·음성·영상으로 이어 갑니다. 번역 기능으로 언어 장벽을 넘기 쉽습니다.'],
      ['통화, 코인, 안전', '음성·영상 통화는 선택이며 일부 영상 통화는 시작 전 분당 코인 요금이 표시됩니다. 코인은 가상 선물에도 쓰이며 실제 돈이나 은행 잔고가 아닙니다. 18세 이상만 이용하고 차단·신고가 있으며 정확한 위치는 공유되지 않습니다.'],
      ['SUGO와 무관', 'Sigo는 LitxTech가 sigochat.com에서 제공합니다. Sigo는 SUGO가 아니며 SUGO와 제휴·승인·후원 관계가 없습니다. SUGO 이름과 로고는 그 소유자의 것입니다. 이 페이지는 서로 다른 두 형식을 중립적으로 비교합니다.'],
    ],
    [
      ['Sigo는 SUGO의 복사본인가요?', '아니요. Sigo는 LitxTech의 독자 앱으로 자체 개발자와 비공개 1대1 채팅 형식을 가지며 SUGO와 제휴하지 않습니다.'],
      ['Sigo를 무료로 쓸 수 있나요?', '네. 채팅과 통화 시작은 무료이고 코인은 선택입니다. 가상 선물과 일부 추가 기능에 사용합니다.'],
      ['Sigo에 그룹 음성 방이 있나요?', '없습니다. Sigo에는 그룹 방과 공개 피드는 선택이고, 대화는 둘만의 비공개로 유지되며 통화는 선택입니다.'],
    ]
  ),

  // ---------------------------------------------------------------- Chinese
  page(
    'zh', 'brand', 'sigo-chat',
    'Sigo Chat — 18+ 私密聊天、附近资料与视频通话',
    'Sigo Chat（sigochat.com）是面向 18 岁以上成年人的私密 1 对 1 聊天应用，提供附近资料、可选视频或语音通话以及翻译功能，是与 SUGO 不同的独立应用。',
    'Sigo Chat：与附近成年人进行私密聊天。',
    'Sigo Chat 是面向 18 岁以上成年人的私密聊天应用。资料按大致距离发现，消息保持一对一的私密状态，视频或语音通话只有在双方同意后才开始。',
    [
      ['附近资料，而非公开动态', '你按大致距离和最近活跃时间浏览附近成年人的资料。这里的动态、直播和群组房间都是可选功能：打开资料后，对话只属于你们两个人。'],
      ['私密消息与翻译功能', '每个聊天都是一对一的私密对话。如果语言不同，可以在聊天中翻译消息，减少误解。在聊天中分享的照片和视频会保留在该对话里。'],
      ['可选通话与清晰边界', '语音和视频通话是可选的，需经对方同意并从聊天中发起。部分视频通话在开始前显示每分钟金币费率；你可以继续文字聊天或拒接。精确位置从不显示，屏蔽和举报在资料、聊天和通话中都可用。'],
      ['独立应用，与 SUGO 没有关联', 'Sigo Chat 由 LitxTech 在 sigochat.com 提供。Sigo 不是 SUGO：SUGO 是另一家公司以语音房间和派对为主的另一款应用。Sigo 与 SUGO 及其品牌没有关联、背书或赞助关系；文中提及的名称归各自所有者所有。'],
    ],
    [
      ['Sigo Chat 和 SUGO 是同一个应用吗？', '不是。Sigo Chat 是 LitxTech 的独立应用，与 SUGO 没有关联、背书或赞助关系。'],
      ['Sigo Chat 免费吗？', '免费。浏览资料、发送消息和发起通话均免费。金币是可选功能，用于虚拟礼物和部分额外功能。'],
      ['Sigo Chat 有群组房间或公开动态吗？', '没有。Sigo Chat 专注于私密一对一的聊天和可选通话，动态和群组房间都是可选功能。'],
    ]
  ),
  page(
    'zh', 'vsSugo', 'sigo-haishi-sugo',
    'Sigo 和 SUGO 的区别 — 名字相似的两款不同应用',
    'Sigo 和 SUGO 是两款不同的应用：Sigo 专注于私密一对一的聊天和可选通话；SUGO 是以语音房间和派对为主的应用。比较两者的形式、用途和官方链接，仅限 18 岁以上。',
    'Sigo 和 SUGO：两款毫无关联的应用。',
    '名字听起来相似，但 Sigo 和 SUGO 是形式不同的独立应用。下面说明它们的区别，以及 Sigo 与 SUGO 没有关系的原因。',
    [
      ['相似的名字，独立的产品', 'Sigo Chat 由 LitxTech 在 sigochat.com 提供。SUGO 是另一家公司的独立应用，其名称和标志归各自所有者所有。Sigo 不是 SUGO，也没有关联、背书或赞助关系。'],
      ['两种形式，两种用途', '官方商店介绍将 SUGO 描述为语音聊天和主题派对房间应用，人们在其中加入群组对话。Sigo 走另一条路：附近成年人的资料、私密一对一消息以及可选的视频或语音通话，没有公开房间和公开动态。'],
      ['一对一的隐私', '在 Sigo 上，对话从资料开始并保持私密。显示的距离是大致的，仅限 18 岁以上使用，内置翻译有助于不同语言交流。屏蔽和举报适用于资料、聊天和通话。'],
      ['如何选择而不混淆', '如果你想要主题语音房间和群组派对，请查看官方 SUGO 应用。如果你更喜欢与附近成年人进行两人私密对话和可选通话，可以试试 Sigo Chat。安装前请务必核对开发者名称。'],
    ],
    [
      ['Sigo 是 SUGO 吗？', '不是。Sigo 和 SUGO 是不同公司的不同应用，Sigo 与 SUGO 没有关联、背书或赞助关系。'],
      ['为什么名字相似？', '这是名称上的巧合：Sigo Chat 是 LitxTech 在 sigochat.com 的品牌，而 SUGO 归其自身所有者所有。'],
      ['哪款应用免费？', 'Sigo 聊天和发起通话免费，金币是可选的。SUGO 的价格和条款请查看其官方商店页面。'],
    ]
  ),
  page(
    'zh', 'sugoAlt', 'sugo-tidao',
    'SUGO 替代选择 — Sigo 上的私密一对一聊天与可选通话',
    '在找 SUGO 的替代品吗？Sigo 是与 SUGO 没有关联的独立应用，提供附近成年人资料、私密一对一聊天、可选通话和内置翻译功能，仅限 18 岁以上成年人使用，Sigo 的动态和群组房间都是可选功能。',
    'SUGO 的替代选择：在 Sigo 进行私密一对一聊天。',
    '如果语音房间和群组派对不符合你的风格，Sigo 提供了认识附近成年人的另一种方式：附近资料、两人私密消息，以及只在你愿意时开始的通话。',
    [
      ['为什么要寻找替代品', 'SUGO 以语音房间和主题派对闻名，多人会在其中聚集。这种形式适合喜欢群组的人。如果你更喜欢安静私密的对话，Sigo Chat 是一款专注一对一的独立应用。'],
      ['Sigo 提供什么', 'Sigo 按大致距离显示附近成年人的资料。你打开资料、发送私密消息，如果对方同意，可以用文字、语音或视频继续。内置翻译让跨语言交流更容易。'],
      ['通话、金币与安全', '语音和视频通话是可选的；部分视频通话在开始前显示每分钟金币费率。金币也用于虚拟礼物，并非真实货币或银行余额。最低年龄为 18 岁，提供屏蔽和举报，精确位置从不共享。'],
      ['与 SUGO 没有关联', 'Sigo 由 LitxTech 在 sigochat.com 提供。Sigo 不是 SUGO，与 SUGO 没有关联、认可或赞助关系；SUGO 的名称和标志归其所有者所有。本页中立比较两种不同形式，帮助你选择。'],
    ],
    [
      ['Sigo 是 SUGO 的复制品吗？', '不是。Sigo 是 LitxTech 的独立应用，拥有自己的开发者和私密一对一聊天形式，与 SUGO 没有关联。'],
      ['可以免费使用 Sigo 吗？', '可以。聊天和发起通话免费；金币是可选的，仅用于虚拟礼物和部分额外功能。'],
      ['Sigo 有群组语音房间吗？', '群组房间和动态都是可选功能：对话默认保持两人私密，通话也是可选的。'],
    ]
  ),

  // ----------------------------------------------------------------- Malay
  page(
    'ms', 'brand', 'sigo-chat',
    'Sigo Chat — chat peribadi 18+, profil berdekatan dan panggilan video',
    'Sigo Chat (sigochat.com) ialah apl 18+ untuk chat peribadi 1v1 dengan profil berdekatan, panggilan video atau suara pilihan dan terjemahan. Apl berasingan, bukan SUGO.',
    'Sigo Chat: chat peribadi untuk orang dewasa berdekatan.',
    'Sigo Chat ialah apl perbualan peribadi untuk orang dewasa 18+. Profil ditemui mengikut jarak anggaran, mesej kekal peribadi satu lawan satu, dan panggilan video atau suara hanya bermula apabila kedua-duanya bersetuju.',
    [
      ['Profil berdekatan, bukan suapan awam', 'Anda melayari profil orang dewasa berdekatan mengikut jarak anggaran dan aktiviti terakhir. Suapan adalah pilihan, siaran langsung atau bilik kumpulan: selepas membuka profil, perbualan kekal antara anda berdua sahaja.'],
      ['Mesej peribadi dan terjemahan', 'Setiap sembang adalah peribadi dan satu lawan satu. Jika bahasa anda berbeza, mesej boleh diterjemah dalam chat untuk mengurangkan salah faham. Foto dan video yang dikongsi dalam chat kekal dalam perbualan itu.'],
      ['Panggilan pilihan dan sempadan jelas', 'Panggilan suara dan video adalah pilihan dan bermula dari chat dengan persetujuan orang lain. Sesetengah panggilan video memaparkan kadar seminit dalam syiling sebelum bermula; anda boleh terus menaip atau menolak panggilan. Lokasi tepat tidak pernah dipaparkan, dan sekat atau lapor tersedia di semua tempat.'],
      ['Apl berasingan, tiada kaitan dengan SUGO', 'Sigo Chat diterbitkan oleh LitxTech di sigochat.com. Sigo bukan SUGO: SUGO ialah apl lain daripada syarikat berbeza yang memfokuskan bilik suara dan parti. Sigo tiada kaitan, perkongsian atau tajaan daripada SUGO atau jenamanya; nama yang disebut milik pemilik masing-masing.'],
    ],
    [
      ['Adakah Sigo Chat sama dengan SUGO?', 'Tidak. Sigo Chat ialah apl berasingan daripada LitxTech dan tidak bergabung, disokong atau ditaja oleh SUGO.'],
      ['Adakah Sigo Chat percuma?', 'Ya. Melayari profil, menghantar mesej dan memulakan panggilan adalah percuma. Syiling adalah pilihan dan hanya untuk hadiah maya serta tambahan terpilih.'],
      ['Adakah Sigo Chat mempunyai bilik kumpulan atau suapan awam?', 'Tidak. Sigo Chat memberi tumpuan pada mesej peribadi 1v1 dan panggilan pilihan, dengan suapan dan bilik kumpulan yang boleh dipilih.'],
    ]
  ),
  page(
    'ms', 'vsSugo', 'sigo-atau-sugo',
    'Sigo atau SUGO? — Dua apl berbeza yang sering dikelirukan',
    'Sigo dan SUGO ialah dua apl berbeza: Sigo menekankan chat peribadi 1v1 dan panggilan pilihan; SUGO ialah apl bilik suara dan parti. Bandingkan format, kegunaan dan pautan rasmi.',
    'Sigo atau SUGO? Dua apl yang tiada kaitan antara satu sama lain.',
    'Nama kedengaran serupa, tetapi Sigo dan SUGO ialah dua apl berasingan dengan format berbeza. Ini perbezaannya dan sebab Sigo tiada kaitan dengan SUGO.',
    [
      ['Nama serupa, produk berasingan', 'Sigo Chat diterbitkan oleh LitxTech (sigochat.com). SUGO ialah apl berasingan daripada syarikat lain; nama dan logonya milik pemilik masing-masing. Sigo bukan SUGO dan tiada kaitan, sokongan atau tajaan daripada SUGO.'],
      ['Dua format, dua kegunaan', 'Penyenaraian rasmi di kedai menerangkan SUGO sebagai apl sembang suara dan bilik parti bertema tempat orang menyertai perbualan kumpulan. Sigo memilih jalan lain: profil orang dewasa berdekatan, mesej peribadi 1v1 dan panggilan video atau suara pilihan, dengan bilik serta suapan yang boleh dipilih.'],
      ['Privasi satu lawan satu', 'Di Sigo, perbualan bermula daripada profil dan kekal peribadi. Jarak yang dipaparkan adalah anggaran, akses 18+, dan terjemahan terbina membantu apabila bahasa berbeza. Sekat dan lapor berfungsi dalam profil, chat dan panggilan.'],
      ['Cara memilih tanpa keliru', 'Jika anda mencari bilik suara bertema dan parti kumpulan, lihat apl rasmi SUGO. Jika anda lebih suka perbualan peribadi berdua dengan orang dewasa berdekatan dan panggilan pilihan, cuba Sigo Chat. Sentiasa semak nama pembangun sebelum memasang apl.'],
    ],
    [
      ['Adakah Sigo ialah SUGO?', 'Tidak. Sigo dan SUGO ialah dua apl berbeza daripada syarikat berbeza; Sigo tidak bergabung, disokong atau ditaja oleh SUGO.'],
      ['Mengapa namanya serupa?', 'Itu kebetulan nama: Sigo Chat ialah jenama LitxTech di sigochat.com, manakala SUGO milik pemiliknya sendiri.'],
      ['Apl mana yang percuma?', 'Sigo percuma untuk bersembang dan memulakan panggilan; syiling adalah pilihan. Untuk harga dan syarat SUGO, rujuk halaman rasminya di kedai apl.'],
    ]
  ),
  page(
    'ms', 'sugoAlt', 'alternatif-sugo',
    'Alternatif SUGO — chat peribadi 1v1 dan panggilan pilihan di Sigo',
    'Mencari alternatif SUGO? Sigo ialah apl berasingan tanpa kaitan dengan SUGO: profil orang dewasa berdekatan, chat peribadi 1v1, panggilan pilihan dan terjemahan.',
    'Alternatif SUGO: chat peribadi 1v1 dengan Sigo.',
    'Jika bilik suara dan parti kumpulan bukan gaya anda, Sigo menawarkan cara lain untuk bertemu orang dewasa: profil berdekatan, mesej peribadi berdua dan panggilan hanya apabila anda mahu.',
    [
      ['Mengapa mencari alternatif', 'SUGO dikenali kerana bilik suara dan parti bertema tempat beberapa orang berkumpul. Format itu sesuai untuk yang suka suasana kumpulan. Jika anda lebih suka perbualan tenang dan peribadi, Sigo Chat ialah apl berasingan untuk 1v1.'],
      ['Apa yang ditawarkan Sigo', 'Sigo memaparkan profil orang dewasa berdekatan mengikut jarak anggaran. Anda membuka profil, menghantar mesej peribadi dan menyambung melalui teks, suara atau video jika orang lain setuju. Terjemahan terbina memudahkan perbualan merentas bahasa.'],
      ['Panggilan, syiling dan keselamatan', 'Panggilan suara dan video adalah pilihan; sesetengah panggilan video memaparkan kadar seminit dalam syiling sebelum bermula. Syiling juga untuk hadiah maya dan bukan wang sebenar atau baki bank. Umur minimum 18 tahun, sekat dan lapor tersedia, dan lokasi tepat tidak pernah dikongsi.'],
      ['Tiada kaitan dengan SUGO', 'Sigo diterbitkan oleh LitxTech di sigochat.com. Sigo bukan SUGO dan tiada kaitan, sokongan atau tajaan daripada SUGO; nama SUGO dan logonya milik pemiliknya. Halaman ini membandingkan dua format berbeza supaya anda boleh memilih.'],
    ],
    [
      ['Adakah Sigo tiruan SUGO?', 'Tidak. Sigo ialah apl bebas daripada LitxTech dengan pembangun dan format chat peribadi 1v1 sendiri; ia tidak bergabung dengan SUGO.'],
      ['Bolehkah menggunakan Sigo secara percuma?', 'Ya. Bersembang dan memulakan panggilan adalah percuma; syiling adalah pilihan dan hanya untuk hadiah maya serta beberapa tambahan.'],
      ['Adakah Sigo mempunyai bilik suara kumpulan?', 'Tidak. Sigo bilik kumpulan adalah pilihan dan suapan awam: perbualan kekal peribadi berdua dan panggilan adalah pilihan.'],
    ]
  ),

  // ---------------------------------------------------------------- Persian
  page(
    'fa', 'brand', 'sigo-chat',
    'Sigo Chat — چت خصوصی ۱۸+، پروفایل نزدیک و تماس ویدیویی',
    'Sigo Chat (sigochat.com) برنامه‌ای برای بزرگسالان ۱۸+ است: چت خصوصی ۱ به ۱ با پروفایل‌های نزدیک، تماس ویدیویی یا صوتی اختیاری و ترجمه. برنامه‌ای جداگانه، نه SUGO.',
    'Sigo Chat: چت خصوصی برای بزرگسالان نزدیک.',
    'Sigo Chat برنامه گفت‌وگوی خصوصی برای بزرگسالان ۱۸ سال به بالاست. پروفایل‌ها با فاصله تقریبی پیدا می‌شوند، پیام‌ها خصوصی و یک‌به‌یک می‌مانند و تماس ویدیویی یا صوتی فقط با موافقت هر دو طرف شروع می‌شود.',
    [
      ['پروفایل نزدیک، نه فید عمومی', 'پروفایل بزرگسالان نزدیک را بر اساس فاصله تقریبی و آخرین فعالیت می‌بینید. فید عمومی، پخش زنده یا اتاق گروهی وجود ندارد: پس از باز کردن پروفایل، گفت‌وگو فقط بین دو نفر شما می‌ماند.'],
      ['پیام خصوصی و ترجمه', 'هر چت خصوصی و یک‌به‌یک است. اگر زبانتان متفاوت باشد، پیام‌ها داخل چت ترجمه می‌شوند تا سوءتفاهم کمتر شود. عکس و ویدیوی ارسالی در چت داخل همان گفت‌وگو باقی می‌ماند.'],
      ['تماس اختیاری و مرزهای روشن', 'تماس صوتی و ویدیویی اختیاری است و از داخل چت با رضایت طرف مقابل شروع می‌شود. برخی تماس‌های ویدیویی پیش از شروع نرخ هر دقیقه به سکه را نشان می‌دهند؛ می‌توانید به نوشتن ادامه دهید یا تماس را رد کنید. موقعیت دقیق هرگز نمایش داده نمی‌شود و مسدودسازی و گزارش همه‌جا در دسترس است.'],
      ['برنامه جداگانه، بدون ارتباط با SUGO', 'Sigo Chat را LitxTech در sigochat.com منتشر می‌کند. Sigo همان SUGO نیست: SUGO برنامه‌ای دیگر از شرکتی دیگر با تمرکز بر اتاق‌های صوتی و مهمانی است. Sigo هیچ ارتباط، همکاری یا حمایت مالی از SUGO یا برندهایش ندارد؛ نام‌های ذکرشده متعلق به مالکان خود هستند.'],
    ],
    [
      ['آیا Sigo Chat همان SUGO است؟', 'نه. Sigo Chat برنامه‌ای جداگانه از LitxTech است و هیچ ارتباط، تأیید یا حمایت مالی با SUGO ندارد.'],
      ['آیا Sigo Chat رایگان است؟', 'بله. مرور پروفایل، ارسال پیام و شروع تماس رایگان است. سکه‌ها اختیاری‌اند و فقط برای هدایای مجازی و برخی امکانات اضافه به کار می‌روند.'],
      ['آیا Sigo Chat اتاق گروهی یا فید عمومی دارد؟', 'نه. Sigo Chat بر پیام خصوصی ۱ به ۱ و تماس اختیاری تمرکز دارد و فید عمومی یا اتاق گروهی ندارد.'],
    ]
  ),
  page(
    'fa', 'vsSugo', 'sigo-ya-sugo',
    'Sigo یا SUGO؟ — دو برنامه متفاوت که اشتباه گرفته می‌شوند',
    'Sigo و SUGO دو برنامه متفاوت‌اند: Sigo بر چت خصوصی ۱ به ۱ و تماس اختیاری تمرکز دارد؛ SUGO برنامه اتاق‌های صوتی و مهمانی است. فرمت، کاربرد و لینک‌های رسمی را مقایسه کنید.',
    'Sigo یا SUGO؟ دو برنامه که هیچ ارتباطی با هم ندارند.',
    'نام‌ها شبیه هم به نظر می‌رسند، اما Sigo و SUGO دو برنامه جداگانه با قالب‌های متفاوت‌اند. تفاوت‌ها و دلیل نداشتن ارتباط Sigo با SUGO را ببینید.',
    [
      ['نام‌های مشابه، محصولات جداگانه', 'Sigo Chat را LitxTech در sigochat.com منتشر می‌کند. SUGO برنامه‌ای جداگانه از شرکتی دیگر است؛ نام و نشان آن متعلق به مالکان خود است. Sigo همان SUGO نیست و هیچ ارتباط، حمایت یا حمایت مالی از SUGO ندارد.'],
      ['دو قالب، دو کاربرد', 'صفحات رسمی فروشگاه SUGO را برنامه چت صوتی و اتاق‌های مهمانی موضوعی توصیف می‌کنند که افراد در گفت‌وگوهای گروهی به آن می‌پیوندند. Sigo راه دیگری می‌رود: پروفایل بزرگسالان نزدیک، پیام خصوصی ۱ به ۱ و تماس ویدیویی یا صوتی اختیاری، بدون اتاق عمومی و فید عمومی اختیاری.'],
      ['حریم خصوصی یک‌به‌یک', 'در Sigo گفت‌وگو از پروفایل شروع می‌شود و خصوصی می‌ماند. فاصله نمایش‌داده‌شده تقریبی است، دسترسی از ۱۸ سال به بالاست و ترجمه داخلی در زبان‌های متفاوت کمک می‌کند. مسدودسازی و گزارش در پروفایل، چت و تماس کار می‌کند.'],
      ['چگونه بدون اشتباه انتخاب کنیم', 'اگر اتاق‌های صوتی موضوعی و مهمانی گروهی می‌خواهید، برنامه رسمی SUGO را ببینید. اگر گفت‌وگوی خصوصی دو نفره با بزرگسالان نزدیک و تماس اختیاری را ترجیح می‌دهید، Sigo Chat را امتحان کنید. پیش از نصب همیشه نام توسعه‌دهنده را بررسی کنید.'],
    ],
    [
      ['آیا Sigo همان SUGO است؟', 'نه. Sigo و SUGO دو برنامه متفاوت از دو شرکت متفاوت‌اند؛ Sigo هیچ ارتباط، حمایت یا حمایت مالی از SUGO ندارد.'],
      ['چرا نام‌ها شبیه هم‌اند؟', 'این تشابه نام تصادفی است: Sigo Chat برند LitxTech در sigochat.com است، در حالی که SUGO متعلق به مالک خودش است.'],
      ['کدام برنامه رایگان است؟', 'Sigo برای چت و شروع تماس رایگان است؛ سکه‌ها اختیاری‌اند. برای قیمت‌ها و شرایط SUGO صفحه رسمی آن در فروشگاه را ببینید.'],
    ]
  ),
  page(
    'fa', 'sugoAlt', 'jaygozin-sugo',
    'جایگزین SUGO — چت خصوصی ۱ به ۱ و تماس اختیاری در Sigo',
    'به دنبال جایگزینی برای SUGO هستید؟ Sigo برنامه‌ای جداگانه بدون ارتباط با SUGO است: پروفایل بزرگسالان نزدیک، چت خصوصی ۱ به ۱، تماس اختیاری و ترجمه.',
    'جایگزین SUGO: چت خصوصی ۱ به ۱ با Sigo.',
    'اگر اتاق‌های صوتی و مهمانی‌های گروهی سبک شما نیست، Sigo روش دیگری برای آشنایی با بزرگسالان پیشنهاد می‌کند: پروفایل‌های نزدیک، پیام خصوصی دو نفره و تماس فقط وقتی خودتان بخواهید.',
    [
      ['چرا به دنبال جایگزین باشیم', 'SUGO به خاطر اتاق‌های صوتی و مهمانی‌های موضوعی که چند نفر در آن جمع می‌شوند شناخته می‌شود. این قالب برای علاقه‌مندان به گروه مناسب است. اگر گفت‌وگوی آرام و خصوصی را ترجیح می‌دهید، Sigo Chat برنامه‌ای جداگانه برای ۱ به ۱ است.'],
      ['Sigo چه چیزی ارائه می‌دهد', 'Sigo پروفایل بزرگسالان نزدیک را بر اساس فاصله تقریبی نشان می‌دهد. شما پروفایل را باز می‌کنید، پیام خصوصی می‌فرستید و اگر طرف مقابل موافق باشد با متن، صدا یا ویدیو ادامه می‌دهید. ترجمه داخلی گفت‌وگو بین زبان‌ها را آسان‌تر می‌کند.'],
      ['تماس، سکه و امنیت', 'تماس صوتی و ویدیویی اختیاری است؛ برخی تماس‌های ویدیویی پیش از شروع نرخ هر دقیقه به سکه را نشان می‌دهند. سکه‌ها برای هدایای مجازی هم به کار می‌روند و نه پول واقعی‌اند و نه موجودی بانکی. حداقل سن ۱۸ سال است، مسدودسازی و گزارش وجود دارد و موقعیت دقیق هرگز به اشتراک گذاشته نمی‌شود.'],
      ['هیچ ارتباطی با SUGO', 'Sigo را LitxTech در sigochat.com منتشر می‌کند. Sigo همان SUGO نیست و هیچ ارتباط، تأیید یا حمایت مالی از SUGO ندارد؛ نام SUGO و نشان‌هایش متعلق به مالک آن است. این صفحه دو قالب متفاوت را بی‌طرفانه مقایسه می‌کند.'],
    ],
    [
      ['آیا Sigo کپی SUGO است؟', 'نه. Sigo برنامه‌ای مستقل از LitxTech با توسعه‌دهنده و قالب چت خصوصی ۱ به ۱ خودش است و با SUGO ارتباط ندارد.'],
      ['آیا می‌توان از Sigo رایگان استفاده کرد؟', 'بله. چت و شروع تماس رایگان است؛ سکه‌ها اختیاری‌اند و برای هدایای مجازی و برخی امکانات اضافه به کار می‌روند.'],
      ['آیا Sigo اتاق صوتی گروهی دارد؟', 'نه. Sigo اتاق گروهی و فید عمومی اختیاری است: گفت‌وگوها خصوصی دو نفره می‌مانند و تماس اختیاری است.'],
    ]
  ),
];
