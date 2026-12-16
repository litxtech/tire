// City landing pages. One page per major city in every country page, written
// in that country page's language. City pages keep the same 18+, consent and
// privacy rules as the country pages and link back to their parent country.

import { COUNTRIES } from './countries.mjs';
import { WORLD_CITY_SETS, WORLD_CITY_TEMPLATES } from './cities-world.mjs';
import { EXPANDED_CITY_SETS, DEFAULT_CITY_NOTES } from './countries-expanded.mjs';
import { TURKEY_CITY_ENTRIES } from './cities-turkey.mjs';

const CITY_SETS = {
  'tr-turkiye': [
    { key: 'istanbul', slug: 'istanbul', name: 'İstanbul', areas: 'Kadıköy, Beşiktaş ve Üsküdar', note: "Boğaz'ın iki yakasında sohbet de hareketli." },
    { key: 'ankara', slug: 'ankara', name: 'Ankara', areas: 'Çankaya, Kızılay ve Bahçelievler', note: 'Başkentin kafelerinde sakin bir ilk mesaj her zaman işe yarar.' },
    { key: 'izmir', slug: 'izmir', name: 'İzmir', areas: 'Alsancak, Karşıyaka ve Bornova', note: 'Kordon boyunca akşam yürüyüşü sohbeti kolay başlatır.' },
    { key: 'bursa', slug: 'bursa', name: 'Bursa', areas: 'Nilüfer, Osmangazi ve Mudanya', note: 'Uludağ eteklerinde hem şehir hem doğa sohbeti var.' },
    { key: 'antalya', slug: 'antalya', name: 'Antalya', areas: 'Muratpaşa, Konyaaltı ve Lara', note: 'Deniz kenarında tanışmak isteyenler için rahat bir şehir.' },
    { key: 'konya', slug: 'konya', name: 'Konya', areas: 'Selçuklu, Meram ve Karatay', note: 'Konya içinde sakin bir çay sohbeti tanışmak için iyi bir başlangıçtır.' },
    { key: 'gaziantep', slug: 'gaziantep', name: 'Gaziantep', areas: 'Şahinbey, Şehitkamil ve Kavaklık', note: 'Gaziantep mutfak kültürü sohbeti kolayca başlatır.' },
    { key: 'kayseri', slug: 'kayseri', name: 'Kayseri', areas: 'Melikgazi, Kocasinan ve Talas', note: 'Kayseri içinde tanışmak için sade ve doğrudan bir ilk mesaj yeterli.' },
    { key: 'mersin', slug: 'mersin', name: 'Mersin', areas: 'Yenişehir, Mezitli ve Akdeniz', note: 'Mersin sahilinde akşam sohbeti doğal bir başlangıç olur.' },
    { key: 'eskisehir', slug: 'eskisehir', name: 'Eskişehir', areas: 'Odunpazarı, Tepebaşı ve Porsuk', note: 'Eskişehir genç nüfusu ve kafe kültürüyle sohbete açık bir şehir.' },
  ],
  'es-espana': [
    { key: 'madrid', slug: 'madrid', name: 'Madrid', areas: 'Malasaña, Salamanca y Lavapiés', note: 'En Madrid se habla de todo: cine, tapas y planes de última hora.' },
    { key: 'barcelona', slug: 'barcelona', name: 'Barcelona', areas: 'Eixample, Gràcia y Barceloneta', note: 'Entre el mar y las plazas, Barcelona invita a empezar sin prisa.' },
    { key: 'valencia', slug: 'valencia', name: 'Valencia', areas: 'Ruzafa, El Carmen y Malvarrosa', note: 'Valencia mezcla barrio, playa y vida nocturna en cada conversación.' },
    { key: 'sevilla', slug: 'sevilla', name: 'Sevilla', areas: 'Triana, Nervión y Macarena', note: 'En Sevilla una charla empieza fácil hablando del clima o de tapas.' },
    { key: 'bilbao', slug: 'bilbao', name: 'Bilbao', areas: 'Indautxu, Casco Viejo y Deusto', note: 'Bilbao combina paseos junto al río con bares donde conocer gente.' },
    { key: 'zaragoza', slug: 'zaragoza', name: 'Zaragoza', areas: 'Centro, Delicias y Casco Histórico', note: 'En Zaragoza la charla surge fácil entre tapas y un paseo junto al Ebro.' },
    { key: 'malaga', slug: 'malaga', name: 'Málaga', areas: 'Centro Histórico, La Malagueta y Pedregalejo', note: 'Málaga combina playa, arte y terrazas donde empezar una conversación.' },
    { key: 'murcia', slug: 'murcia', name: 'Murcia', areas: 'Centro, El Carmen y Espinardo', note: 'En Murcia se conversa sin prisa entre plazas y bares de tapas.' },
    { key: 'palma', slug: 'palma', name: 'Palma', areas: 'Santa Catalina, Centre y El Molinar', note: 'Palma tiene mar, callejones y terrazas que invitan a charlar.' },
    { key: 'granada', slug: 'granada', name: 'Granada', areas: 'Centro, Realejo y Albaicín', note: 'Granada mezcla historia y ambiente universitario, ideal para hablar de todo.' },
  ],
  'es-venezuela': [
    { key: 'caracas', slug: 'caracas', name: 'Caracas', areas: 'Chacao, Altamira y Las Mercedes', note: 'En Caracas la conversación salta de la música a los planes del fin de semana.' },
    { key: 'maracaibo', slug: 'maracaibo', name: 'Maracaibo', areas: 'Sambil, Bella Vista y El Milagro', note: 'El calor de Maracaibo se nota también en la forma de saludar.' },
    { key: 'valencia', slug: 'valencia', name: 'Valencia', areas: 'Naguanagua, San Diego y Prebo', note: 'Valencia de Venezuela es una ciudad de cafés y reuniones tranquilas.' },
    { key: 'barquisimeto', slug: 'barquisimeto', name: 'Barquisimeto', areas: 'Cabudare, Este y Centro', note: 'Barquisimeto tiene fama de gente abierta y conversadora.' },
    { key: 'maracay', slug: 'maracay', name: 'Maracay', areas: 'Las Delicias, Centro y El Bosque', note: 'En Maracay se combina la ciudad con paseos cerca del lago.' },
    { key: 'ciudad-guayana', slug: 'ciudad-guayana', name: 'Ciudad Guayana', areas: 'Alta Vista, Los Olivos y Puerto Ordaz', note: 'En Ciudad Guayana la conversación fluye entre el río y los cafés.' },
    { key: 'san-cristobal', slug: 'san-cristobal', name: 'San Cristóbal', areas: 'Barrio Obrero, La Concordia y Pirineos', note: 'San Cristóbal combina montaña y vida universitaria para charlar sin prisa.' },
    { key: 'maturin', slug: 'maturin', name: 'Maturín', areas: 'Centro, Monagas y Tipuro', note: 'En Maturín la gente suele ser cercana y abierta al primer mensaje.' },
    { key: 'puerto-la-cruz', slug: 'puerto-la-cruz', name: 'Puerto La Cruz', areas: 'Paseo Colón, Lechería y El Morro', note: 'Puerto La Cruz tiene brisa y playas que facilitan una charla relajada.' },
    { key: 'barinas', slug: 'barinas', name: 'Barinas', areas: 'Centro, Alto Barinas y La Federación', note: 'Barinas es una ciudad tranquila donde un saludo sencillo abre la puerta.' },
  ],
  'es-colombia': [
    { key: 'bogota', slug: 'bogota', name: 'Bogotá', areas: 'Chapinero, Usaquén y La Candelaria', note: 'Bogotá ofrece planes de café, museos y charlas largas bajo la lluvia.' },
    { key: 'medellin', slug: 'medellin', name: 'Medellín', areas: 'El Poblado, Laureles y Envigado', note: 'En Medellín la gente suele empezar la charla con un plan y una sonrisa.' },
    { key: 'cali', slug: 'cali', name: 'Cali', areas: 'Granada, San Antonio y El Peñón', note: 'Cali mezcla salsa, comidas callejeras y conversaciones animadas.' },
    { key: 'barranquilla', slug: 'barranquilla', name: 'Barranquilla', areas: 'El Prado, Alto Prado y Buenavista', note: 'En Barranquilla el tono cálido y cercano hace fácil romper el hielo.' },
    { key: 'cartagena', slug: 'cartagena', name: 'Cartagena', areas: 'Bocagrande, Getsemaní y Manga', note: 'Cartagena invita a conversar entre el mar y las calles llenas de color.' },
    { key: 'bucaramanga', slug: 'bucaramanga', name: 'Bucaramanga', areas: 'Cabecera, Sotomayor y Cañaveral', note: 'En Bucaramanga los parques y cafés hacen fácil empezar una charla.' },
    { key: 'pereira', slug: 'pereira', name: 'Pereira', areas: 'El Centro, Circunvalar y Dosquebradas', note: 'Pereira mezcla café, montaña y conversaciones amables.' },
    { key: 'santa-marta', slug: 'santa-marta', name: 'Santa Marta', areas: 'El Rodadero, Centro Histórico y Taganga', note: 'Santa Marta invita a hablar de playa, atardeceres y planes sencillos.' },
    { key: 'manizales', slug: 'manizales', name: 'Manizales', areas: 'Palogrande, Chipre y Cable', note: 'En Manizales la vista de las montañas da tema para una primera charla.' },
    { key: 'villavicencio', slug: 'villavicencio', name: 'Villavicencio', areas: 'Barzal, La Grama y El Buque', note: 'Villavicencio combina ciudad y llanos, perfecto para conversar sin apuro.' },
  ],
  'en-philippines': [
    { key: 'manila', slug: 'manila', name: 'Manila', areas: 'Ermita, Malate and Intramuros', note: 'Manila moves fast, so a simple hello about food or traffic usually starts a chat.' },
    { key: 'cebu', slug: 'cebu', name: 'Cebu', areas: 'Lahug, IT Park and Ayala', note: 'Cebu pairs coastal evenings with an easygoing chat pace.' },
    { key: 'davao', slug: 'davao', name: 'Davao', areas: 'Poblacion, Lanang and Matina', note: 'Davao is relaxed and roomy, which makes conversation feel unhurried.' },
    { key: 'quezon-city', slug: 'quezon-city', name: 'Quezon City', areas: 'Katipunan, Tomas Morato and Eastwood', note: 'Quezon City has cafes and parks that give you plenty to talk about.' },
    { key: 'makati', slug: 'makati', name: 'Makati', areas: 'Poblacion, Salcedo and Legazpi', note: 'Makati mixes after-work plans with late-night food spots.' },
    { key: 'iloilo-city', slug: 'iloilo-city', name: 'Iloilo City', areas: 'Jaro, Mandurriao and City Proper', note: 'Iloilo City has a laid-back food scene that makes starting a chat easy.' },
    { key: 'bacolod', slug: 'bacolod', name: 'Bacolod', areas: 'Lacson, Mandalagan and Bata', note: 'Bacolod is warm and sociable, with plenty of cafes to talk about.' },
    { key: 'baguio', slug: 'baguio', name: 'Baguio', areas: 'Session Road, Burnham and Teachers Camp', note: 'Baguio has cool weather and parks that make conversation feel cozy.' },
    { key: 'cagayan-de-oro', slug: 'cagayan-de-oro', name: 'Cagayan de Oro', areas: 'Divisoria, Limketkai and Uptown', note: 'Cagayan de Oro mixes river views, cafes and an easygoing rhythm.' },
    { key: 'general-santos', slug: 'general-santos', name: 'General Santos', areas: 'Lagao, City Heights and Bula', note: 'General Santos is friendly and unhurried, with seafood and parks to chat about.' },
  ],
  'fil-pilipinas': [
    { key: 'manila', slug: 'manila', name: 'Manila', areas: 'Ermita, Malate at Intramuros', note: 'Mabilis ang buhay sa Manila kaya simpleng kumusta tungkol sa pagkain o trapiko ay simula na.' },
    { key: 'cebu', slug: 'cebu', name: 'Cebu', areas: 'Lahug, IT Park at Ayala', note: 'Sa Cebu, maganda ang gabi sa tabing dagat at madali ang pakikipag-usap.' },
    { key: 'davao', slug: 'davao', name: 'Davao', areas: 'Poblacion, Lanang at Matina', note: 'Relaks lang ang Davao, kaya masarap mag-usap nang hindi nagmamadali.' },
    { key: 'quezon-city', slug: 'quezon-city', name: 'Quezon City', areas: 'Katipunan, Tomas Morato at Eastwood', note: 'Maraming kapehan at parke sa Quezon City na puwedeng gawing usapan.' },
    { key: 'makati', slug: 'makati', name: 'Makati', areas: 'Poblacion, Salcedo at Legazpi', note: 'Sa Makati, pagkatapos ng trabaho ay maraming kainan at tambayan.' },
    { key: 'iloilo-city', slug: 'iloilo-city', name: 'Iloilo City', areas: 'Jaro, Mandurriao at City Proper', note: 'Sa Iloilo City, masarap mag-usap habang kumakain ng batchoy o kape.' },
    { key: 'bacolod', slug: 'bacolod', name: 'Bacolod', areas: 'Lacson, Mandalagan at Bata', note: 'Mainit at palakaibigan ang Bacolod, at maraming kapehan na puwedeng usapan.' },
    { key: 'baguio', slug: 'baguio', name: 'Baguio', areas: 'Session Road, Burnham at Teachers Camp', note: 'Malamig ang Baguio at maraming parke kaya komportableng mag-usap.' },
    { key: 'cagayan-de-oro', slug: 'cagayan-de-oro', name: 'Cagayan de Oro', areas: 'Divisoria, Limketkai at Uptown', note: 'Sa Cagayan de Oro, maganda ang tanawin sa ilog at relaks ang usapan.' },
    { key: 'general-santos', slug: 'general-santos', name: 'General Santos', areas: 'Lagao, City Heights at Bula', note: 'Palakaibigan at hindi nagmamadali ang General Santos, at maraming kainan.' },
  ],
  'ar-saudi-arabia': [
    { key: 'riyadh', slug: 'riyadh', name: 'الرياض', areas: 'العليا، الملز وحطين', note: 'في الرياض تبدأ الأحاديث من القهوة والخطط المسائية ببساطة.' },
    { key: 'jeddah', slug: 'jeddah', name: 'جدة', areas: 'الروضة، الحمراء والكورنيش', note: 'جدة تجمع البحر والكورنيش والأحاديث الهادئة.' },
    { key: 'dammam', slug: 'dammam', name: 'الدمام', areas: 'الشاطئ، المنتزه والفانوس', note: 'في الدمام تميل الجلسات إلى الهدوء والكلام القريب.' },
    { key: 'makkah', slug: 'makkah', name: 'مكة المكرمة', areas: 'العزيزية، الششة والعوالي', note: 'مكة المكرمة مدينة مزدحمة لكن فيها مساحات هادئة للتعارف.' },
    { key: 'madinah', slug: 'madinah', name: 'المدينة المنورة', areas: 'قباء، العنبرية والجامعة', note: 'المدينة المنورة تجمع السكينة مع أحاديث ودية بسيطة.' },
    { key: 'khobar', slug: 'khobar', name: 'الخبر', areas: 'العقربية، الثقبة والواجهة البحرية', note: 'الخبر تجمع الواجهة البحرية والمقاهي والأحاديث الهادئة.' },
    { key: 'tabuk', slug: 'tabuk', name: 'تبوك', areas: 'الروضة، المروج والفيصلية', note: 'تبوك مدينة هادئة نسبيًا وتناسب التعارف الودود.' },
    { key: 'abha', slug: 'abha', name: 'أبها', areas: 'المنسك، السودة والمحالة', note: 'أبها بطقسها الجبلي وهدوئها تفتح باب الحديث بسهولة.' },
    { key: 'taif', slug: 'taif', name: 'الطائف', areas: 'الحوية، الشهداء والسلامة', note: 'الطائف تجمع الهواء العليل والأسواق القديمة وفرص التعارف.' },
    { key: 'buraydah', slug: 'buraydah', name: 'بريدة', areas: 'الصفراء، الإسكان والنهضة', note: 'بريدة مدينة محافظة على عاداتها وفيها مساحة لحديث بسيط.' },
  ],
  'ar-kuwait': [
    { key: 'kuwait-city', slug: 'kuwait-city', name: 'مدينة الكويت', areas: 'شرق، المرقاب والمنصورية', note: 'في مدينة الكويت تبدأ الدردشة على الأغلب بقهوة أو سؤال عن اليوم.' },
    { key: 'salmiya', slug: 'salmiya', name: 'السالمية', areas: 'السالمية، الرميثية والبدع', note: 'السالمية تجمع البحر والمقاهي وجلسات المساء.' },
    { key: 'hawally', slug: 'hawally', name: 'حولي', areas: 'حولي، الجابرية وميدان حولي', note: 'حولي مدينة نشطة فيها فرص كثيرة للحديث عن الحياة اليومية.' },
    { key: 'ahmadi', slug: 'ahmadi', name: 'الأحمدي', areas: 'الأحمدي، الفحيحيل والمنقف', note: 'الأحمدي هادئة نسبيًا ومناسبة للتعارف بلا استعجال.' },
    { key: 'jahra', slug: 'jahra', name: 'الجهراء', areas: 'الجهراء، العيون والقصر', note: 'الجهراء تجمع المدينة والضواحي بأسلوب بسيط ودافئ.' },
    { key: 'fahaheel', slug: 'fahaheel', name: 'الفحيحيل', areas: 'الفحيحيل، المنقف والمهبولة', note: 'الفحيحيل منطقة ساحلية نشطة فيها مقاهي وأسواق.' },
    { key: 'farwaniya', slug: 'farwaniya', name: 'الفروانية', areas: 'الفروانية، الرقعي والرابية', note: 'الفروانية مزدحمة بالحياة اليومية وفيها فرص كثيرة للحديث.' },
    { key: 'sabah-al-salem', slug: 'sabah-al-salem', name: 'صباح السالم', areas: 'صباح السالم، المسيلة والعدان', note: 'صباح السالم هادئة ومناسبة للتعارف بلا استعجال.' },
    { key: 'mishref', slug: 'mishref', name: 'مشرف', areas: 'مشرف، بيان والرميثية', note: 'مشرف تجمع السكن الهادئ والخدمات القريبة.' },
    { key: 'bneid-al-gar', slug: 'bneid-al-gar', name: 'بنيد القار', areas: 'بنيد القار، الدسمة والدوحة', note: 'بنيد القار قريبة من البحر ومن وسط المدينة.' },
  ],
  'ar-syria': [
    { key: 'damascus', slug: 'damascus', name: 'دمشق', areas: 'المزة، كفرسوسة والشعلان', note: 'دمشق مدينة قهوة وحديث طويل، وأول رسالة فيها بسيطة.' },
    { key: 'aleppo', slug: 'aleppo', name: 'حلب', areas: 'العزيزية، الفرقان والسريان', note: 'حلب تجمع التاريخ والحديث اليومي بطابع قريب.' },
    { key: 'homs', slug: 'homs', name: 'حمص', areas: 'الوعر، الإنشاءات والزهراء', note: 'حمص مدينة هادئة تمنح المحادثات مساحة للاستمرار.' },
    { key: 'latakia', slug: 'latakia', name: 'اللاذقية', areas: 'المالك، الزراعة والكورنيش', note: 'اللاذقية تجمع البحر والكورنيش والأحاديث المسائية.' },
    { key: 'hama', slug: 'hama', name: 'حماة', areas: 'الحي الأول، المشاع والسبيل', note: 'في حماة يبدأ التعارف غالبًا بسؤال ودود عن المدينة.' },
    { key: 'tartus', slug: 'tartus', name: 'طرطوس', areas: 'الترميم، الستر والكورنيش', note: 'طرطوس تجمع البحر والكورنيش والحديث المسائي.' },
    { key: 'deir-ez-zor', slug: 'deir-ez-zor', name: 'دير الزور', areas: 'دير الزور، الجورة والموحسن', note: 'دير الزور مدينة فراتية هادئة تبدأ فيها الأحاديث ببساطة.' },
    { key: 'raqqa', slug: 'raqqa', name: 'الرقة', areas: 'الرقة القديمة، المشلب والرميلة', note: 'الرقة تجمع التاريخ والنهر وفيها مساحة للحديث الودود.' },
    { key: 'idlib', slug: 'idlib', name: 'إدلب', areas: 'إدلب، سلقين وأريحا', note: 'إدلب مدينة صغيرة نسبيًا يسهل فيها التعارف الهادئ.' },
    { key: 'daraa', slug: 'daraa', name: 'درعا', areas: 'درعا، إزرع ونوى', note: 'درعا تجمع البساطة والدفء في التعامل.' },
  ],
  'ar-qatar': [
    { key: 'doha', slug: 'doha', name: 'الدوحة', areas: 'الخليج الغربي، اللقطة والوعب', note: 'في الدوحة تبدأ الدردشة المسائية من مقهى أو سؤال بسيط عن اليوم.' },
    { key: 'al-wakrah', slug: 'al-wakrah', name: 'الوكرة', areas: 'الوكرة القديمة، الشاطئ والقرية', note: 'الوكرة هادئة وقريبة من البحر، مناسبة للتعارف بلا ضغط.' },
    { key: 'al-rayyan', slug: 'al-rayyan', name: 'الريان', areas: 'معيذر، الريان القديم والوعب', note: 'الريان تجمع الضواحي الهادئة والمقاهي العائلية.' },
    { key: 'umm-salal', slug: 'umm-salal', name: 'أم صلال', areas: 'أم صلال، الخيسة وأم صلال علي', note: 'أم صلال مدينة هادئة وفيها مساحة للحديث الطويل.' },
    { key: 'al-khor', slug: 'al-khor', name: 'الخور', areas: 'الخور، السلطة والذخيرة', note: 'الخور تجمع البحر والهدوء وتصلح لبداية تعارف بسيطة.' },
    { key: 'lusail', slug: 'lusail', name: 'لوسيل', areas: 'لوسيل، المارينا واللؤلؤة', note: 'لوسيل مدينة حديثة على البحر وفيها مقاهي وممشى.' },
    { key: 'al-shamal', slug: 'al-shamal', name: 'الشمال', areas: 'مدينة الشمال، الرويس وأبو ظلوف', note: 'الشمال هادئة وقريبة من البحر وتناسب التعارف البسيط.' },
    { key: 'mesaieed', slug: 'mesaieed', name: 'مسيعيد', areas: 'مسيعيد، الوكرة الصناعية والخور', note: 'مسيعيد مدينة ساحلية هادئة وفيها مساحات مفتوحة.' },
    { key: 'dukhan', slug: 'dukhan', name: 'دخان', areas: 'دخان، أم باب وزكريت', note: 'دخان تجمع البحر والهدوء وفرص الحديث الطويل.' },
    { key: 'al-shahaniya', slug: 'al-shahaniya', name: 'الشحانية', areas: 'الشحانية، أم صلال والريان', note: 'الشحانية مدينة هادئة بين الدوحة والريان.' },
  ],
  'ar-uae': [
    { key: 'dubai', slug: 'dubai', name: 'دبي', areas: 'الخليج التجاري، الجميرا وديرة', note: 'دبي مدينة سريعة لكن فيها دائمًا وقت لقهوة وحديث جديد.' },
    { key: 'abu-dhabi', slug: 'abu-dhabi', name: 'أبوظبي', areas: 'الكورنيش، الخالدية والريم', note: 'أبوظبي تجمع الكورنيش والهدوء وجلسات المساء.' },
    { key: 'sharjah', slug: 'sharjah', name: 'الشارقة', areas: 'المجاز، اليرموك وورسان', note: 'الشارقة مدينة هادئة نسبيًا ومناسبة للتعارف الجاد.' },
    { key: 'ajman', slug: 'ajman', name: 'عجمان', areas: 'الحميدية، النعيمية والراشدية', note: 'عجمان قريبة من البحر وفيها أسلوب حياة بسيط.' },
    { key: 'al-ain', slug: 'al-ain', name: 'العين', areas: 'الجيمي، البطين والهيلي', note: 'العين مدينة واحة تمنح الأحاديث طابعًا دافئًا.' },
    { key: 'ras-al-khaimah', slug: 'ras-al-khaimah', name: 'رأس الخيمة', areas: 'الخيام، الجزيرة الحمراء والظيت', note: 'رأس الخيمة تجمع الجبل والبحر وأحاديث ودية.' },
    { key: 'fujairah', slug: 'fujairah', name: 'الفجيرة', areas: 'الفجيرة، البدية ودبا', note: 'الفجيرة مدينة ساحلية هادئة على خليج عمان.' },
    { key: 'umm-al-quwain', slug: 'umm-al-quwain', name: 'أم القيوين', areas: 'أم القيوين، الصجعة والسلامة', note: 'أم القيوين قريبة من البحر وفيها إيقاع يومي هادئ.' },
    { key: 'khor-fakkan', slug: 'khor-fakkan', name: 'خورفكان', areas: 'خورفكان، الشرق والحراي', note: 'خورفكان تجمع الكورنيش والجبال وفرص التعارف.' },
    { key: 'madinat-zayed', slug: 'madinat-zayed', name: 'مدينة زايد', areas: 'مدينة زايد، زايد الغربية والظفرة', note: 'مدينة زايد هادئة وفيها مساحة لحديث دافئ.' },
  ],
  'ar-bahrain': [
    { key: 'manama', slug: 'manama', name: 'المنامة', areas: 'الجفير، أم الحصم والمنامة', note: 'المنامة مدينة صغيرة ومتنوعة تبدأ فيها الأحاديث بسهولة.' },
    { key: 'muharraq', slug: 'muharraq', name: 'المحرق', areas: 'البسيتين، عراد والمحرق القديمة', note: 'المحرق تجمع التاريخ والبحر والأحاديث الهادئة.' },
    { key: 'riffa', slug: 'riffa', name: 'الرفاع', areas: 'الرفاع الشرقي، الرفاع الغربي والجنبية', note: 'الرفاع مدينة هادئة تصلح للتعارف بلا استعجال.' },
    { key: 'isa-town', slug: 'isa-town', name: 'مدينة عيسى', areas: 'مدينة عيسى، جد الحاج والزلاق', note: 'مدينة عيسى تجمع السكن والمقاهي البسيطة.' },
    { key: 'sitra', slug: 'sitra', name: 'سترة', areas: 'سترة، الكورة وواديان', note: 'سترة قريبة من العاصمة وفيها إيقاع يومي هادئ.' },
    { key: 'hamad-town', slug: 'hamad-town', name: 'مدينة حمد', areas: 'مدينة حمد، عالي والرفاع', note: 'مدينة حمد مأهولة وحيوية وفيها مقاهي ومحلات.' },
    { key: 'aali', slug: 'aali', name: 'عالي', areas: 'عالي، سار والقدم', note: 'عالي تجمع التاريخ والهدوء والقرب من العاصمة.' },
    { key: 'budaiya', slug: 'budaiya', name: 'البديع', areas: 'البديع، الدراز والجنبية', note: 'البديع منطقة ساحلية هادئة تصلح للتعارف.' },
    { key: 'jidhafs', slug: 'jidhafs', name: 'جدحفص', areas: 'جدحفص، السنابس ومقابة', note: 'جدحفص قريبة من المنامة وفيها حياة يومية نشطة.' },
    { key: 'sanabis', slug: 'sanabis', name: 'السنابس', areas: 'السنابس، جدحفص والدية', note: 'السنابس تجمع السكن والمقاهي والقرب من الخليج.' },
  ],
  'ar-oman': [
    { key: 'muscat', slug: 'muscat', name: 'مسقط', areas: 'القرم، الخوير والعذيبة', note: 'مسقط تجمع الجبال والبحر والأحاديث المسائية الهادئة.' },
    { key: 'salalah', slug: 'salalah', name: 'صلالة', areas: 'السعادة، الحافة وعوقد', note: 'صلالة معلومة بالخريف والرائحة الجميلة والكلام الودود.' },
    { key: 'sohar', slug: 'sohar', name: 'صحار', areas: 'العين، السويحرة والطريف', note: 'صحار مدينة ساحلية هادئة تبدأ فيها الأحاديث ببساطة.' },
    { key: 'nizwa', slug: 'nizwa', name: 'نزوى', areas: 'الحجرة، المسفاة ونزوى', note: 'نزوى تجمع التاريخ والسوق القديم والحديث القريب.' },
    { key: 'sur', slug: 'sur', name: 'صور', areas: 'الغيل، السنينة وصور', note: 'صور مدينة بحرية هادئة وفيها مساحة للتعارف بلا ضغط.' },
    { key: 'barka', slug: 'barka', name: 'بركاء', areas: 'بركاء، السويق والرميس', note: 'بركاء قريبة من الساحل وفيها أسواق ومزارع.' },
    { key: 'rustaq', slug: 'rustaq', name: 'الرستاق', areas: 'الرستاق، الحوقين والعوابي', note: 'الرستاق تجمع التاريخ والعيون والحديث الهادئ.' },
    { key: 'ibri', slug: 'ibri', name: 'عبري', areas: 'عبري، الدريز والعينين', note: 'عبري مدينة هادئة بين الجبال والصحراء.' },
    { key: 'bahla', slug: 'bahla', name: 'بهلاء', areas: 'بهلاء، الحجر والغافات', note: 'بهلاء مدينة تاريخية هادئة تفتح باب التعارف.' },
    { key: 'khasab', slug: 'khasab', name: 'خصب', areas: 'خصب، قدا والجدي', note: 'خصب تجمع الجبال والبحر وأجواء هادئة.' },
  ],
  'ar-egypt': [
    { key: 'cairo', slug: 'cairo', name: 'القاهرة', areas: 'مدينة نصر، المعادي والزمالك', note: 'القاهرة مدينة لا تنام، وأول رسالة فيها تبدأ بأي شيء: قهوة، شارع، مباراة.' },
    { key: 'alexandria', slug: 'alexandria', name: 'الإسكندرية', areas: 'سموحة، المنتزه والعجمي', note: 'الإسكندرية تجمع البحر والكورنيش والأحاديث الطويلة.' },
    { key: 'giza', slug: 'giza', name: 'الجيزة', areas: 'الدقي، المهندسين والهرم', note: 'الجيزة قريبة من القاهرة لكنها تحتفظ بإيقاعها الهادئ.' },
    { key: 'mansoura', slug: 'mansoura', name: 'المنصورة', areas: 'المشاية، المختلط واستاد المنصورة', note: 'المنصورة مدينة شبابية فيها مقاهي وحديث يومي بسيط.' },
    { key: 'aswan', slug: 'aswan', name: 'أسوان', areas: 'كورنيش أسوان، الرماد والسد العالي', note: 'أسوان هادئة ومشمسة وتناسب التعارف الودود.' },
    { key: 'luxor', slug: 'luxor', name: 'الأقصر', areas: 'الكورنيش، الرمل والبياضية', note: 'الأقصر مدينة هادئة على النيل تناسب الأحاديث الودية.' },
    { key: 'port-said', slug: 'port-said', name: 'بورسعيد', areas: 'الشرق، المناخ والزهور', note: 'بورسعيد تجمع البحر والقنال والأحاديث المسائية.' },
    { key: 'suez', slug: 'suez', name: 'السويس', areas: 'الأربعين، الغريب والسلام', note: 'السويس مدينة هادئة وفيها كورنيش وحديث يومي.' },
    { key: 'ismailia', slug: 'ismailia', name: 'الإسماعيلية', areas: 'المنطقة الأولى، المنطقة الثالثة والكورنيش', note: 'الإسماعيلية مدينة خضراء على القناة تشتهر بالهدوء.' },
    { key: 'tanta', slug: 'tanta', name: 'طنطا', areas: 'المرشحة، الجيش والمنشية', note: 'طنطا مدينة نشطة في وسط الدلتا ويسهل فيها التعارف.' },
  ],
  'ar-morocco': [
    { key: 'casablanca', slug: 'casablanca', name: 'الدار البيضاء', areas: 'المعاريف، الأنفا وعين الذئاب', note: 'الدار البيضاء مدينة نشطة تبدأ فيها الأحاديث من العمل والبحر.' },
    { key: 'rabat', slug: 'rabat', name: 'الرباط', areas: 'أكدال، الرياض والسويسي', note: 'الرباط تجمع الهدوء والمقاهي والكورنيش.' },
    { key: 'marrakech', slug: 'marrakech', name: 'مراكش', areas: 'جليز، المدينة القديمة والمسيرة', note: 'مراكش مليئة بالألوان والأسواق وفرص الحديث.' },
    { key: 'tangier', slug: 'tangier', name: 'طنجة', areas: 'المسيرة، بوخالف وطنجة البلدة', note: 'طنجة تطل على مضيق البوغاز وتمنح الأحاديث طابعًا منفتحًا.' },
    { key: 'agadir', slug: 'agadir', name: 'أكادير', areas: 'الفونتي، الحي المحمدي وتالبرجت', note: 'أكادير تجمع الشاطئ والهدوء والجلسات المسائية.' },
    { key: 'fes', slug: 'fes', name: 'فاس', areas: 'المدينة القديمة، ظهر مهراز وطريق إيموزار', note: 'فاس تجمع التاريخ والأسواق والحياة الجامعية.' },
    { key: 'meknes', slug: 'meknes', name: 'مكناس', areas: 'حمرية، المدينة القديمة والمنصور', note: 'مكناس مدينة هادئة قريبة من فاس وفيها مساحة للحديث.' },
    { key: 'oujda', slug: 'oujda', name: 'وجدة', areas: 'المدينة القديمة، حي القدس وشارع محمد الخامس', note: 'وجدة تجمع التراث الشرقي والحديث القريب.' },
    { key: 'kenitra', slug: 'kenitra', name: 'القنيطرة', areas: 'المغرب العربي، أولاد أوجيه والمركز', note: 'القنيطرة مدينة حديثة هادئة قريبة من الرباط.' },
    { key: 'tetouan', slug: 'tetouan', name: 'تطوان', areas: 'المدينة القديمة، حي طيور وسانية الرمل', note: 'تطوان بيضاء هادئة قريبة من البحر والأندلس.' },
  ],
  'pt-brasil': [
    { key: 'sao-paulo', slug: 'sao-paulo', name: 'São Paulo', areas: 'Pinheiros, Vila Madalena e Itaim Bibi', note: 'São Paulo é enorme, então um comentário sobre café, trânsito ou música já abre assunto.' },
    { key: 'rio-de-janeiro', slug: 'rio-de-janeiro', name: 'Rio de Janeiro', areas: 'Copacabana, Ipanema e Botafogo', note: 'O Rio convida a conversar entre a praia, o pôr do sol e uma boa roda de amigos.' },
    { key: 'belo-horizonte', slug: 'belo-horizonte', name: 'Belo Horizonte', areas: 'Savassi, Lourdes e Pampulha', note: 'Em Belo Horizonte o papo costuma começar em volta de uma mesa com comida e prosa.' },
    { key: 'salvador', slug: 'salvador', name: 'Salvador', areas: 'Pituba, Rio Vermelho e Barra', note: 'Salvador mistura música, axé e conversas animadas à beira-mar.' },
    { key: 'recife', slug: 'recife', name: 'Recife', areas: 'Boa Viagem, Recife Antigo e Casa Forte', note: 'Recife combina praia, cultura e um jeito leve de puxar conversa.' },
    { key: 'fortaleza', slug: 'fortaleza', name: 'Fortaleza', areas: 'Meireles, Iracema e Aldeota', note: 'Fortaleza tem praia, forró e conversas animadas ao pôr do sol.' },
    { key: 'brasilia', slug: 'brasilia', name: 'Brasília', areas: 'Asa Sul, Asa Norte e Lago Norte', note: 'Brasília combina arquitetura, parques e um ritmo tranquilo para conversar.' },
    { key: 'curitiba', slug: 'curitiba', name: 'Curitiba', areas: 'Batel, Água Verde e Santa Felicidade', note: 'Curitiba é organizada e cheia de cafés, parques e boa prosa.' },
    { key: 'porto-alegre', slug: 'porto-alegre', name: 'Porto Alegre', areas: 'Moinhos de Vento, Bom Fim e Cidade Baixa', note: 'Porto Alegre mistura cultura, bares e conversa fácil à beira do Guaíba.' },
    { key: 'manaus', slug: 'manaus', name: 'Manaus', areas: 'Ponta Negra, Adrianópolis e Centro', note: 'Manaus tem o rio, o calor e uma gente aberta a novas conversas.' },
  ],
  'hi-india': [
    { key: 'mumbai', slug: 'mumbai', name: 'मुंबई', areas: 'बांद्रा, अंधेरी और कोलाबा', note: 'मुंबई की रफ़्तार तेज़ है, इसलिए कॉफ़ी या ट्रैफ़िक की बात से बातचीत आसानी से शुरू होती है।' },
    { key: 'delhi', slug: 'delhi', name: 'दिल्ली', areas: 'कनॉट प्लेस, साकेत और हौज़ ख़ास', note: 'दिल्ली में खाने-पीने और रोज़मर्रा की बातों से चर्चा शुरू हो जाती है।' },
    { key: 'bengaluru', slug: 'bengaluru', name: 'बेंगलुरु', areas: 'इंदिरानगर, कोरमंगला और व्हाइटफ़ील्ड', note: 'बेंगलुरु के कैफ़े और टेक-चर्चाएँ नई बातचीत के लिए अच्छा विषय देती हैं।' },
    { key: 'hyderabad', slug: 'hyderabad', name: 'हैदराबाद', areas: 'बंजारा हिल्स, जुबली हिल्स और गाचीबोवली', note: 'हैदराबाद में बिरयानी और चाय की बात से माहौल हल्का हो जाता है।' },
    { key: 'kolkata', slug: 'kolkata', name: 'कोलकाता', areas: 'साल्ट लेक, पार्क स्ट्रीट और न्यू टाउन', note: 'कोलकाता की किताबों, चाय और संगीत वाली बातें बातचीत को नज़दीकी बनाती हैं।' },
    { key: 'chennai', slug: 'chennai', name: 'चेन्नई', areas: 'तिरुवन्मियूर, अड्यार और नुंगमबक्कम', note: 'चेन्नई में समुद्र तट और फ़िल्टर कॉफ़ी की बात से बातचीत शुरू होती है।' },
    { key: 'pune', slug: 'pune', name: 'पुणे', areas: 'कोरेगांव पार्क, हिंजेवाड़ी और बाणेर', note: 'पुणे के कैफ़े और छात्र जीवन नई बातचीत के लिए अच्छा माहौल देते हैं।' },
    { key: 'ahmedabad', slug: 'ahmedabad', name: 'अहमदाबाद', areas: 'नवरंगपुरा, सी जी रोड और बोपल', note: 'अहमदाबाद में खाने और साबरमती किनारे की बातें बातचीत आसान बनाती हैं।' },
    { key: 'jaipur', slug: 'jaipur', name: 'जयपुर', areas: 'सी स्कीम, मालवीय नगर और वैशाली नगर', note: 'जयपुर की गलियाँ, चाय और किले बातचीत के लिए विषय देते हैं।' },
    { key: 'lucknow', slug: 'lucknow', name: 'लखनऊ', areas: 'हज़रतगंज, गोमती नगर और अवध', note: 'लखनऊ की नवाबी अदा और चाट-कबाब की बातें माहौल हल्का करती हैं।' },
  ],
  ...WORLD_CITY_SETS,
  ...EXPANDED_CITY_SETS,
};

