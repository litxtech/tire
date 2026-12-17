// Neighbourhood (mahalle / barrio / quartier / Kiez) landing pages one level
// below districts: /{lang}/{country}/{city}/{district}/{neighborhood}/.
// Curated real neighbourhood names across all 17 languages, with explicit
// Latin slugs so non-Latin scripts still get readable URLs.

import { DISTRICTS, buildLocalizedCopy, districtPath } from './districts.mjs';
import { CITIES } from './cities.mjs';
import { buildTrNeighborhoodCopy } from './local-copy-tr.mjs';

const n = (slug, name) => ({ slug, name });

// Key format: `${language}|${countrySlug}/${citySlug}/${districtSlug}`.
export const NEIGHBORHOOD_SETS = {
  // Türkiye — Turkish
  'tr|turkiye/istanbul/kadikoy': [
    n('caferaga', 'Caferağa'), n('osmanaga', 'Osmanağa'), n('fenerbahce', 'Fenerbahçe'),
  ],
  'tr|turkiye/istanbul/besiktas': [
    n('levent', 'Levent'), n('bebek', 'Bebek'), n('ortakoy', 'Ortaköy'),
  ],
  'tr|turkiye/istanbul/uskudar': [
    n('kuzguncuk', 'Kuzguncuk'), n('beylerbeyi', 'Beylerbeyi'), n('cengelkoy', 'Çengelköy'),
  ],
  'tr|turkiye/ankara/cankaya': [
    n('kizilay', 'Kızılay'), n('ayranci', 'Ayrancı'), n('gaziosmanpasa', 'Gaziosmanpaşa'),
  ],
  'tr|turkiye/izmir/karsiyaka': [
    n('bostanli', 'Bostanlı'), n('mavisehir', 'Mavişehir'), n('semikler', 'Şemikler'),
  ],
  'tr|turkiye/izmir/bornova': [
    n('evka-3', 'Evka 3'), n('kazimdirik', 'Kazımdirik'), n('erzene', 'Erzene'),
  ],
  'tr|turkiye/bursa/nilufer': [
    n('ozluce', 'Özlüce'), n('gorukle', 'Görükle'), n('irfaniye', 'İrfaniye'),
  ],
  'tr|turkiye/bursa/osmangazi': [
    n('cekirge', 'Çekirge'), n('hamitler', 'Hamitler'), n('demirtas', 'Demirtaş'),
  ],
  'tr|turkiye/antalya/muratpasa': [
    n('ucgen', 'Üçgen'), n('sirinyali', 'Şirinyalı'), n('yesilbahce', 'Yeşilbahçe'),
  ],
  'tr|turkiye/antalya/konyaalti': [
    n('liman', 'Liman'), n('arapsuyu', 'Arapsuyu'), n('uncali', 'Uncalı'),
  ],
  'tr|turkiye/konya/selcuklu': [
    n('bosna-hersek', 'Bosna Hersek'), n('sancak', 'Sancak'), n('aydinlikevler', 'Aydınlıkevler'),
  ],
  'tr|turkiye/konya/meram': [
    n('yaka', 'Yaka'), n('caybasi', 'Çaybaşı'), n('havzan', 'Havzan'),
  ],
  'tr|turkiye/konya/karatay': [
    n('fetih', 'Fetih'), n('keykubat', 'Keykubat'), n('tatlicak', 'Tatlıcak'),
  ],
  'tr|turkiye/mersin/yenisehir': [
    n('limonluk', 'Limonluk'), n('palmiye', 'Palmiye'), n('bahcelievler', 'Bahçelievler'),
  ],
  'tr|turkiye/mersin/mezitli': [
    n('tece', 'Tece'), n('davultepe', 'Davultepe'), n('viransehir', 'Viranşehir'),
  ],
  'tr|turkiye/mersin/akdeniz': [
    n('mescit', 'Mescit'), n('camiserif', 'Camişerif'), n('karaduvar', 'Karaduvar'),
  ],
  'tr|turkiye/eskisehir/odunpazari': [
    n('akarbasi', 'Akarbaşı'), n('visnelik', 'Vişnelik'), n('buyukdere', 'Büyükdere'),
  ],
  'tr|turkiye/eskisehir/tepebasi': [
    n('hosnudiye', 'Hoşnudiye'), n('istiklal', 'İstiklal'), n('kilicarslan', 'Kılıçarslan'),
  ],
  'tr|turkiye/trabzon/ortahisar': [
    n('degirmendere', 'Değirmendere'), n('comlekci', 'Çömlekçi'), n('erdogdu', 'Erdoğdu'),
    n('soguksu', 'Soğuksu'),
  ],
  'tr|turkiye/trabzon/akcaabat': [
    n('sogutlu', 'Söğütlü'), n('yaylacik', 'Yaylacık'), n('orta-mahalle', 'Orta Mahalle'),
  ],
  'tr|turkiye/trabzon/yomra': [
    n('kasustu', 'Kaşüstü'), n('camliyurt', 'Çamlıyurt'), n('oymalitepe', 'Oymalıtepe'),
  ],
  'tr|almanya/berlin/kreuzberg': [
    n('bergmannkiez', 'Bergmannkiez'), n('graefekiez', 'Graefekiez'), n('wrangelkiez', 'Wrangelkiez'),
  ],

  // Philippines — English
  'en|philippines/manila/ermita': [
    n('padre-faura', 'Padre Faura'), n('remedios', 'Remedios'), n('luneta', 'Luneta'),
  ],
  'en|philippines/manila/malate': [
    n('malate', 'Malate'), n('san-andres', 'San Andres'), n('remedios', 'Remedios'),
  ],
  'en|philippines/cebu/lahug': [
    n('apas', 'Apas'), n('lahug', 'Lahug'), n('guadalupe', 'Guadalupe'),
  ],
  'en|philippines/cebu/it-park': [
    n('apas', 'Apas'), n('mabolo', 'Mabolo'), n('banilad', 'Banilad'),
  ],
  'en|philippines/cebu/ayala': [
    n('kamputhaw', 'Kamputhaw'), n('mabolo', 'Mabolo'), n('luz', 'Luz'),
  ],
  'en|united-states/new-york/manhattan': [
    n('soho', 'SoHo'), n('harlem', 'Harlem'), n('lower-east-side', 'Lower East Side'),
  ],
  'en|united-states/new-york/brooklyn': [
    n('williamsburg', 'Williamsburg'), n('dumbo', 'DUMBO'), n('park-slope', 'Park Slope'),
  ],
  'en|united-states/new-york/queens': [
    n('astoria', 'Astoria'), n('flushing', 'Flushing'), n('long-island-city', 'Long Island City'),
  ],
  'en|united-states/los-angeles/downtown': [
    n('arts-district', 'Arts District'), n('chinatown', 'Chinatown'), n('little-tokyo', 'Little Tokyo'),
  ],
  'en|united-states/los-angeles/hollywood': [
    n('east-hollywood', 'East Hollywood'), n('los-feliz', 'Los Feliz'), n('thai-town', 'Thai Town'),
  ],
  'en|united-states/los-angeles/santa-monica': [
    n('ocean-park', 'Ocean Park'), n('sunset-park', 'Sunset Park'), n('pico', 'Pico'),
  ],
  'en|united-states/chicago/loop': [
    n('printers-row', 'Printers Row'), n('south-loop', 'South Loop'), n('river-north', 'River North'),
  ],
  'en|united-states/chicago/lincoln-park': [
    n('old-town', 'Old Town'), n('lakeview', 'Lakeview'), n('depaul', 'DePaul'),
  ],
  'en|united-states/miami/brickell': [
    n('the-roads', 'The Roads'), n('coconut-grove', 'Coconut Grove'), n('downtown-miami', 'Downtown Miami'),
  ],
  'en|united-states/miami/south-beach': [
    n('art-deco-district', 'Art Deco District'), n('south-of-fifth', 'South of Fifth'), n('north-beach', 'North Beach'),
  ],
  'en|united-states/miami/wynwood': [
    n('design-district', 'Design District'), n('midtown-miami', 'Midtown Miami'), n('edgewater', 'Edgewater'),
  ],
  'en|united-kingdom/london/soho': [
    n('covent-garden', 'Covent Garden'), n('chinatown', 'Chinatown'), n('fitzrovia', 'Fitzrovia'),
  ],
  'en|united-kingdom/london/camden': [
    n('primrose-hill', 'Primrose Hill'), n('kentish-town', 'Kentish Town'), n('gospel-oak', 'Gospel Oak'),
  ],
  'en|united-kingdom/london/shoreditch': [
    n('hoxton', 'Hoxton'), n('spitalfields', 'Spitalfields'), n('haggerston', 'Haggerston'),
  ],
  'en|canada/toronto/downtown': [
    n('entertainment-district', 'Entertainment District'), n('st-lawrence', 'St. Lawrence'), n('yorkville', 'Yorkville'),
  ],
  'en|canada/toronto/king-west': [
    n('liberty-village', 'Liberty Village'), n('parkdale', 'Parkdale'), n('queen-west', 'Queen West'),
  ],
  'en|canada/toronto/leslieville': [
    n('riverdale', 'Riverdale'), n('the-beaches', 'The Beaches'), n('riverside', 'Riverside'),
  ],
  'en|canada/vancouver/yaletown': [
    n('coal-harbour', 'Coal Harbour'), n('false-creek', 'False Creek'), n('olympic-village', 'Olympic Village'),
  ],
  'en|australia/sydney/cbd': [
    n('barangaroo', 'Barangaroo'), n('darling-harbour', 'Darling Harbour'), n('circular-quay', 'Circular Quay'),
  ],
  'en|australia/sydney/surry-hills': [
    n('darlinghurst', 'Darlinghurst'), n('paddington', 'Paddington'), n('redfern', 'Redfern'),
  ],
  'en|australia/sydney/bondi': [
    n('bondi-beach', 'Bondi Beach'), n('north-bondi', 'North Bondi'), n('tamarama', 'Tamarama'),
  ],
  'en|australia/melbourne/cbd': [
    n('chinatown', 'Chinatown'), n('docklands', 'Docklands'), n('flinders-lane', 'Flinders Lane'),
  ],
  'en|nigeria/lagos/victoria-island': [
    n('oniru', 'Oniru'), n('ikoyi', 'Ikoyi'), n('lekki-phase-1', 'Lekki Phase 1'),
  ],
  'en|kenya/nairobi/westlands': [
    n('parklands', 'Parklands'), n('spring-valley', 'Spring Valley'), n('lavington', 'Lavington'),
  ],
  'en|south-africa/cape-town/city-bowl': [
    n('gardens', 'Gardens'), n('tamboerskloof', 'Tamboerskloof'), n('bo-kaap', 'Bo-Kaap'),
  ],
  'en|south-africa/cape-town/sea-point': [
    n('bantry-bay', 'Bantry Bay'), n('fresnaye', 'Fresnaye'), n('mouille-point', 'Mouille Point'),
  ],
  'en|south-africa/johannesburg/sandton': [
    n('bryanston', 'Bryanston'), n('morningside', 'Morningside'), n('rivonia', 'Rivonia'),
  ],
  'en|singapore/singapore/orchard': [
    n('somerset', 'Somerset'), n('river-valley', 'River Valley'), n('tanglin', 'Tanglin'),
  ],
  'en|singapore/singapore/marina-bay': [
    n('bugis', 'Bugis'), n('city-hall', 'City Hall'), n('raffles-place', 'Raffles Place'),
  ],
  'en|poland/warsaw/srodmiescie': [
    n('old-town', 'Old Town'), n('powisle', 'Powiśle'), n('muranow', 'Muranów'),
  ],
  'en|poland/krakow/stare-miasto': [
    n('wawel', 'Wawel'), n('kleparz', 'Kleparz'), n('nowy-swiat', 'Nowy Świat'),
  ],
  'en|ukraine/kyiv/pechersk': [
    n('lypky', 'Lypky'), n('klov', 'Klov'), n('zvirynets', 'Zvirynets'),
  ],
  'en|greece/athens/plaka': [
    n('monastiraki', 'Monastiraki'), n('anafiotika', 'Anafiotika'), n('psiri', 'Psiri'),
  ],
  'en|italy/rome/trastevere': [
    n('testaccio', 'Testaccio'), n('monteverde', 'Monteverde'), n('gianicolense', 'Gianicolense'),
  ],
  'en|italy/rome/centro-storico': [
    n('campo-de-fiori', "Campo de' Fiori"), n('navona', 'Navona'), n('pantheon', 'Pantheon'),
  ],
  'en|netherlands/amsterdam/de-pijp': [
    n('oud-zuid', 'Oud-Zuid'), n('rivierenbuurt', 'Rivierenbuurt'), n('museumkwartier', 'Museumkwartier'),
  ],

  // Philippines — Filipino
  'fil|pilipinas/manila/ermita': [
    n('padre-faura', 'Padre Faura'), n('remedios', 'Remedios'), n('luneta', 'Luneta'),
  ],
  'fil|pilipinas/manila/malate': [
    n('malate', 'Malate'), n('san-andres', 'San Andres'), n('remedios', 'Remedios'),
  ],
  'fil|pilipinas/cebu/lahug': [
    n('apas', 'Apas'), n('lahug', 'Lahug'), n('guadalupe', 'Guadalupe'),
  ],
  'fil|pilipinas/cebu/it-park': [
    n('apas', 'Apas'), n('mabolo', 'Mabolo'), n('banilad', 'Banilad'),
  ],
  'fil|pilipinas/cebu/ayala': [
    n('kamputhaw', 'Kamputhaw'), n('mabolo', 'Mabolo'), n('luz', 'Luz'),
  ],
  'fil|pilipinas/makati/poblacion': [
    n('poblacion', 'Poblacion'), n('bel-air', 'Bel-Air'), n('san-lorenzo', 'San Lorenzo'),
  ],
  'fil|pilipinas/quezon-city/katipunan': [
    n('loyola-heights', 'Loyola Heights'), n('teachers-village', 'Teachers Village'), n('up-village', 'UP Village'),
  ],
  'fil|pilipinas/quezon-city/tomas-morato': [
    n('south-triangle', 'South Triangle'), n('kamuning', 'Kamuning'), n('paligsahan', 'Paligsahan'),
  ],

  // Español
  'es|espana/madrid/malasana': [
    n('conde-duque', 'Conde Duque'), n('noviciado', 'Noviciado'), n('san-bernardo', 'San Bernardo'),
  ],
  'es|espana/madrid/salamanca': [
    n('recoletos', 'Recoletos'), n('guindalera', 'Guindalera'), n('fuente-del-berro', 'Fuente del Berro'),
  ],
  'es|espana/madrid/lavapies': [
    n('embajadores', 'Embajadores'), n('acacias', 'Acacias'), n('palos-de-moguer', 'Palos de Moguer'),
  ],
  'es|espana/barcelona/eixample': [
    n('sagrada-familia', 'Sagrada Família'), n('sant-antoni', 'Sant Antoni'), n('fort-pienc', 'Fort Pienc'),
  ],
  'es|espana/barcelona/gracia': [
    n('vila-de-gracia', 'Vila de Gràcia'), n('camp-den-grassot', "Camp d'en Grassot"), n('vallcarca', 'Vallcarca'),
  ],
  'es|espana/barcelona/barceloneta': [
    n('port-vell', 'Port Vell'), n('vila-olimpica', 'Vila Olímpica'), n('icaria', 'Icària'),
  ],
  'es|espana/valencia/ruzafa': [
    n('eixample', 'Eixample'), n('pla-del-remei', 'Pla del Remei'), n('penya-roja', 'Penya-Roja'),
  ],
  'es|espana/sevilla/triana': [
    n('calle-betis', 'Calle Betis'), n('santa-cecilia', 'Santa Cecilia'), n('barrio-leon', 'Barrio León'),
  ],
  'es|espana/bilbao/casco-viejo': [
    n('bilbao-la-vieja', 'Bilbao La Vieja'), n('san-francisco', 'San Francisco'), n('atxuri', 'Atxuri'),
  ],
  'es|espana/malaga/centro-historico': [
    n('soho', 'Soho'), n('la-merced', 'La Merced'), n('el-ejido', 'El Ejido'),
  ],
  'es|espana/palma/santa-catalina': [
    n('es-jonquet', 'Es Jonquet'), n('el-terreno', 'El Terreno'), n('la-llotja', 'La Llotja'),
  ],
  'es|espana/zaragoza/centro': [
    n('plaza-espana', 'Plaza España'), n('paseo-independencia', 'Paseo Independencia'), n('doctor-cerrada', 'Doctor Cerrada'),
  ],
  'es|mexico/ciudad-de-mexico/roma': [
    n('roma-norte', 'Roma Norte'), n('roma-sur', 'Roma Sur'), n('juarez', 'Juárez'),
  ],
  'es|mexico/ciudad-de-mexico/condesa': [
    n('hipodromo', 'Hipódromo'), n('san-miguel-chapultepec', 'San Miguel Chapultepec'), n('escandon', 'Escandón'),
  ],
  'es|mexico/ciudad-de-mexico/polanco': [
    n('rincon-del-bosque', 'Rincón del Bosque'), n('chapultepec-morales', 'Chapultepec Morales'), n('anzures', 'Anzures'),
  ],
  'es|mexico/guadalajara/chapultepec': [
    n('providencia', 'Providencia'), n('lafayette', 'Lafayette'), n('americana', 'Americana'),
  ],
  'es|argentina/buenos-aires/palermo': [
    n('palermo-soho', 'Palermo Soho'), n('palermo-hollywood', 'Palermo Hollywood'), n('las-canitas', 'Las Cañitas'),
  ],
  'es|argentina/buenos-aires/belgrano': [
    n('barrio-chino', 'Barrio Chino'), n('bajo-belgrano', 'Bajo Belgrano'), n('colegiales', 'Colegiales'),
  ],
  'es|argentina/buenos-aires/san-telmo': [
    n('puerto-madero', 'Puerto Madero'), n('la-boca', 'La Boca'), n('constitucion', 'Constitución'),
  ],
  'es|colombia/bogota/chapinero': [
    n('zona-t', 'Zona T'), n('parque-de-la-93', 'Parque de la 93'), n('chapinero-alto', 'Chapinero Alto'),
  ],
  'es|colombia/bogota/usaquen': [
    n('santa-barbara', 'Santa Bárbara'), n('cedritos', 'Cedritos'), n('country-club', 'Country Club'),
  ],
  'es|colombia/bogota/la-candelaria': [
    n('las-aguas', 'Las Aguas'), n('egipto', 'Egipto'), n('centro-historico', 'Centro Histórico'),
  ],
  'es|colombia/medellin/el-poblado': [
    n('provenza', 'Provenza'), n('manila', 'Manila'), n('astorga', 'Astorga'),
  ],
  'es|colombia/medellin/laureles': [
    n('florida-nueva', 'Florida Nueva'), n('estadio', 'Estadio'), n('suramericana', 'Suramericana'),
  ],
  'es|colombia/medellin/envigado': [
    n('el-portal', 'El Portal'), n('ayura', 'Ayurá'), n('zuniga', 'Zúñiga'),
  ],
  'es|chile/santiago/providencia': [
    n('barrio-italia', 'Barrio Italia'), n('manuel-montt', 'Manuel Montt'), n('pedro-de-valdivia', 'Pedro de Valdivia'),
  ],
  'es|chile/santiago/las-condes': [
    n('vitacura', 'Vitacura'), n('el-golf', 'El Golf'), n('la-dehesa', 'La Dehesa'),
  ],
  'es|chile/valparaiso/cerro-alegre': [
    n('cerro-bellavista', 'Cerro Bellavista'), n('cerro-carcel', 'Cerro Cárcel'), n('cerro-artilleria', 'Cerro Artillería'),
  ],

  // العربية
  'ar|saudi-arabia/riyadh/area-1': [
    n('al-wurud', 'حي الورود'), n('al-rahmaniyah', 'حي الرحمانية'), n('al-muhammadiyah', 'حي المحمدية'),
  ],
  'ar|saudi-arabia/riyadh/area-2': [
    n('al-dhubbat', 'حي الضباط'), n('al-fayha', 'حي الفيحاء'), n('al-sulaymaniyah', 'حي السليمانية'),
  ],
  'ar|saudi-arabia/riyadh/area-3': [
    n('al-malqa', 'حي الملقا'), n('al-yasmin', 'حي الياسمين'), n('al-narjis', 'حي النرجس'),
  ],
  'ar|saudi-arabia/jeddah/area-1': [
    n('al-baghdadiyah', 'حي البغدادية'), n('al-hindawiyah', 'حي الهنداوية'), n('al-sabil', 'حي السبيل'),
  ],
  'ar|saudi-arabia/jeddah/area-2': [
    n('al-shati', 'حي الشاطئ'), n('al-andalus', 'حي الأندلس'), n('al-zahra', 'حي الزهراء'),
  ],
  'ar|saudi-arabia/jeddah/area-3': [
    n('al-hamra', 'حي الحمراء'), n('al-salamah', 'حي السلامة'), n('al-rawdah', 'حي الروضة'),
  ],
  'ar|saudi-arabia/dammam/area-1': [
    n('al-shatea', 'حي الشاطئ'), n('al-muntazah', 'حي المنتزه'), n('al-faisaliyah', 'حي الفيصلية'),
  ],
  'ar|uae/dubai/area-1': [
    n('business-bay', 'الخليج التجاري'), n('downtown-dubai', 'وسط مدينة دبي'), n('difc', 'مركز دبي المالي'),
  ],
  'ar|uae/dubai/area-2': [
    n('jumeirah', 'جميرا'), n('umm-suqeim', 'أم سقيم'), n('al-barsha', 'البرشاء'),
  ],
  'ar|uae/dubai/area-3': [
    n('deira', 'ديرة'), n('bur-dubai', 'بر دبي'), n('karama', 'الكرامة'),
  ],
  'ar|egypt/cairo/area-1': [
    n('nasr-city', 'مدينة نصر'), n('heliopolis', 'مصر الجديدة'), n('el-rehab', 'الرحاب'),
  ],
  'ar|egypt/cairo/area-2': [
    n('maadi', 'المعادي'), n('mokattam', 'المقطم'), n('sayeda-zeinab', 'السيدة زينب'),
  ],
  'ar|egypt/cairo/area-3': [
    n('zamalek', 'الزمالك'), n('downtown', 'وسط البلد'), n('garden-city', 'جاردن سيتي'),
  ],
  'ar|egypt/alexandria/area-1': [
    n('smouha', 'سموحة'), n('sidi-gaber', 'سيدي جابر'), n('gleem', 'جليم'),
  ],
  'ar|egypt/alexandria/area-2': [
    n('stanley', 'ستانلي'), n('san-stefano', 'سان ستيفانو'), n('miami', 'ميامي'),
  ],
  'ar|egypt/alexandria/area-3': [
    n('manshiya', 'المنشية'), n('bahari', 'بحري'), n('attarin', 'العطارين'),
  ],
  'ar|qatar/doha/area-1': [
    n('west-bay', 'الخليج الغربي'), n('marina-district', 'لوسيل'), n('diplomatic-area', 'المنطقة الدبلوماسية'),
  ],
  'ar|qatar/doha/area-2': [
    n('al-sadd', 'السد'), n('al-muntazah', 'المنتزه'), n('al-nuaija', 'النعيجة'),
  ],
  'ar|qatar/doha/area-3': [
    n('lusail', 'لوسيل'), n('pearl-qatar', 'اللؤلؤة'), n('katara', 'كتارا'),
  ],
  'ar|kuwait/kuwait-city/area-1': [
    n('salhiya', 'الصالحية'), n('qibla', 'القبلة'), n('mirqab', 'المرقاب'),
  ],
  'ar|kuwait/salmiya/area-1': [
    n('salmiya', 'السالمية'), n('rumaithiya', 'الرميثية'), n('bidaa', 'البدع'),
  ],
  'ar|jordan/amman/area-1': [
    n('abdoun', 'عبدون'), n('jabal-amman', 'جبل عمان'), n('sweifieh', 'الصويفية'),
  ],
  'ar|jordan/amman/area-2': [
    n('al-medina', 'المدينة'), n('um-uthaina', 'أم أذينة'), n('dabouq', 'دابوق'),
  ],
  'ar|lebanon/beirut/area-1': [
    n('hamra', 'الحمرا'), n('achrafieh', 'الأشرفية'), n('mar-mikhael', 'مار مخايل'),
  ],
  'ar|lebanon/beirut/area-2': [
    n('gemmayzeh', 'الجميزة'), n('mar-mikhael', 'مار مخايل'), n('badaro', 'بدارو'),
  ],
  'ar|lebanon/beirut/area-3': [
    n('ras-beirut', 'رأس بيروت'), n('verdun', 'فردان'), n('ain-el-mreisseh', 'عين المريسة'),
  ],

  // Português
  'pt|brasil/sao-paulo/pinheiros': [
    n('vila-madalena', 'Vila Madalena'), n('sumarezinho', 'Sumarezinho'), n('vila-beatriz', 'Vila Beatriz'),
  ],
  'pt|brasil/sao-paulo/vila-madalena': [
    n('sumarezinho', 'Sumarezinho'), n('vila-beatriz', 'Vila Beatriz'), n('vila-ida', 'Vila Ida'),
  ],
  'pt|brasil/sao-paulo/itaim-bibi': [
    n('vila-olimpia', 'Vila Olímpia'), n('cidade-moncoes', 'Cidade Monções'), n('brooklin', 'Brooklin'),
  ],
  'pt|brasil/rio-de-janeiro/copacabana': [
    n('leme', 'Leme'), n('arpoador', 'Arpoador'), n('bairro-peixoto', 'Bairro Peixoto'),
  ],
  'pt|brasil/rio-de-janeiro/ipanema': [
    n('leblon', 'Leblon'), n('arpoador', 'Arpoador'), n('jardim-de-alah', 'Jardim de Alah'),
  ],
  'pt|brasil/rio-de-janeiro/botafogo': [
    n('flamengo', 'Flamengo'), n('humaita', 'Humaitá'), n('urca', 'Urca'),
  ],
  'pt|brasil/belo-horizonte/savassi': [
    n('funcionarios', 'Funcionários'), n('anchieta', 'Anchieta'), n('santo-antonio', 'Santo Antônio'),
  ],
  'pt|brasil/belo-horizonte/lourdes': [
    n('savassi', 'Savassi'), n('santo-agostinho', 'Santo Agostinho'), n('luxemburgo', 'Luxemburgo'),
  ],
  'pt|brasil/salvador/pituba': [
    n('amaralina', 'Amaralina'), n('costa-azul', 'Costa Azul'), n('pituacu', 'Pituaçu'),
  ],
  'pt|brasil/salvador/barra': [
    n('ondina', 'Ondina'), n('vitoria', 'Vitória'), n('canela', 'Canela'),
  ],
  'pt|brasil/salvador/rio-vermelho': [
    n('amaralina', 'Amaralina'), n('ondina', 'Ondina'), n('santa-cruz', 'Santa Cruz'),
  ],
  'pt|brasil/recife/boa-viagem': [
    n('pina', 'Pina'), n('setubal', 'Setúbal'), n('imbiribeira', 'Imbiribeira'),
  ],
  'pt|brasil/recife/recife-antigo': [
    n('santo-antonio', 'Santo Antônio'), n('sao-jose', 'São José'), n('bairro-do-recife', 'Bairro do Recife'),
  ],
  'pt|brasil/fortaleza/meireles': [
    n('mucuripe', 'Mucuripe'), n('varjota', 'Varjota'), n('papicu', 'Papicu'),
  ],
  'pt|brasil/curitiba/batel': [
    n('bigorrilho', 'Bigorrilho'), n('campo-comprido', 'Campo Comprido'), n('vila-izabel', 'Vila Izabel'),
  ],
  'pt|brasil/brasilia/asa-sul': [
    n('sudoeste', 'Sudoeste'), n('cruzeiro', 'Cruzeiro'), n('octogonal', 'Octogonal'),
  ],
  'pt|brasil/porto-alegre/moinhos-de-vento': [
    n('boa-vista', 'Boa Vista'), n('auxiliadora', 'Auxiliadora'), n('bela-vista', 'Bela Vista'),
  ],
  'pt|portugal/lisboa/chiado': [
    n('baixa', 'Baixa'), n('bica', 'Bica'), n('principe-real', 'Príncipe Real'),
  ],
  'pt|portugal/lisboa/bairro-alto': [
    n('bica', 'Bica'), n('santa-catarina', 'Santa Catarina'), n('principe-real', 'Príncipe Real'),
  ],
  'pt|portugal/lisboa/alfama': [
    n('graca', 'Graça'), n('mouraria', 'Mouraria'), n('sao-vicente', 'São Vicente'),
  ],
  'pt|portugal/porto/ribeira': [
    n('miragaia', 'Miragaia'), n('sao-nicolau', 'São Nicolau'), n('vitoria', 'Vitória'),
  ],
  'pt|portugal/porto/boavista': [
    n('lordelo-do-ouro', 'Lordelo do Ouro'), n('massarelos', 'Massarelos'), n('serralves', 'Serralves'),
  ],
  'pt|portugal/porto/foz': [
    n('nevogilde', 'Nevogilde'), n('aldoar', 'Aldoar'), n('passeio-alegre', 'Passeio Alegre'),
  ],

  // Français
  'fr|france/paris/le-marais': [
    n('saint-paul', 'Saint-Paul'), n('haut-marais', 'Haut-Marais'), n('archives', 'Archives'),
  ],
  'fr|france/paris/pigalle': [
    n('abbesses', 'Abbesses'), n('place-blanche', 'Place Blanche'), n('sopi', 'SoPi'),
  ],
  'fr|france/paris/bastille': [
    n('roquette', 'Roquette'), n('charonne', 'Charonne'), n('aligre', 'Aligre'),
  ],
  'fr|france/lyon/croix-rousse': [
    n('pentes-croix-rousse', 'Pentes de la Croix-Rousse'), n('croix-rousse-nord', 'Croix-Rousse Nord'), n('chartreux', 'Chartreux'),
  ],
  'fr|france/lyon/guillotiere': [
    n('la-buire', 'La Buire'), n('saxe', 'Saxe'), n('montchat', 'Montchat'),
  ],
  'fr|france/lyon/confluence': [
    n('perrache', 'Perrache'), n('sainte-blandine', 'Sainte-Blandine'), n('les-brotteaux', 'Les Brotteaux'),
  ],
  'fr|france/marseille/vieux-port': [
    n('belsunce', 'Belsunce'), n('noailles', 'Noailles'), n('le-pharo', 'Le Pharo'),
  ],
  'fr|france/marseille/le-panier': [
    n('noailles', 'Noailles'), n('belsunce', 'Belsunce'), n('la-major', 'La Major'),
  ],
  'fr|france/marseille/la-plaine': [
    n('cours-julien', 'Cours Julien'), n('belle-de-mai', 'La Belle de Mai'), n('la-conception', 'La Conception'),
  ],
  'fr|france/toulouse/capitole': [
    n('jean-jaures', 'Jean Jaurès'), n('esquirol', 'Esquirol'), n('arnaud-bernard', 'Arnaud-Bernard'),
  ],
  'fr|france/nice/vieux-nice': [
    n('massena', 'Masséna'), n('le-port', 'Le Port'), n('garibaldi', 'Garibaldi'),
  ],
  'fr|france/nantes/bouffay': [
    n('place-du-commerce', 'Place du Commerce'), n('graslin', 'Graslin'), n('quai-de-la-fosse', 'Quai de la Fosse'),
  ],
  'fr|france/bordeaux/chartrons': [
    n('bacalan', 'Bacalan'), n('grand-parc', 'Grand Parc'), n('jardin-public', 'Jardin Public'),
  ],
  'fr|france/strasbourg/petite-france': [
    n('krutenau', 'Krutenau'), n('grand-rue', 'Grand’Rue'), n('saint-thomas', 'Saint-Thomas'),
  ],
  'fr|france/lille/vieux-lille': [
    n('place-aux-oignons', 'Place aux Oignons'), n('rue-royale', 'Rue Royale'), n('quai-du-wault', 'Quai du Wault'),
  ],
  'fr|belgique/bruxelles/ixelles': [
    n('matonge', 'Matonge'), n('flagey', 'Flagey'), n('fernand-cocq', 'Fernand Cocq'),
  ],
  'fr|belgique/bruxelles/saint-gilles': [
    n('parvis-saint-gilles', 'Parvis de Saint-Gilles'), n('chatelain', 'Châtelain'), n('midi', 'Midi'),
  ],
  'fr|belgique/bruxelles/centre': [
    n('grand-place', 'Grand-Place'), n('sablon', 'Sablon'), n('dansaert', 'Dansaert'),
  ],

  // Deutsch
  'de|deutschland/berlin/mitte': [
    n('scheunenviertel', 'Scheunenviertel'), n('hackescher-markt', 'Hackescher Markt'), n('nikolaiviertel', 'Nikolaiviertel'),
  ],
  'de|deutschland/berlin/kreuzberg': [
    n('bergmannkiez', 'Bergmannkiez'), n('graefekiez', 'Graefekiez'), n('wrangelkiez', 'Wrangelkiez'),
  ],
  'de|deutschland/berlin/prenzlauer-berg': [
    n('helmholtzkiez', 'Helmholtzkiez'), n('kollwitzkiez', 'Kollwitzkiez'), n('kastanienallee', 'Kastanienallee'),
  ],
  'de|deutschland/hamburg/altona': [
    n('ottensen', 'Ottensen'), n('othmarschen', 'Othmarschen'), n('bahrenfeld', 'Bahrenfeld'),
  ],
  'de|deutschland/hamburg/sternschanze': [
    n('karolinenviertel', 'Karolinenviertel'), n('st-pauli', 'St. Pauli'), n('rotherbaum', 'Rotherbaum'),
  ],
  'de|deutschland/muenchen/schwabing': [
    n('schwabing-west', 'Schwabing-West'), n('muenchner-freiheit', 'Münchner Freiheit'), n('siegestor', 'Siegestor'),
  ],
  'de|deutschland/muenchen/glockenbachviertel': [
    n('gaertnerplatzviertel', 'Gärtnerplatzviertel'), n('isarvorstadt', 'Isarvorstadt'), n('sendlinger-tor', 'Sendlinger Tor'),
  ],
  'de|deutschland/koeln/ehrenfeld': [
    n('neuehrenfeld', 'Neuehrenfeld'), n('bickendorf', 'Bickendorf'), n('braunsfeld', 'Braunsfeld'),
  ],
  'de|deutschland/frankfurt/sachsenhausen': [
    n('alt-sachsenhausen', 'Alt-Sachsenhausen'), n('sachsenhausen-nord', 'Sachsenhausen-Nord'), n('sachsenhausen-sued', 'Sachsenhausen-Süd'),
  ],
  'de|deutschland/frankfurt/nordend': [
    n('nordend-ost', 'Nordend-Ost'), n('nordend-west', 'Nordend-West'), n('holzhausenviertel', 'Holzhausenviertel'),
  ],
  'de|deutschland/frankfurt/bahnhofsviertel': [
    n('gutleutviertel', 'Gutleutviertel'), n('gallus', 'Gallus'), n('westend', 'Westend'),
  ],
  'de|deutschland/stuttgart/mitte': [
    n('feuersee', 'Feuersee'), n('rathaus', 'Rathaus'), n('berliner-platz', 'Berliner Platz'),
  ],
  'de|deutschland/duesseldorf/altstadt': [
    n('carlstadt', 'Carlstadt'), n('stadtmitte', 'Stadtmitte'), n('medienhafen', 'MedienHafen'),
  ],
  'de|deutschland/leipzig/sudvorstadt': [
    n('connewitz', 'Connewitz'), n('schleussig', 'Schleußig'), n('musikviertel', 'Musikviertel'),
  ],
  'de|deutschland/dresden/neustadt': [
    n('aeussere-neustadt', 'Äußere Neustadt'), n('innere-neustadt', 'Innere Neustadt'), n('antonstadt', 'Antonstadt'),
  ],
  'de|oesterreich/wien/neubau': [
    n('spittelberg', 'Spittelberg'), n('museumsquartier', 'MuseumsQuartier'), n('schottenfeld', 'Schottenfeld'),
  ],
  'de|oesterreich/wien/leopoldstadt': [
    n('karmeliterviertel', 'Karmeliterviertel'), n('prater', 'Prater'), n('augarten', 'Augarten'),
  ],

  // Русский
  'ru|rossiya/moskva/area-1': [
    n('pushkinskaya', 'Пушкинская площадь'), n('triumfalnaya', 'Триумфальная'), n('mayakovskaya', 'Маяковская'),
  ],
  'ru|rossiya/moskva/area-2': [
    n('ermolayevsky', 'Ермолаевский'), n('malaya-bronnaya', 'Малая Бронная'), n('spiridonovka', 'Спиридоновка'),
  ],
  'ru|rossiya/moskva/area-3': [
    n('luzhniki', 'Лужники'), n('devichye-pole', 'Девичье поле'), n('prechistenka', 'Пречистенка'),
  ],
  'ru|rossiya/sankt-peterburg/area-1': [
    n('vladimirskaya', 'Владимирская'), n('liteyny', 'Литейный'), n('pushkinskaya-spb', 'Пушкинская'),
  ],
  'ru|rossiya/sankt-peterburg/area-2': [
    n('petrogradskaya', 'Петроградская'), n('chkalovskaya', 'Чкаловская'), n('krestovsky-ostrov', 'Крестовский остров'),
  ],
  'ru|rossiya/sankt-peterburg/area-3': [
    n('sredny-prospekt', 'Средний проспект'), n('bolshoy-prospekt', 'Большой проспект'), n('gavan', 'Гавань'),
  ],
  'ru|rossiya/novosibirsk/area-1': [
    n('tsentr', 'Центр'), n('krasny-prospekt', 'Красный проспект'), n('naberezhnaya', 'Набережная'),
  ],
  'ru|kazakhstan/almaty/area-1': [
    n('medeu', 'Медеу'), n('gorny-gigant', 'Горный Гигант'), n('kok-tobe', 'Кок-Тобе'),
  ],
  'ru|kazakhstan/almaty/area-2': [
    n('bostandyk', 'Бостандык'), n('koktem', 'Коктем'), n('samal', 'Самал'),
  ],
  'ru|kazakhstan/almaty/area-3': [
    n('almaly', 'Алмалы'), n('zolotoy-kvadrat', 'Золотой квадрат'), n('arbat', 'Арбат'),
  ],
  'ru|kazakhstan/astana/area-1': [
    n('esil', 'Есиль'), n('levy-bereg', 'Левый берег'), n('expo', 'ЭКСПО'),
  ],

  // हिन्दी
  'hi|india/mumbai/area-1': [
    n('bandra-west', 'बांद्रा वेस्ट'), n('khar', 'खार'), n('santacruz', 'सांताक्रूज़'),
  ],
  'hi|india/mumbai/area-2': [
    n('andheri-west', 'अंधेरी वेस्ट'), n('lokhandwala', 'लोखंडवाला'), n('versova', 'वर्सोवा'),
  ],
  'hi|india/mumbai/area-3': [
    n('cuffe-parade', 'कफ़ परेड'), n('nariman-point', 'नरीमन पॉइंट'), n('shivaji-nagar', 'शिवाजी नगर'),
  ],
  'hi|india/delhi/area-1': [
    n('barakhamba', 'बाराखंभा'), n('bengali-market', 'बंगाली मार्केट'), n('patel-chowk', 'पटेल चौक'),
  ],
  'hi|india/delhi/area-2': [
    n('saket', 'साकेत'), n('press-enclave', 'प्रेस एन्क्लेव'), n('malviya-nagar', 'मालवीय नगर'),
  ],
  'hi|india/delhi/area-3': [
    n('hauz-khas-village', 'हौज़ ख़ास गाँव'), n('green-park', 'ग्रीन पार्क'), n('shahpur-jat', 'शाहपुर जाट'),
  ],
  'hi|india/bengaluru/area-1': [
    n('indiranagar', 'इंदिरानगर'), n('domlur', 'डोमलूर'), n('ulsoor', 'उल्सूर'),
  ],
  'hi|india/bengaluru/area-2': [
    n('koramangala', 'कोरमंगला'), n('hsr-layout', 'एचएसआर लेआउट'), n('bommanahalli', 'बोम्मानहल्ली'),
  ],
  'hi|india/bengaluru/area-3': [
    n('whitefield', 'व्हाइटफ़ील्ड'), n('brookefield', 'ब्रुकफ़ील्ड'), n('kadugodi', 'कडुगोडी'),
  ],
  'hi|india/hyderabad/area-1': [
    n('banjara-hills', 'बंजारा हिल्स'), n('jubilee-hills', 'जुबली हिल्स'), n('film-nagar', 'फ़िल्म नगर'),
  ],
  'hi|india/kolkata/area-1': [
    n('salt-lake', 'साल्ट लेक'), n('bidhannagar', 'बिधाननगर'), n('karunamoyee', 'करुणामयी'),
  ],
  'hi|india/chennai/area-2': [
    n('adyar', 'अड्यार'), n('besant-nagar', 'बेसेंट नगर'), n('thiruvanmiyur', 'तिरुवन्मियूर'),
  ],
  'hi|india/pune/area-3': [
    n('baner', 'बाणेर'), n('balewadi', 'बालेवाड़ी'), n('pashan', 'पाषाण'),
  ],
  'hi|nepal/kathmandu/area-1': [
    n('thamel', 'ठमेल'), n('lazimpat', 'लाजिम्पाट'), n('durbar-marg', 'दरबार मार्ग'),
  ],
  'hi|nepal/kathmandu/area-2': [
    n('lazimpat', 'लाजिम्पाट'), n('panipokhari', 'पानीपोखरी'), n('baluwatar', 'बालुवाटार'),
  ],
  'hi|nepal/kathmandu/area-3': [
    n('patan-durbar', 'पाटन दरबार क्षेत्र'), n('mangal-bazar', 'मंगलबाजार'), n('jawalakhel', 'जावलाखेल'),
  ],

  // Bahasa Indonesia
  'id|indonesia/jakarta/menteng': [
    n('gondangdia', 'Gondangdia'), n('pegangsaan', 'Pegangsaan'), n('cikini', 'Cikini'),
  ],
  'id|indonesia/jakarta/kemang': [
    n('bangka', 'Bangka'), n('mampang-prapatan', 'Mampang Prapatan'), n('duren-tiga', 'Duren Tiga'),
  ],
  'id|indonesia/jakarta/senopati': [
    n('senopati', 'Senopati'), n('gunawarman', 'Gunawarman'), n('suryo', 'Suryo'),
  ],
  'id|indonesia/surabaya/darmo': [
    n('darmo', 'Darmo'), n('dr-soetomo', 'Dr. Soetomo'), n('wonokromo', 'Wonokromo'),
  ],
  'id|indonesia/surabaya/gubeng': [
    n('gubeng', 'Gubeng'), n('airlangga', 'Airlangga'), n('kertajaya', 'Kertajaya'),
  ],
  'id|indonesia/surabaya/tunjungan': [
    n('tunjungan', 'Tunjungan'), n('embong-malang', 'Embong Malang'), n('genteng', 'Genteng'),
  ],
  'id|indonesia/bandung/dago': [
    n('dago', 'Dago'), n('lebak-siliwangi', 'Lebak Siliwangi'), n('sekeloa', 'Sekeloa'),
  ],
  'id|indonesia/bandung/braga': [
    n('braga', 'Braga'), n('asia-afrika', 'Asia Afrika'), n('alun-alun', 'Alun-Alun'),
  ],
  'id|indonesia/bandung/buah-batu': [
    n('buah-batu', 'Buah Batu'), n('turangga', 'Turangga'), n('kiaracondong', 'Kiaracondong'),
  ],
  'id|indonesia/yogyakarta/malioboro': [
    n('malioboro', 'Malioboro'), n('sosrowijayan', 'Sosrowijayan'), n('tugu', 'Tugu'),
  ],
  'id|indonesia/yogyakarta/prawirotaman': [
    n('prawirotaman', 'Prawirotaman'), n('brintikan', 'Brintikan'), n('mergangsan', 'Mergangsan'),
  ],
  'id|indonesia/medan/kesawan': [
    n('kesawan', 'Kesawan'), n('lapangan-merdeka', 'Lapangan Merdeka'), n('jalan-asia', 'Jalan Asia'),
  ],
  'id|indonesia/semarang/simpang-lima': [
    n('simpang-lima', 'Simpang Lima'), n('pandanaran', 'Pandanaran'), n('pekunden', 'Pekunden'),
  ],
  'id|indonesia/denpasar/renon': [
    n('renon', 'Renon'), n('panjer', 'Panjer'), n('sesetan', 'Sesetan'),
  ],
  'id|indonesia/denpasar/sanur': [
    n('sanur', 'Sanur'), n('semawang', 'Semawang'), n('mertasari', 'Mertasari'),
  ],
  'id|indonesia/makassar/pantai-losari': [
    n('losari', 'Losari'), n('maloku', 'Maloku'), n('bulogading', 'Bulogading'),
  ],
  'id|indonesia/palembang/kambang-iwak': [
    n('kambang-iwak', 'Kambang Iwak'), n('talang-semut', 'Talang Semut'), n('bukit-kecil', 'Bukit Kecil'),
  ],
  'id|indonesia/malang/ijen': [
    n('ijen', 'Ijen'), n('oro-oro-dowo', 'Oro-Oro Dowo'), n('rampal', 'Rampal'),
  ],

  // ไทย
  'th|thailand/bangkok/area-1': [
    n('sukhumvit', 'สุขุมวิท'), n('silom', 'สีลม'), n('asok', 'อโศก'),
  ],
  'th|thailand/bangkok/area-2': [
    n('thong-lo', 'ทองหล่อ'), n('ekkamai', 'เอกมัย'), n('phrom-phong', 'พร้อมพงษ์'),
  ],
  'th|thailand/chiang-mai/area-1': [
    n('nimman', 'นิมมาน'), n('old-city', 'ย่านเมืองเก่า'), n('chang-phueak', 'ช้างเผือก'),
  ],
  'th|thailand/chiang-mai/area-2': [
    n('san-sai', 'สันทราย'), n('mae-jo', 'แม่โจ้'), n('nong-chom', 'หนองจ๊อม'),
  ],
  'th|thailand/phuket/area-1': [
    n('patong', 'ป่าตอง'), n('phuket-town', 'ภูเก็ตทาวน์'), n('karon', 'กะรน'),
  ],
  'th|thailand/phuket/area-2': [
    n('kata', 'กะตะ'), n('karon', 'กะรน'), n('nai-han', 'ในหาน'),
  ],
  'th|thailand/pattaya/walking-street': [
    n('walking-street', 'วอล์กกิ้งสตรีท'), n('south-pattaya', 'พัทยาใต้'), n('central-pattaya', 'พัทยากลาง'),
  ],
  'th|thailand/pattaya/area-2': [
    n('jomtien', 'จอมเทียน'), n('na-jomtien', 'นาจอมเทียน'), n('bang-saray', 'บางเสร่'),
  ],
  'th|thailand/khon-kaen/area-1': [
    n('city-center', 'ใจกลางเมือง'), n('khon-kaen-university', 'มหาวิทยาลัยขอนแก่น'), n('bueng-kaen-nakhon', 'บึงแก่นนคร'),
  ],
  'th|thailand/hat-yai/area-1': [
    n('hat-yai-center', 'หาดใหญ่กลาง'), n('niphat-uthit', 'นิพัทธ์อุทิศ'), n('kho-hong', 'คอหงส์'),
  ],
  'th|thailand/chiang-rai/area-1': [
    n('chiang-rai-center', 'เชียงรายกลาง'), n('wiang', 'เวียง'), n('huai-sai', 'ห้วยทราย'),
  ],

  // 日本語
  'ja|japan/tokyo/area-1': [
    n('dogenzaka', '道玄坂'), n('omotesando', '表参道'), n('daikanyama', '代官山'),
  ],
  'ja|japan/tokyo/area-2': [
    n('kabukicho', '歌舞伎町'), n('takadanobaba', '高田馬場'), n('shin-okubo', '新大久保'),
  ],
  'ja|japan/tokyo/area-3': [
    n('akasaka', '赤坂'), n('azabu-juban', '麻布十番'), n('nishi-azabu', '西麻布'),
  ],
  'ja|japan/osaka/area-1': [
    n('nakazakicho', '中崎町'), n('temma', '天満'), n('fukushima', '福島'),
  ],
  'ja|japan/osaka/area-2': [
    n('nippombashi', '日本橋'), n('sennichimae', '千日前'), n('ebisucho', '恵美須町'),
  ],
  'ja|japan/osaka/area-3': [
    n('amerika-mura', 'アメリカ村'), n('minami-semba', '南船場'), n('nagahoribashi', '長堀橋'),
  ],
  'ja|japan/kyoto/area-1': [
    n('kiyamachi', '木屋町'), n('pontocho', '先斗町'), n('kawaramachi', '河原町'),
  ],
  'ja|japan/kyoto/area-2': [
    n('hanamikoji', '花見小路'), n('miyagawacho', '宮川町'), n('kenninji', '建仁寺'),
  ],
  'ja|japan/kyoto/area-3': [
    n('sagano', '嵯峨野'), n('togetsukyo', '渡月橋'), n('tenryuji', '天龍寺'),
  ],
  'ja|japan/yokohama/area-1': [
    n('sakuragicho', '桜木町'), n('shin-takashima', '新高島'), n('bashamichi', '馬車道'),
  ],
  'ja|japan/fukuoka/area-1': [
    n('nakasu', '中洲'), n('gion', '祇園'), n('sumiyoshi', '住吉'),
  ],
  'ja|japan/fukuoka/area-2': [
    n('daimyo', '大名'), n('imaizumi', '今泉'), n('kego', '警固'),
  ],
  'ja|japan/kobe/area-1': [
    n('kitano', '北野'), n('shin-kobe', '新神戸'), n('motomachi', '元町'),
  ],
  'ja|japan/sapporo/area-1': [
    n('tanukikoji', '狸小路'), n('nakajima-koen', '中島公園'), n('odori', '大通'),
  ],

  // 한국어
  'ko|south-korea/seoul/area-1': [
    n('sinsa-dong', '신사동'), n('apgujeong-dong', '압구정동'), n('cheongdam-dong', '청담동'),
  ],
  'ko|south-korea/seoul/area-2': [
    n('yeonnam-dong', '연남동'), n('hapjeong-dong', '합정동'), n('sangsu-dong', '상수동'),
  ],
  'ko|south-korea/seoul/area-3': [
    n('hannam-dong', '한남동'), n('gyeongridan-gil', '경리단길'), n('noksapyeong', '녹사평'),
  ],
  'ko|south-korea/busan/area-1': [
    n('jeonpo-dong', '전포동'), n('bujeon-dong', '부전동'), n('beomcheon-dong', '범천동'),
  ],
  'ko|south-korea/busan/area-2': [
    n('jung-dong', '중동'), n('u-dong', '우동'), n('jwa-dong', '좌동'),
  ],
  'ko|south-korea/busan/area-3': [
    n('millak-dong', '민락동'), n('namcheon-dong', '남천동'), n('suyeong-dong', '수영동'),
  ],
  'ko|south-korea/incheon/area-1': [
    n('yeonsu-dong', '연수동'), n('dongchun-dong', '동춘동'), n('ongnyeon-dong', '옥련동'),
  ],
  'ko|south-korea/incheon/area-2': [
    n('yesul-hoegwan', '예술회관'), n('incheon-city-hall', '인천시청'), n('ganseok-dong', '간석동'),
  ],
  'ko|south-korea/incheon/area-3': [
    n('bupyeong-station', '부평역'), n('galsan-dong', '갈산동'), n('sangok-dong', '산곡동'),
  ],
  'ko|south-korea/daegu/area-1': [
    n('gyo-dong', '교동'), n('deoksan-dong', '덕산동'), n('jungang-ro', '중앙로'),
  ],
  'ko|south-korea/daejeon/area-1': [
    n('dunsan-dong', '둔산동'), n('city-hall', '시청'), n('tanbang-dong', '탄방동'),
  ],
  'ko|south-korea/gwangju/area-1': [
    n('geumnam-ro', '금남로'), n('yangnim-dong', '양림동'), n('chungjang-ro', '충장로'),
  ],
  'ko|south-korea/suwon/area-1': [
    n('ingye-dong', '인계동'), n('maetan-dong', '매탄동'), n('gwonseon-dong', '권선동'),
  ],
  'ko|south-korea/ulsan/area-1': [
    n('samsan-dong', '삼산동'), n('dal-dong', '달동'), n('sinjeong-dong', '신정동'),
  ],
  'ko|south-korea/jeonju/area-1': [
    n('hanok-village', '한옥마을'), n('gyo-dong', '교동'), n('pungnam-dong', '풍남동'),
  ],
  'ko|south-korea/changwon/area-1': [
    n('sangnam-dong', '상남동'), n('jungang-dong', '중앙동'), n('sapa-dong', '사파동'),
  ],

  // 中文
  'zh|zhongguo/shanghai/area-1': [
    n('jing-an-temple', '静安寺'), n('huaihai-middle-road', '淮海中路'), n('shaanxi-south-road', '陕西南路'),
  ],
  'zh|zhongguo/shanghai/area-2': [
    n('tianzifang', '田子坊'), n('huaihai-road', '淮海路'), n('lao-ximen', '老西门'),
  ],
  'zh|zhongguo/shanghai/area-3': [
    n('hengshan-road', '衡山路'), n('wukang-road', '武康路'), n('zhaojiabang-road', '肇嘉浜路'),
  ],
  'zh|zhongguo/beijing/area-1': [
    n('gongti', '工体'), n('liangmaqiao', '亮马桥'), n('tuanjiehu', '团结湖'),
  ],
  'zh|zhongguo/beijing/area-2': [
    n('jianwai', '建外'), n('shuangjing', '双井'), n('dawanglu', '大望路'),
  ],
  'zh|zhongguo/beijing/area-3': [
    n('zhongguancun', '中关村'), n('xueyuanlu', '学院路'), n('zhichunlu', '知春路'),
  ],
  'zh|zhongguo/guangzhou/area-1': [
    n('tiyuxilu', '体育西路'), n('shipaiqiao', '石牌桥'), n('gangding', '岗顶'),
  ],
  'zh|zhongguo/guangzhou/area-2': [
    n('huachengguangchang', '花城广场'), n('liede', '猎德'), n('xiancun', '冼村'),
  ],
  'zh|zhongguo/guangzhou/area-3': [
    n('shangxiajiu', '上下九'), n('shamian', '沙面'), n('haizhuguangchang', '海珠广场'),
  ],
  'zh|zhongguo/shenzhen/area-1': [
    n('huizhanzhongxin', '会展中心'), n('gouwugongyuan', '购物公园'), n('gangxia', '岗厦'),
  ],
  'zh|zhongguo/shenzhen/area-2': [
    n('kejiyuan', '科技园'), n('haiancheng', '海岸城'), n('shekou', '蛇口'),
  ],
  'zh|zhongguo/shenzhen/area-3': [
    n('dongmen', '东门'), n('renminnan', '人民南'), n('caiwuwei', '蔡屋围'),
  ],
  'zh|zhongguo/chengdu/area-1': [
    n('taikooli', '太古里'), n('chunxi-road', '春熙路'), n('yanshikou', '盐市口'),
  ],
  'zh|zhongguo/chengdu/area-3': [
    n('yulin', '玉林'), n('fangcaojie', '芳草街'), n('nijiaqiao', '倪家桥'),
  ],
  'zh|zhongguo/hangzhou/area-1': [
    n('hubin', '湖滨'), n('nansongyujie', '南宋御街'), n('wushanguangchang', '吴山广场'),
  ],
  'zh|zhongguo/chongqing/area-1': [
    n('hongyadong', '洪崖洞'), n('jiaochangkou', '较场口'), n('chaotianmen', '朝天门'),
  ],
  'zh|zhongguo/wuhan/area-1': [
    n('jianghan-road', '江汉路'), n('lihuangpilu', '黎黄陂路'), n('hankoujiangtan', '汉口江滩'),
  ],
  'zh|zhongguo/nanjing/area-1': [
    n('xinjiekou', '新街口'), n('zhujianglu', '珠江路'), n('gulou', '鼓楼'),
  ],
  'zh|zhongguo/xian/area-1': [
    n('huimin-street', '回民街'), n('nanmen', '南门'), n('luomashi', '骡马市'),
  ],
  'zh|taiwan/taipei/area-1': [
    n('taipei-101', '台北101'), n('xinyi-business-district', '信义商圈'), n('xiangshan', '象山'),
  ],
  'zh|taiwan/taipei/area-2': [
    n('shida-night-market', '师大夜市'), n('yongkang-street', '永康街'), n('dongmen', '东门'),
  ],
  'zh|taiwan/taipei/area-3': [
    n('zhongshan-station', '中山站'), n('chifeng-street', '赤峰街'), n('tiaotong', '条通'),
  ],
  'zh|taiwan/kaohsiung/area-1': [
    n('hanshin-arena', '汉神巨蛋'), n('ruifeng-night-market', '瑞丰夜市'), n('lianchitan', '莲池潭'),
  ],
  'zh|taiwan/kaohsiung/area-2': [
    n('sanduo', '三多商圈'), n('culture-center', '文化中心'), n('xinjuejiang', '新堀江'),
  ],
  'zh|taiwan/kaohsiung/area-3': [
    n('pier-2', '驳二'), n('yanchengpu', '盐埕埔'), n('love-river', '爱河'),
  ],

  // Bahasa Melayu
  'ms|malaysia/kuala-lumpur/bukit-bintang': [
    n('changkat', 'Changkat'), n('imbi', 'Imbi'), n('raja-chulan', 'Raja Chulan'),
  ],
  'ms|malaysia/kuala-lumpur/bangsar': [
    n('bangsar-baru', 'Bangsar Baru'), n('telawi', 'Telawi'), n('taman-bukit-pantai', 'Taman Bukit Pantai'),
  ],
  'ms|malaysia/kuala-lumpur/klcc': [
    n('kampung-baru', 'Kampung Baru'), n('saloma', 'Saloma'), n('jalan-ampang', 'Jalan Ampang'),
  ],
  'ms|malaysia/penang/georgetown': [
    n('chowrasta', 'Chowrasta'), n('little-india', 'Little India'), n('armenia-street', 'Armenian Street'),
  ],
  'ms|malaysia/penang/gurney-drive': [
    n('pulau-tikus', 'Pulau Tikus'), n('tanjung-tokong', 'Tanjung Tokong'), n('kelawei', 'Kelawei'),
  ],
  'ms|malaysia/penang/bayan-lepas': [
    n('bayan-baru', 'Bayan Baru'), n('sungai-ara', 'Sungai Ara'), n('batu-maung', 'Batu Maung'),
  ],
  'ms|malaysia/johor-baharu/jb-sentral': [
    n('bandaraya-jb', 'Bandaraya JB'), n('taman-abad', 'Taman Abad'), n('taman-century', 'Taman Century'),
  ],
  'ms|malaysia/kota-kinabalu/kk-waterfront': [
    n('gaya-street', 'Gaya Street'), n('signal-hill', 'Signal Hill'), n('sinsuran', 'Sinsuran'),
  ],
  'ms|malaysia/kuching/waterfront': [
    n('carpenter-street', 'Carpenter Street'), n('india-street', 'India Street'), n('main-bazaar', 'Main Bazaar'),
  ],
  'ms|malaysia/ipoh/old-town': [
    n('concubine-lane', 'Concubine Lane'), n('old-town', 'Old Town'), n('kinta-river', 'Kinta River'),
  ],
  'ms|malaysia/melaka/jonker-street': [
    n('jonker-walk', 'Jonker Walk'), n('heeren-street', 'Heeren Street'), n('dutch-square', 'Dutch Square'),
  ],
  'ms|malaysia/petaling-jaya/ss15': [
    n('ss15', 'SS15'), n('ss14', 'SS14'), n('ss2', 'SS2'),
  ],
  'ms|brunei/bandar-seri-begawan/kiulap': [
    n('kiulap', 'Kiulap'), n('beribi', 'Beribi'), n('kiarong', 'Kiarong'),
  ],
  'ms|brunei/bandar-seri-begawan/gadong': [
    n('gadong', 'Gadong'), n('menglait', 'Menglait'), n('rimba', 'Rimba'),
  ],

  // فارسی
  'fa|iran/tehran/area-1': [
    n('velenjak', 'ولنجک'), n('zaferanieh', 'زعفرانیه'), n('elahiyeh', 'الهیه'),
  ],
  'fa|iran/tehran/area-2': [
    n('tajrish', 'تجریش'), n('niyavaran', 'نیاوران'), n('darband', 'دربند'),
  ],
  'fa|iran/tehran/area-3': [
    n('saadatabad', 'سعادت‌آباد'), n('shahrak-e-gharb', 'شهرک غرب'), n('poonak', 'پونک'),
  ],
  'fa|iran/mashhad/area-1': [
    n('ahmadabad', 'احمدآباد'), n('hashemiyeh', 'هاشمیه'), n('ghasemabad', 'قاسم‌آباد'),
  ],
  'fa|iran/mashhad/area-2': [
    n('vakilabad', 'وکیل‌آباد'), n('bolvar-ferdowsi', 'بلوار فردوسی'), n('daneshgah', 'دانشگاه'),
  ],
  'fa|iran/mashhad/area-3': [
    n('noughan', 'نوغان'), n('sarshoor', 'سرشور'), n('eidgah', 'عیدگاه'),
  ],
  'fa|iran/isfahan/area-1': [
    n('amadegah', 'آمادگاه'), n('abbasi', 'عباسی'), n('tohid', 'توحید'),
  ],
  'fa|iran/isfahan/area-2': [
    n('jolfa', 'جلفا'), n('si-o-se-pol', 'سی‌وسه‌پل'), n('nazar', 'نظر'),
  ],
  'fa|iran/isfahan/area-3': [
    n('mardavij', 'مرداویج'), n('malek-shahr', 'ملک‌شهر'), n('sepahan-shahr', 'سپاهان‌شهر'),
  ],
  'fa|iran/shiraz/area-1': [
    n('bolvar-zand', 'بلوار زند'), n('hafezieh', 'حافظیه'), n('darvazeh-qoran', 'دروازه قرآن'),
  ],
  'fa|iran/shiraz/area-2': [
    n('qasrdasht', 'قصردشت'), n('kooye-zahra', 'کوی زهرا'), n('golestan-town', 'شهرک گلستان'),
  ],
  'fa|iran/shiraz/area-3': [
    n('maaliabad', 'معالی‌آباد'), n('farhang-shahr', 'فرهنگ‌شهر'), n('ghodousi', 'قدوسی'),
  ],
  'fa|iran/tabriz/area-1': [
    n('valiasr', 'ولیعصر'), n('abureyhan', 'ابوریحان'), n('taleghani', 'طالقانی'),
  ],
  'fa|iran/karaj/area-2': [
    n('azimiyeh', 'عظیمیه'), n('mehrshahr', 'مهرشهر'), n('baghestan', 'باغستان'),
  ],
  'fa|iran/qom/area-2': [
    n('pardisan', 'پردیسان'), n('daneshgah', 'دانشگاه'), n('jamkaran', 'جمکران'),
  ],
  'fa|afghanistan/kabul/area-1': [
    n('shahr-e-naw', 'شهرنو'), n('wazir-akbar-khan', 'وزیر اکبر خان'), n('karte-char', 'کارته چهار'),
  ],
};

const entries = [];
const seenPath = new Set();

for (const [key, items] of Object.entries(NEIGHBORHOOD_SETS)) {
  const [language, place] = key.split('|');
  const [countrySlug, citySlug, districtSlug] = place.split('/');
  const district = DISTRICTS.find(
    (item) =>
      item.language === language &&
      item.countrySlug === countrySlug &&
      item.citySlug === citySlug &&
      item.slug === districtSlug,
  );
  if (!district) throw new Error(`Neighborhood set points at a missing district: ${key}`);
  if (!Array.isArray(items) || items.length < 2 || items.length > 4) {
    throw new Error(`Neighborhood set must have 2-4 entries: ${key}`);
  }
  const seenSlugs = new Set();
  items.forEach((item, index) => {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug)) {
      throw new Error(`Invalid neighborhood slug "${item.slug}" in ${key}`);
    }
    if (seenSlugs.has(item.slug)) throw new Error(`Duplicate neighborhood slug "${item.slug}" in ${key}`);
    seenSlugs.add(item.slug);
    const siblingNames = items
      .filter((other) => other.name !== item.name)
      .map((other) => other.name)
      .join(', ');
    const templateVars = {
      district: item.name,
      city: district.cityName,
      country: district.countryName,
      areas: siblingNames,
    };
    const hookVars = {
      neighborhood: item.name,
      district: district.name,
      city: district.cityName,
      country: district.countryName,
      areas: siblingNames,
    };
    const path = `/${language}/${countrySlug}/${citySlug}/${districtSlug}/${item.slug}/`;
    if (seenPath.has(path)) throw new Error(`Duplicate neighborhood path: ${path}`);
    seenPath.add(path);
    let loaded = null;
    const load = () => {
      if (loaded) return loaded;
      const copy =
        language === 'tr'
          ? buildTrNeighborhoodCopy({
              city: CITIES.find(
                (city) => city.cityKey === district.cityKey && city.language === language,
              ),
              district: district.name,
              neighborhood: item.name,
              siblings: siblingNames,
            })
          : buildLocalizedCopy(
              language,
              'neighborhood',
              templateVars,
              hookVars,
              `${countrySlug}/${citySlug}/${districtSlug}/${item.slug}`,
              index,
            );
      loaded = {
        meta: copy.meta || { title: copy.title, description: copy.description },
        h1: copy.h1,
        intro: copy.intro,
        sections: copy.sections,
        faqs: copy.faqs,
      };
      return loaded;
    };
    entries.push({
      key: `${district.key}-${item.slug}`,
      neighborhoodKey: `${district.cityKey}-${district.slug}-${item.slug}`,
      districtKey: district.districtKey,
      districtPath: districtPath(district),
      districtName: district.name,
      districtSlug: district.slug,
      cityKey: district.cityKey,
      cityName: district.cityName,
      citySlug: district.citySlug,
      countryKey: district.countryKey,
      countryName: district.countryName,
      countrySlug: district.countrySlug,
      language,
      slug: item.slug,
      hreflang: district.hreflang,
      name: item.name,
      path,
      get meta() {
        return load().meta;
      },
      get h1() {
        return load().h1;
      },
      get intro() {
        return load().intro;
      },
      get sections() {
        return load().sections;
      },
      get faqs() {
        return load().faqs;
      },
    });
  });
}

export const NEIGHBORHOODS = entries;

export function neighborhoodPath(neighborhood) {
  return neighborhood.path;
}

export function neighborhoodsForDistrict(district, language) {
  return NEIGHBORHOODS.filter(
    (item) =>
      item.districtKey === district.districtKey &&
      (!language || item.language === language),
  );
}

export function getNeighborhoodPage(language, countrySlug, citySlug, districtSlug, neighborhoodSlug) {
  return (
    NEIGHBORHOODS.find(
      (item) =>
        item.language === language &&
        item.countrySlug === countrySlug &&
        item.citySlug === citySlug &&
        item.districtSlug === districtSlug &&
        item.slug === neighborhoodSlug,
    ) || null
  );
}