const TEMPLATES = {
  tr: ({ city, areas, note, country }) => ({
    title: `Sigo ${city} — Yakınındaki İnsanlarla Özel Sohbet`,
    description: `Sigo ${city}: ${areas} çevresinde 18+ özel sohbet, mesaj çevirisi ve karşılıklı rızayla görüntülü ya da sesli arama. ${country} genelinde ücretsiz.`,
    h1: `${city} yakınında özel sohbet ve tanışma.`,
    intro: `${city} içinde ${areas} ve çevresinde tanışabileceğin yetişkinleri keşfet. ${note} Sigo'da herkese açık akış yok; profilini oku, ilk mesajını at ve ne zaman arama yapmak istediğine sen karar ver.`,
    sections: [
      { h: `${city} içinde yakınlık, adresin gizli`, p: `Keşfet ekranı ${city} çevresinde yaklaşık mesafe gösterir; semt, cadde veya ev adresin diğer kullanıcılara gösterilmez. Konum iznini telefonundan ve uygulama ayarlarından dilediğin zaman değiştirebilirsin.` },
      { h: `${areas} sohbeti başlatmak için yeter`, p: `${note} Profilde ortak noktaları okuyup ${city} hakkında doğal bir soruyla yazışmaya başlayabilirsin. Mesajlar, fotoğraflar ve sesli notlar özel sohbet içinde kalır; rahatsız edici bir hesabı tek dokunuşla engelleyebilir veya bildirebilirsin.` },
      { h: `${city} içinde arama iki taraf hazır olunca`, p: `Görüntülü ya da sesli arama sohbetin içinden başlar. Hazır değilsen yazışmaya devam et, aramayı yok say veya kameranı kapalı tut. Mesajları içeride çevirebilir, aynı hesabı telefon ve webde kullanabilirsin.` },
    ],
    faqs: [
      { q: `Sigo ${city} çevresinde nasıl çalışır?`, a: `${city} ve çevresindeki profilleri keşfedebilir, özel mesaj gönderebilir ve iki taraf da isterse görüntülü veya sesli arama başlatabilirsin. Uygulama 18+ yetişkinlere yöneliktir ve indirmek ücretsizdir.` },
      { q: `${city} içinde tam konumum görünür mü?`, a: `Hayır. Keşfet yalnızca yaklaşık mesafe gösterir; ${areas} gibi semt bilgileri profilinde ipucu olabilir ama ev adresin veya kesin konumun paylaşılmaz.` },
      { q: `${city} içinde görüntülü arama zorunlu mu?`, a: `Hayır. Sohbet metin veya sesli olarak devam edebilir. Görüntülü arama yalnızca iki taraf da hazır olduğunda sohbet içinden başlatılır.` },
    ],
  }),
  es: ({ city, areas, note, country }) => ({
    title: `Sigo ${city} (${country}) — Conoce gente cerca de ti`,
    description: `Sigo en ${city}: adultos 18+ cerca de ${areas}, chat privado, traducción de mensajes y videollamada solo si ambos queréis. Gratis en iOS y Android.`,
    h1: `Conoce gente cerca de ti en ${city}.`,
    intro: `En ${city}, alrededor de ${areas}, Sigo te ayuda a descubrir perfiles cercanos y abrir una conversación privada. ${note} Sin muro público ni contador de seguidores: tú decides cuándo escribir y cuándo pasar a una llamada.`,
    sections: [
      { h: `Cercanía aproximada en ${city}`, p: `La sección Descubrir muestra una distancia aproximada de personas en ${city} y sus alrededores. Tu dirección exacta nunca aparece: puedes ajustar los permisos de ubicación desde el móvil y desde la app en cualquier momento.` },
      { h: `De ${areas} a un chat privado`, p: `${note} Lee el perfil, busca algo en común y escribe un primer mensaje con naturalidad. Los mensajes, fotos y notas de voz quedan dentro del chat; puedes bloquear o reportar a cualquier cuenta en pocos toques.` },
      { h: `Videollamada solo con acuerdo en ${city}`, p: `La videollamada o la llamada de voz empieza desde la conversación, no desde un perfil público. Si no quieres, sigue escribiendo o ignora la llamada. Los mensajes también se pueden traducir dentro del chat.` },
    ],
    faqs: [
      { q: `¿Cómo funciona Sigo en ${city}?`, a: `En ${city} puedes descubrir perfiles cercanos, enviar mensajes privados y, si los dos queréis, iniciar una videollamada o llamada de voz. La app es para adultos 18+ y la descarga es gratuita.` },
      { q: `¿Se muestra mi ubicación exacta en ${city}?`, a: `No. Descubrir utiliza una distancia aproximada. Zonas como ${areas} pueden aparecer en un perfil, pero tu dirección exacta nunca se comparte con otras personas.` },
      { q: `¿Hace falta videollamada para usar Sigo en ${city}?`, a: `No. Puedes seguir por texto o voz. La videollamada solo se inicia desde el chat cuando ambas personas están de acuerdo, y puedes mantener la cámara apagada.` },
    ],
  }),
  en: ({ city, areas, note, country }) => ({
    title: `Sigo ${city} — Meet people near you in ${country}`,
    description: `Sigo in ${city}: meet adults 18+ near ${areas}, chat privately, translate messages and start a call only when you both agree. Free on iOS and Android.`,
    h1: `Meet people near you in ${city}.`,
    intro: `In ${city}, around ${areas}, Sigo helps you discover nearby adults 18+ and start a private conversation. ${note} There is no public feed and no follower contest — just profiles, messages and calls at your own pace.`,
    sections: [
      { h: `Nearby in ${city}, without sharing your address`, p: `Discover shows a rough distance for people around ${city}. Your exact location is never shown to other users, and you can adjust location permissions on your phone and in the app whenever you like.` },
      { h: `From ${areas} to a private chat`, p: `${note} Read the profile, find common ground and open with a simple hello. Photos, videos and voice notes stay inside the conversation, and you can block or report an account in a few taps.` },
      { h: `Video calls only when both of you agree`, p: `A video or voice call starts from inside the chat, never from a public profile. Keep texting or ignore the call if you are not ready. Messages can also be translated inside the conversation.` },
    ],
    faqs: [
      { q: `How does Sigo work in ${city}?`, a: `In ${city} you can browse nearby profiles, send private messages and start a video or voice call when both people agree. Sigo is for adults 18+ and is free to download.` },
      { q: `Is my exact location shown in ${city}?`, a: `No. Discover uses an approximate distance only. You can mention an area such as ${areas} in your bio, but your address and exact position are never shared.` },
      { q: `Do I have to video call to use Sigo in ${city}?`, a: `No. Text and voice chat work on their own. A video call only starts inside the conversation when both people are comfortable, and the camera is always optional.` },
    ],
  }),
  fil: ({ city, areas, note, country }) => ({
    title: `Sigo ${city} — Makilala ang mga tao malapit sa iyo`,
    description: `Sigo sa ${city}: makilala ang mga adultong 18+ malapit sa ${areas}, pribadong chat, translation at video call kapag parehong handa. Libre sa ${country}.`,
    h1: `Makilala ang mga tao malapit sa iyo sa ${city}.`,
    intro: `Sa ${city}, lalo na sa paligid ng ${areas}, tinutulungan ka ng Sigo na makita ang mga adultong 18+ na malapit at magsimula ng pribadong usapan. ${note} Walang public feed at walang paligsahan sa followers — mga profile, mensahe at tawag lang sa sarili mong bilis.`,
    sections: [
      { h: `Malapit sa ${city}, hindi ibinubunyag ang address`, p: `Nagpapakita ang Discover ng tantyang distansya para sa mga tao sa paligid ng ${city}. Hindi kailanman ipinapakita ang eksaktong lokasyon mo, at mababago mo ang location permission sa telepono at sa app anumang oras.` },
      { h: `Mula ${areas} hanggang pribadong chat`, p: `${note} Basahin ang profile, humanap ng pagkakapareho at magsimula sa simpleng hi. Ang mga larawan, video at voice note ay nasa loob lang ng usapan; maaari kang mag-block o mag-report sa ilang tap.` },
      { h: `Video call lang kapag parehong pumayag`, p: `Ang video o voice call ay nagsisimula sa loob ng chat, hindi sa public profile. Maaari kang mag-text pa rin o balewalain ang tawag kung hindi ka pa handa. Kayang i-translate ang mga mensahe sa loob ng usapan.` },
    ],
    faqs: [
      { q: `Paano gumagana ang Sigo sa ${city}?`, a: `Sa ${city}, makikita mo ang mga profile na malapit, makakapagpadala ng pribadong mensahe at makakapagsimula ng video o voice call kapag pareho kayong sang-ayon. Para sa adults 18+ ang Sigo at libre ang download.` },
      { q: `Nakikita ba ang eksaktong lokasyon ko sa ${city}?`, a: `Hindi. Tantyang distansya lang ang ginagamit ng Discover. Maaari mong banggitin ang lugar tulad ng ${areas} sa bio, ngunit hindi kailanman ibinabahagi ang address at eksaktong lokasyon mo.` },
      { q: `Kailangan ba ng video call para gamitin ang Sigo sa ${city}?`, a: `Hindi. Puwede kang manatili sa text o voice. Nagsisimula lang ang video call sa loob ng chat kapag pareho kayong komportable, at opsyonal ang camera.` },
    ],
  }),
  ar: ({ city, areas, note, country }) => ({
    title: `Sigo ${city} — دردشة خاصة مع بالغين قريبين منك`,
    description: `Sigo في ${city}: تعرّف على بالغين 18+ قرب ${areas}، دردشة خاصة، ترجمة داخل المحادثة، ومكالمة فقط بموافقة الطرفين. مجاني في ${country}.`,
    h1: `تعرّف على أشخاص قريبين منك في ${city}.`,
    intro: `في ${city}، وحول ${areas}، يساعدك Sigo على اكتشاف بالغين 18+ في محيطك وبدء محادثة خاصة بهدوء. ${note} لا يوجد موجز عام ولا سباق على المتابعين — فقط ملفات ورسائل ومكالمات بالوتيرة التي تختارها.`,
    sections: [
      { h: `قرب تقريبي في ${city} دون كشف عنوانك`, p: `يعرض قسم الاستكشاف مسافة تقريبية للأشخاص حول ${city}. لا يظهر عنوانك أو موقعك الدقيق لأي مستخدم، ويمكنك تعديل صلاحية الموقع من هاتفك ومن التطبيق في أي وقت.` },
      { h: `من ${areas} إلى محادثة خاصة`, p: `${note} اقرأ الملف، وابحث عن نقطة مشتركة، وابدأ بتحية بسيطة. تبقى الرسائل والصور والملاحظات الصوتية داخل المحادثة، ويمكنك حظر أي حساب أو الإبلاغ عنه بخطوات قليلة.` },
      { h: `المكالمة لا تبدأ إلا بموافقتكما في ${city}`, p: `تبدأ مكالمة الفيديو أو الصوت من داخل المحادثة وليس من ملف عام. إذا لم تكن مستعدًا، تابع الكتابة أو تجاهل المكالمة، ويمكن ترجمة الرسائل داخل الحديث عندما تتحدثان لغتين مختلفتين.` },
    ],
    faqs: [
      { q: `كيف يعمل Sigo في ${city}؟`, a: `في ${city} يمكنك استعراض الملفات القريبة وإرسال رسائل خاصة وبدء مكالمة صوت أو فيديو عندما يتفق الطرفان. التطبيق مخصص للبالغين 18+ وتنزيله مجاني.` },
      { q: `هل يظهر موقعي الدقيق في ${city}؟`, a: `لا. يعتمد الاستكشاف على مسافة تقريبية فقط. يمكنك ذكر منطقة مثل ${areas} في تعريفك، لكن عنوانك وموقعك الدقيق لا يُشاركان مع المستخدمين.` },
      { q: `هل المكالمة إلزامية لاستخدام Sigo في ${city}؟`, a: `لا. يمكنك الاكتفاء بالكتابة أو بالمكالمة الصوتية. لا تبدأ مكالمة الفيديو إلا من داخل المحادثة عندما يكون الطرفان مرتاحين، والكاميرا اختيارية دائمًا.` },
    ],
  }),
  pt: ({ city, areas, note, country }) => ({
    title: `Sigo ${city} — Conheça adultos perto de você`,
    description: `Sigo em ${city}: conheça adultos 18+ perto de ${areas}, converse em privado, traduza mensagens e faça chamadas só com acordo. Grátis no ${country}.`,
    h1: `Conheça pessoas perto de você em ${city}.`,
    intro: `Em ${city}, especialmente perto de ${areas}, o Sigo ajuda você a descobrir adultos 18+ na sua região e iniciar uma conversa privada. ${note} Sem feed público e sem disputa por seguidores — só perfis, mensagens e chamadas no seu ritmo.`,
    sections: [
      { h: `Perto de você em ${city}, sem expor seu endereço`, p: `A aba Descobrir mostra uma distância aproximada para pessoas em ${city} e região. Seu endereço e localização exata nunca aparecem para outras pessoas, e você pode ajustar as permissões de localização no celular e no app.` },
      { h: `De ${areas} para um chat privado`, p: `${note} Leia o perfil, encontre algo em comum e comece com um oi simples. Mensagens, fotos e áudios ficam dentro da conversa, e você pode bloquear ou denunciar uma conta em poucos toques.` },
      { h: `Chamada de vídeo só com acordo em ${city}`, p: `A chamada de vídeo ou de voz começa de dentro do chat, nunca de um perfil público. Se preferir, continue no texto ou ignore a chamada. As mensagens também podem ser traduzidas dentro da conversa.` },
    ],
    faqs: [
      { q: `Como funciona o Sigo em ${city}?`, a: `Em ${city} você pode descobrir perfis próximos, enviar mensagens privadas e iniciar uma chamada de vídeo ou voz quando as duas pessoas concordam. O app é para adultos 18+ e o download é gratuito.` },
      { q: `Minha localização exata aparece em ${city}?`, a: `Não. O Descobrir usa apenas uma distância aproximada. Você pode citar uma região como ${areas} na bio, mas seu endereço e localização exata nunca são compartilhados.` },
      { q: `Preciso fazer chamada de vídeo para usar o Sigo em ${city}?`, a: `Não. Você pode ficar só no texto ou na voz. A chamada de vídeo só começa dentro da conversa quando as duas pessoas estão confortáveis, e a câmera é sempre opcional.` },
    ],
  }),
  hi: ({ city, areas, note, country }) => ({
    title: `Sigo ${city} — आस-पास के वयस्कों से निजी चैट`,
    description: `Sigo ${city}: ${areas} के आस-पास वयस्कों (18+) से निजी चैट, संदेशों का अनुवाद और दोनों की सहमति से ही वीडियो या वॉइस कॉल। ${country} में मुफ़्त।`,
    h1: `${city} में अपने आस-पास के लोगों से मिलिए।`,
    intro: `${city} में, खासकर ${areas} के आस-पास, Sigo आपको वयस्कों (18+) को खोजने और निजी बातचीत शुरू करने का शांत तरीका देता है। ${note} कोई पब्लिक फ़ीड नहीं, फ़ॉलोअर की रेस नहीं — सिर्फ़ प्रोफ़ाइल, संदेश और आपकी अपनी रफ़्तार।`,
    sections: [
      { h: `${city} में पास होना, पता उजागर हुए बिना`, p: `डिस्कवर ${city} और आस-पास के लोगों के लिए अनुमानित दूरी दिखाता है। आपका सटीक स्थान कभी नहीं दिखाया जाता, और लोकेशन की अनुमति आप फ़ोन तथा ऐप की सेटिंग से कभी भी बदल सकते हैं।` },
      { h: `${areas} से निजी चैट तक`, p: `${note} प्रोफ़ाइल पढ़ें, समान बातें खोजें और सीधे नमस्ते से बातचीत शुरू करें। संदेश, फ़ोटो और वॉइस नोट चैट के अंदर ही रहते हैं, और आप कुछ ही टैप में किसी खाते को ब्लॉक या रिपोर्ट कर सकते हैं।` },
      { h: `${city} में वीडियो कॉल दोनों की सहमति से`, p: `वीडियो या वॉइस कॉल चैट के अंदर से शुरू होती है, किसी पब्लिक प्रोफ़ाइल से नहीं। तैयार नहीं हैं तो टेक्स्ट पर रहें या कॉल अनदेखा करें। बातचीत के दौरान संदेशों का अनुवाद भी किया जा सकता है।` },
    ],
    faqs: [
      { q: `${city} में Sigo कैसे काम करता है?`, a: `${city} में आप आस-पास की प्रोफ़ाइलें देख सकते हैं, निजी संदेश भेज सकते हैं और दोनों की सहमति से वीडियो या वॉइस कॉल शुरू कर सकते हैं। Sigo वयस्कों (18+) के लिए है और डाउनलोड मुफ़्त है।` },
      { q: `क्या ${city} में मेरी सटीक लोकेशन दिखती है?`, a: `नहीं। डिस्कवर सिर्फ़ अनुमानित दूरी दिखाता है। आप अपनी बायो में ${areas} जैसा इलाका लिख सकते हैं, लेकिन आपका पता और सटीक स्थान कभी साझा नहीं किया जाता।` },
      { q: `${city} में Sigo के लिए वीडियो कॉल ज़रूरी है?`, a: `नहीं। आप टेक्स्ट या वॉइस पर रह सकते हैं। वीडियो कॉल सिर्फ़ चैट के अंदर शुरू होती है जब दोनों सहज हों, और कैमरा हमेशा वैकल्पिक होता है।` },
    ],
  }),
  ...WORLD_CITY_TEMPLATES,
};

export function cityPath(city) {
  return `/${city.language}/${city.countrySlug}/${city.slug}/`;
}

function buildCity(country, entry) {
  const build = TEMPLATES[country.language];
  if (!build) throw new Error(`No city template for language: ${country.language}`);
  const note = entry.note || DEFAULT_CITY_NOTES[country.language] || entry.name;
  const areas = entry.areas || entry.name;
  const copy = build({
    city: entry.name,
    areas,
    note,
    country: country.name,
  });
  return {
    key: `${country.key}-${entry.key}`,
    cityKey: `${country.cluster}-${entry.key}`,
    countryKey: country.key,
    countryCluster: country.cluster,
    countryName: country.name,
    countrySlug: country.slug,
    language: country.language,
    slug: entry.slug,
    hreflang: country.hreflang,
    name: entry.name,
    areas,
    note,
    meta: { title: copy.title, description: copy.description },
    h1: copy.h1,
    intro: copy.intro,
    sections: copy.sections,
    faqs: copy.faqs,
  };
}

function cityEntriesFor(country) {
  const base = CITY_SETS[country.key] || [];
  if (country.key === 'tr-turkiye') {
    const seen = new Set(base.map((entry) => entry.key));
    return [...base, ...TURKEY_CITY_ENTRIES.filter((entry) => !seen.has(entry.key))];
  }
  return base;
}

export const CITIES = COUNTRIES.flatMap((country) =>
  cityEntriesFor(country).map((entry) => buildCity(country, entry)),
);

export function citiesForCountry(countryKey) {
  return CITIES.filter((city) => city.countryKey === countryKey);
}

export function getCityPage(language, countrySlug, citySlug) {
  return (
    CITIES.find(
      (city) =>
        city.language === language && city.countrySlug === countrySlug && city.slug === citySlug,
    ) || null
  );
}
