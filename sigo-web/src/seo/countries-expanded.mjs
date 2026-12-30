// Additional country and city pages generated from localized templates for
// every language on the site, expanding coverage beyond the original 17
// hub countries. Each country page links to its five major city pages.

const RAW_COUNTRIES = [
  // ------------------------------------------------------------------ English
  { lang: 'en', slug: 'united-states', hreflang: 'en-US', cluster: 'united-states', name: 'United States', cities: [
    ['New York', 'new-york', 'Manhattan, Brooklyn, Queens'], ['Los Angeles', 'los-angeles', 'Downtown, Hollywood, Santa Monica'],
    ['Chicago', 'chicago', 'Loop, Lincoln Park, Wicker Park'], ['Houston', 'houston', 'Downtown, Montrose, The Heights'],
    ['Miami', 'miami', 'Brickell, South Beach, Wynwood'] ] },
  { lang: 'en', slug: 'united-kingdom', hreflang: 'en-GB', cluster: 'united-kingdom', name: 'United Kingdom', cities: [
    ['London', 'london', 'Soho, Camden, Shoreditch'], ['Manchester', 'manchester', 'Northern Quarter, Deansgate, Ancoats'],
    ['Birmingham', 'birmingham', 'City Centre, Digbeth, Jewellery Quarter'], ['Liverpool', 'liverpool', 'Ropewalks, Baltic Triangle, Waterfront'],
    ['Glasgow', 'glasgow', 'Merchant City, West End, Finnieston'] ] },
  { lang: 'en', slug: 'canada', hreflang: 'en-CA', cluster: 'canada', name: 'Canada', cities: [
    ['Toronto', 'toronto', 'Downtown, King West, Leslieville'], ['Vancouver', 'vancouver', 'Yaletown, Kitsilano, Gastown'],
    ['Montreal', 'montreal', 'Plateau, Old Port, Mile End'], ['Calgary', 'calgary', 'Beltline, Kensington, Downtown'],
    ['Ottawa', 'ottawa', 'ByWard Market, Centretown, Hintonburg'] ] },
  { lang: 'en', slug: 'australia', hreflang: 'en-AU', cluster: 'australia', name: 'Australia', cities: [
    ['Sydney', 'sydney', 'CBD, Surry Hills, Bondi'], ['Melbourne', 'melbourne', 'CBD, Fitzroy, St Kilda'],
    ['Brisbane', 'brisbane', 'CBD, Fortitude Valley, South Bank'], ['Perth', 'perth', 'CBD, Northbridge, Fremantle'],
    ['Gold Coast', 'gold-coast', 'Surfers Paradise, Broadbeach'] ] },
  { lang: 'en', slug: 'nigeria', hreflang: 'en-NG', cluster: 'nigeria', name: 'Nigeria', cities: [
    ['Lagos', 'lagos', 'Victoria Island, Lekki, Ikeja'], ['Abuja', 'abuja', 'Wuse, Maitama, Garki'],
    ['Port Harcourt', 'port-harcourt', 'GRA, Old GRA, Trans Amadi'], ['Ibadan', 'ibadan', 'Bodija, Dugbe, Challenge'],
    ['Kano', 'kano', 'Sabon Gari, Nassarawa, Fagge'] ] },
  { lang: 'en', slug: 'kenya', hreflang: 'en-KE', cluster: 'kenya', name: 'Kenya', cities: [
    ['Nairobi', 'nairobi', 'Westlands, Kilimani, CBD'], ['Mombasa', 'mombasa', 'Nyali, Bamburi, Old Town'],
    ['Kisumu', 'kisumu', 'Milimani, CBD, Nyalenda'], ['Nakuru', 'nakuru', 'CBD, Milimani, Section 58'],
    ['Eldoret', 'eldoret', 'CBD, Elgon View, Langas'] ] },
  { lang: 'en', slug: 'ghana', hreflang: 'en-GH', cluster: 'ghana', name: 'Ghana', cities: [
    ['Accra', 'accra', 'Osu, East Legon, Labone'], ['Kumasi', 'kumasi', 'Adum, Nhyiaeso, Asokwa'],
    ['Tamale', 'tamale', 'CBD, Vittin, Lamashegu'], ['Takoradi', 'takoradi', 'Market Circle, Beach Road, Anaji'],
    ['Cape Coast', 'cape-coast', 'Town Centre, Pedu, Ola'] ] },
  { lang: 'en', slug: 'south-africa', hreflang: 'en-ZA', cluster: 'south-africa', name: 'South Africa', cities: [
    ['Johannesburg', 'johannesburg', 'Sandton, Rosebank, Melville'], ['Cape Town', 'cape-town', 'City Bowl, Sea Point, Woodstock'],
    ['Durban', 'durban', 'Umhlanga, Morningside, Beachfront'], ['Pretoria', 'pretoria', 'Hatfield, Menlyn, Brooklyn'],
    ['Port Elizabeth', 'port-elizabeth', 'Summerstrand, Central, Walmer'] ] },
  // ------------------------------------------------------------------ Spanish
  { lang: 'es', slug: 'mexico', hreflang: 'es-MX', cluster: 'mexico', name: 'México', cities: [
    ['Ciudad de México', 'ciudad-de-mexico', 'Roma, Condesa, Polanco'], ['Guadalajara', 'guadalajara', 'Centro, Chapultepec, Zapopan'],
    ['Monterrey', 'monterrey', 'Barrio Antiguo, San Pedro, Centro'], ['Puebla', 'puebla', 'Centro Histórico, La Paz, Angelópolis'],
    ['Tijuana', 'tijuana', 'Zona Río, Playas, Centro'] ] },
  { lang: 'es', slug: 'argentina', hreflang: 'es-AR', cluster: 'argentina', name: 'Argentina', cities: [
    ['Buenos Aires', 'buenos-aires', 'Palermo, Belgrano, San Telmo'], ['Córdoba', 'cordoba', 'Nueva Córdoba, Güemes, Centro'],
    ['Rosario', 'rosario', 'Centro, Pichincha, Puerto Norte'], ['Mendoza', 'mendoza', 'Villa Nueva, Godoy Cruz, Chacras de Coria'],
    ['La Plata', 'la-plata', 'Centro, Tolosa, City Bell'] ] },
  { lang: 'es', slug: 'peru', hreflang: 'es-PE', cluster: 'peru', name: 'Perú', cities: [
    ['Lima', 'lima', 'Miraflores, Barranco, San Isidro'], ['Arequipa', 'arequipa', 'Centro Histórico, Yanahuara, Cayma'],
    ['Trujillo', 'trujillo', 'Centro, Víctor Larco, California'], ['Chiclayo', 'chiclayo', 'Centro, Santa Victoria, Pimentel'],
    ['Cusco', 'cusco', 'Centro Histórico, San Blas, Wanchaq'] ] },
  { lang: 'es', slug: 'chile', hreflang: 'es-CL', cluster: 'chile', name: 'Chile', cities: [
    ['Santiago', 'santiago', 'Providencia, Las Condes, Ñuñoa'], ['Valparaíso', 'valparaiso', 'Cerro Alegre, Cerro Concepción, El Plan'],
    ['Concepción', 'concepcion', 'Centro, Barrio Universitario, San Pedro'], ['Antofagasta', 'antofagasta', 'Centro, Playa Amarilla, Jardines del Sur'],
    ['Viña del Mar', 'vina-del-mar', 'Centro, Recreo, Jardín del Mar'] ] },
  { lang: 'es', slug: 'ecuador', hreflang: 'es-EC', cluster: 'ecuador', name: 'Ecuador', cities: [
    ['Quito', 'quito', 'La Mariscal, La Floresta, Cumbayá'], ['Guayaquil', 'guayaquil', 'Urdesa, Kennedy, Samborondón'],
    ['Cuenca', 'cuenca', 'Centro Histórico, El Vergel, Challuabamba'], ['Manta', 'manta', 'Barbasquillo, Murciélago, Tarqui'],
    ['Ambato', 'ambato', 'Ficoa, Centro, Huachi'] ] },
  { lang: 'es', slug: 'guatemala', hreflang: 'es-GT', cluster: 'guatemala', name: 'Guatemala', cities: [
    ['Ciudad de Guatemala', 'ciudad-de-guatemala', 'Zona 10, Zona 4, Zona 15'], ['Quetzaltenango', 'quetzaltenango', 'Centro Histórico, Zona 3, La Democracia'],
    ['Antigua Guatemala', 'antigua-guatemala', 'Centro, San Pedro, El Hato'], ['Escuintla', 'escuintla', 'Centro, Cuyuta, Puerto San José'],
    ['Cobán', 'coban', 'Centro, Tactic, San Pedro Carchá'] ] },
  { lang: 'es', slug: 'bolivia', hreflang: 'es-BO', cluster: 'bolivia', name: 'Bolivia', cities: [
    ['Santa Cruz de la Sierra', 'santa-cruz', 'Equipetrol, Centro, Urbarí'], ['La Paz', 'la-paz', 'Sopocachi, Zona Sur, Centro'],
    ['Cochabamba', 'cochabamba', 'Centro, Queru Queru, Cala Cala'], ['Sucre', 'sucre', 'Centro Histórico, Recoleta, Huayrapata'],
    ['El Alto', 'el-alto', 'Ciudad Satélite, Río Seco, 16 de Julio'] ] },
  { lang: 'es', slug: 'dominican-republic', hreflang: 'es-DO', cluster: 'dominican-republic', name: 'República Dominicana', cities: [
    ['Santo Domingo', 'santo-domingo', 'Piantini, Zona Colonial, Gazcue'], ['Santiago', 'santiago', 'Los Jardines, Gurabo'],
    ['Punta Cana', 'punta-cana', 'Bávaro, Cap Cana, Uvero Alto'], ['La Romana', 'la-romana', 'Casa de Campo, Centro, Bayahíbe'],
    ['Puerto Plata', 'puerto-plata', 'Centro, Playa Dorada, Sosúa'] ] },
  { lang: 'es', slug: 'uruguay', hreflang: 'es-UY', cluster: 'uruguay', name: 'Uruguay', cities: [
    ['Montevideo', 'montevideo', 'Pocitos, Ciudad Vieja, Punta Carretas'], ['Punta del Este', 'punta-del-este', 'Playa Brava, La Barra, Península'],
    ['Salto', 'salto', 'Centro, Costanera, Saladero'], ['Paysandú', 'paysandu', 'Centro, Parada Norte, San Félix'],
    ['Colonia del Sacramento', 'colonia-del-sacramento', 'Barrio Histórico, Centro'] ] },
  { lang: 'es', slug: 'costa-rica', hreflang: 'es-CR', cluster: 'costa-rica', name: 'Costa Rica', cities: [
    ['San José', 'san-jose', 'Escalante, Sabana, Rohrmoser'], ['Alajuela', 'alajuela', 'Centro, Tacares, Ciudad Quesada'],
    ['Cartago', 'cartago', 'Centro, Paraíso, Tres Ríos'], ['Heredia', 'heredia', 'Centro, Belén, Santo Domingo'],
    ['Liberia', 'liberia', 'Centro, Guardia, Playas del Coco'] ] },
  // ---------------------------------------------------------------- Portuguese
  { lang: 'pt', slug: 'portugal', hreflang: 'pt-PT', cluster: 'portugal', name: 'Portugal', cities: [
    ['Lisboa', 'lisboa', 'Chiado, Bairro Alto, Alfama'], ['Porto', 'porto', 'Ribeira, Boavista, Foz'],
    ['Braga', 'braga', 'Centro, Gualtar, Bom Jesus'], ['Coimbra', 'coimbra', 'Baixa, Santa Clara, University Hill'],
    ['Faro', 'faro', 'Centro, Praia de Faro, Montenegro'] ] },
  { lang: 'pt', slug: 'angola', hreflang: 'pt-AO', cluster: 'angola', name: 'Angola', cities: [
    ['Luanda', 'luanda', 'Talatona, Miramar, Cazenga'], ['Benguela', 'benguela', 'Centro, Praia Morena, Cavaco'],
    ['Huambo', 'huambo', 'Centro, Bairro Benfica, Sanjo'], ['Lobito', 'lobito', 'Restinga, Centro, Canata'],
    ['Lubango', 'lubango', 'Centro, Tchioco, Humpata'] ] },
  { lang: 'pt', slug: 'mocambique', hreflang: 'pt-MZ', cluster: 'mocambique', name: 'Moçambique', cities: [
    ['Maputo', 'maputo', 'Polana, Sommerschield, Baixa'], ['Matola', 'matola', 'Machava, Fomento, Liberdade'],
    ['Beira', 'beira', 'Macuti, Ponta Gêa, Chiveve'], ['Nampula', 'nampula', 'Muhala, Cidade Alta, Anchilo'],
    ['Quelimane', 'quelimane', 'Centro, Coalane, Sangariveira'] ] },
  // ------------------------------------------------------------------- Arabic
  { lang: 'ar', slug: 'algeria', hreflang: 'ar-DZ', cluster: 'algeria', name: 'الجزائر', cities: [
    ['الجزائر العاصمة', 'algiers', 'حيدرة، القبة، باب الزوار'], ['وهران', 'oran', 'وسط المدينة، أكيدال، بئر الجير'],
    ['قسنطينة', 'constantine', 'وسط المدينة، علي منجلي، الخروب'], ['عنابة', 'annaba', 'وسط المدينة، الكورنيش، سيدي عمار'],
    ['سطيف', 'setif', 'وسط المدينة، الهضاب، العلمة'] ] },
  { lang: 'ar', slug: 'tunisia', hreflang: 'ar-TN', cluster: 'tunisia', name: 'تونس', cities: [
    ['تونس العاصمة', 'tunis', 'المرسى، المنار، وسط المدينة'], ['صفاقس', 'sfax', 'وسط المدينة، سيدي منصور، قرقاع'],
    ['سوسة', 'sousse', 'وسط المدينة، سياف، القنطاوي'], ['القيروان', 'kairouan', 'المدينة العتيقة، المنزل، حي النصر'],
    ['بنزرت', 'bizerte', 'وسط المدينة، حي الأندلس، رأس الجبل'] ] },
  { lang: 'ar', slug: 'jordan', hreflang: 'ar-JO', cluster: 'jordan', name: 'الأردن', cities: [
    ['عمّان', 'amman', 'عبدون، جبلة الحسين، الدوار السابع'], ['إربد', 'irbid', 'وسط المدينة، حوارة، الرابية'],
    ['الزرقاء', 'zarqa', 'وسط المدينة، حي معصوم، الرصيفة'], ['العقبة', 'aqaba', 'المنطقة الحرة، الشاطئ الجنوبي، وسط المدينة'],
    ['السلط', 'salt', 'وسط المدينة، عين الجوزة، اليزيدية'] ] },
  { lang: 'ar', slug: 'lebanon', hreflang: 'ar-LB', cluster: 'lebanon', name: 'لبنان', cities: [
    ['بيروت', 'beirut', 'الحمرا، الأشرفية، مار مخايل'], ['طرابلس، لبنان', 'tripoli', 'الميناء، التل، القبة'],
    ['صيدا', 'sidon', 'وسط المدينة، الهلالية، الحارة الفوقا'], ['صور، لبنان', 'tyre', 'وسط المدينة، الرمل، البص'],
    ['زحلة', 'zahle', 'وسط المدينة، كسارة، المدينة الصناعية'] ] },
  { lang: 'ar', slug: 'iraq', hreflang: 'ar-IQ', cluster: 'iraq', name: 'العراق', cities: [
    ['بغداد', 'baghdad', 'الكرادة، المنصور، الجادرية'], ['البصرة', 'basra', 'العشار، المنصورية، شط العرب'],
    ['الموصل', 'mosul', 'وسط المدينة، حي الزهراء، الدواسة'], ['أربيل', 'erbil', 'عينكاوا، المنصور، وسط المدينة'],
    ['النجف', 'najaf', 'وسط المدينة، حي السلام، الكوفة'] ] },
  { lang: 'ar', slug: 'libya', hreflang: 'ar-LY', cluster: 'libya', name: 'ليبيا', cities: [
    ['طرابلس، ليبيا', 'tripoli', 'حي الأندلس، الظهرة، وسط المدينة'], ['بنغازي', 'benghazi', 'وسط المدينة، الكيش، قاريونس'],
    ['مصراتة', 'misrata', 'وسط المدينة، الزروق، قصر أحمد'], ['الزاوية', 'zawiya', 'وسط المدينة، البيضاء، الصابرية'],
    ['سبها', 'sabha', 'وسط المدينة، المهدية، القرضة'] ] },
  // ------------------------------------------------------------------- French
  { lang: 'fr', slug: 'belgique', hreflang: 'fr-BE', cluster: 'belgique', name: 'Belgique', cities: [
    ['Bruxelles', 'bruxelles', 'Ixelles, Saint-Gilles, Centre'], ['Anvers', 'anvers', 'Centre, Zurenborg, Berchem'],
    ['Liège', 'liege', 'Centre, Outremeuse, Guillemins'], ['Gand', 'gand', 'Centre, Patershol, Sint-Pieters'],
    ['Charleroi', 'charleroi', 'Centre, Ville-Haute, Marcinelle'] ] },
  { lang: 'fr', slug: 'suisse', hreflang: 'fr-CH', cluster: 'suisse', name: 'Suisse', cities: [
    ['Genève', 'geneve', 'Eaux-Vives, Plainpalais, Paquis'], ['Lausanne', 'lausanne', 'Ouchy, Flon, Centre'],
    ['Zurich', 'zurich', 'Niederdorf, Kreis 4, Enge'], ['Bâle', 'bale', 'Centre, Kleinbasel, St-Louis'],
    ['Berne', 'berne', 'Vieille-Ville, Breitenrain, Lorraine'] ] },
  { lang: 'fr', slug: 'canada', hreflang: 'fr-CA', cluster: 'canada', name: 'Canada', cities: [
    ['Montréal', 'montreal', 'Plateau, Vieux-Port, Mile End'], ['Québec', 'quebec', 'Vieux-Québec, Saint-Roch, Limoilou'],
    ['Laval', 'laval', 'Chomedey, Sainte-Rose, Duvernay'], ['Gatineau', 'gatineau', 'Hull, Aylmer, Plateau'],
    ['Sherbrooke', 'sherbrooke', 'Centre-ville, Jacques-Cartier, Fleurimont'] ] },
  { lang: 'fr', slug: 'cote-divoire', hreflang: 'fr-CI', cluster: 'cote-divoire', name: "Côte d'Ivoire", cities: [
    ['Abidjan', 'abidjan', 'Cocody, Plateau, Marcory'], ['Bouaké', 'bouake', 'Centre, Air France, Belleville'],
    ['Yamoussoukro', 'yamoussoukro', 'Centre, Habitat, Millionnaire'], ['Daloa', 'daloa', 'Centre, Lobia, Tazibouo'],
    ['San-Pédro', 'san-pedro', 'Centre, Bardot, Balmer'] ] },
  { lang: 'fr', slug: 'senegal', hreflang: 'fr-SN', cluster: 'senegal', name: 'Sénégal', cities: [
    ['Dakar', 'dakar', 'Almadies, Plateau, Ouakam'], ['Thiès', 'thies', 'Centre, Escale, Randoulène'],
    ['Touba', 'touba', 'Centre, Gouye Mbind, Darou Khoudoss'], ['Kaolack', 'kaolack', 'Centre, Médina Baye, Léona'],
    ['Saint-Louis', 'saint-louis', 'Nord, Guet Ndar, Sor'] ] },
  { lang: 'fr', slug: 'cameroun', hreflang: 'fr-CM', cluster: 'cameroun', name: 'Cameroun', cities: [
    ['Douala', 'douala', 'Bonapriso, Bonanjo, Akwa'], ['Yaoundé', 'yaounde', 'Bastos, Centre, Nlongkak'],
    ['Garoua', 'garoua', 'Centre, Poumpoumré, Roumdé Adjia'], ['Bafoussam', 'bafoussam', 'Centre, Kamkop, Tamdja'],
    ['Bamenda', 'bamenda', 'Centre, Nkwen, Mankon'] ] },
  { lang: 'fr', slug: 'rdc', hreflang: 'fr-CD', cluster: 'rdc', name: 'République démocratique du Congo', cities: [
    ['Kinshasa', 'kinshasa', 'Gombe, Lingwala, Bandalungwa'], ['Lubumbashi', 'lubumbashi', 'Centre, Golf, Kipushi'],
    ['Mbuji-Mayi', 'mbuji-mayi', 'Centre, Bipemba, Diulu'], ['Goma', 'goma', 'Centre, Katindo, Himbi'],
    ['Kisangani', 'kisangani', 'Centre, Makiso, Tshopo'] ] },
  // -------------------------------------------------------------------- German
  { lang: 'de', slug: 'oesterreich', hreflang: 'de-AT', cluster: 'oesterreich', name: 'Österreich', cities: [
    ['Wien', 'wien', 'Neubau, Alsergrund, Leopoldstadt'], ['Graz', 'graz', 'Innere Stadt, Lend, Geidorf'],
    ['Linz', 'linz', 'Innenstadt, Urfahr, Bindermichl'], ['Salzburg', 'salzburg', 'Altstadt, Schallmoos, Mülln'],
    ['Innsbruck', 'innsbruck', 'Altstadt, Wilten, Pradl'] ] },
  { lang: 'de', slug: 'schweiz', hreflang: 'de-CH', cluster: 'suisse', name: 'Schweiz', cities: [
    ['Zürich', 'zuerich', 'Niederdorf, Kreis 4, Enge'], ['Basel', 'basel', 'Zentrum, Kleinbasel, St. Johann'],
    ['Bern', 'bern', 'Altstadt, Breitenrain, Lorraine'], ['Luzern', 'luzern', 'Altstadt, Neustadt, Tribschen'],
    ['St. Gallen', 'st-gallen', 'Altstadt, Lachen, Winkeln'] ] },
  { lang: 'de', slug: 'belgien', hreflang: 'de-BE', cluster: 'belgique', name: 'Belgien', cities: [
    ['Brüssel', 'bruessel', 'Ixelles, Saint-Gilles, Zentrum'], ['Antwerpen', 'antwerpen', 'Zentrum, Zurenborg, Berchem'],
    ['Lüttich', 'luettich', 'Zentrum, Outremeuse, Guillemins'], ['Gent', 'gent', 'Zentrum, Patershol, Sint-Pieters'],
    ['Brügge', 'bruegge', 'Altstadt, Sint-Anna, Kristus-Koning'] ] },
  // ------------------------------------------------------------------- Russian
  { lang: 'ru', slug: 'kazakhstan', hreflang: 'ru-KZ', cluster: 'kazakhstan', name: 'Казахстан', cities: [
    ['Алматы', 'almaty', 'Медеу, Бостандык, Алмалинский район'], ['Астана', 'astana', 'Есиль, Алматы, Сарыарка'],
    ['Шымкент', 'shymkent', 'Центр, Абайский район, Енбекшинский район'], ['Караганда', 'karaganda', 'Центр, Юго-Восток, Майкудук'],
    ['Актобе', 'aktobe', 'Центр, Новый город, Старый город'] ] },
  { lang: 'ru', slug: 'uzbekistan', hreflang: 'ru-UZ', cluster: 'uzbekistan', name: 'Узбекистан', cities: [
    ['Ташкент', 'tashkent', 'Юнусабад, Мирабад, Чиланзар'], ['Самарканд', 'samarkand', 'Центр, Регистан, Университетский бульвар'],
    ['Бухара', 'bukhara', 'Старый город, Ляби-Хауз, Новый город'], ['Наманган', 'namangan', 'Центр, Навбахор, Дахбед'],
    ['Андижан', 'andijan', 'Центр, Асака, Ханабад'] ] },
  { lang: 'ru', slug: 'belarus', hreflang: 'ru-BY', cluster: 'belarus', name: 'Беларусь', cities: [
    ['Минск', 'minsk', 'Центр, Немига, Троицкое предместье'], ['Гомель', 'gomel', 'Центр, Советский район, Новобелицкий район'],
    ['Могилёв', 'mogilev', 'Центр, Подниколье, Мир'], ['Витебск', 'vitebsk', 'Центр, Марковщина, Юрьева горка'],
    ['Гродно', 'grodno', 'Центр, Новый Свет, Форты'] ] },
  { lang: 'ru', slug: 'kyrgyzstan', hreflang: 'ru-KG', cluster: 'kyrgyzstan', name: 'Кыргызстан', cities: [
    ['Бишкек', 'bishkek', 'Центр, Асанбай, Джал'], ['Ош', 'osh', 'Центр, Сулайман-Тоо, Амир-Тимур'],
    ['Джалал-Абад', 'jalal-abad', 'Центр, Көк-Жаңгак, Сузак'], ['Каракол', 'karakol', 'Центр, Пристань-Пржевальск, Ак-Суу'],
    ['Токмок', 'tokmok', 'Центр, Промзона, Кара-Балта'] ] },
  { lang: 'ru', slug: 'armenia', hreflang: 'ru-AM', cluster: 'armenia', name: 'Армения', cities: [
    ['Ереван', 'yerevan', 'Кентрон, Арабкир, Норк-Мараш'], ['Гюмри', 'gyumri', 'Центр, Ани, Муш'],
    ['Ванадзор', 'vanadzor', 'Центр, Димитров, Каракилиса'], ['Вагаршапат', 'vagharshapat', 'Центр, Муш, Звартноц'],
    ['Абовян', 'abovyan', 'Центр, Котайк, Джрвеж'] ] },
  { lang: 'ru', slug: 'azerbaijan', hreflang: 'ru-AZ', cluster: 'azerbaijan', name: 'Азербайджан', cities: [
    ['Баку', 'baku', 'Насиминский район, Наримановский район, Приморский бульвар'], ['Гянджа', 'ganja', 'Центр, Аджикент, Гянджачай'],
    ['Сумгаит', 'sumgayit', 'Центр, Хыдырлы, Джаваншир'], ['Мингечевир', 'mingachevir', 'Центр, Мингячевирское водохранилище, Шеки'],
    ['Ленкорань', 'lankaran', 'Центр, Блиди, Гафтони'] ] },
  { lang: 'ru', slug: 'georgia', hreflang: 'ru-GE', cluster: 'georgia', name: 'Грузия', cities: [
    ['Тбилиси', 'tbilisi', 'Ваке, Сабуртало, Старый город'], ['Батуми', 'batumi', 'Центр, Старый город, Новый бульвар'],
    ['Кутаиси', 'kutaisi', 'Центр, Санаджия, Рустави'], ['Рустави', 'rustavi', 'Центр, Джерар, Панцишвили'],
    ['Телави', 'telavi', 'Центр, Алазани, Кварели'] ] },
  // ------------------------------------------------------------------- Chinese
  { lang: 'zh', slug: 'taiwan', hreflang: 'zh-TW', cluster: 'taiwan', name: '台湾', cities: [
    ['台北', 'taipei', '信义区、大安区、中山区'], ['高雄', 'kaohsiung', '左营区、苓雅区、盐埕区'],
    ['台中', 'taichung', '西屯区、北区、西区'], ['台南', 'tainan', '中西区、东区、安平区'],
    ['桃园', 'taoyuan', '中坜区、桃园区、八德区'] ] },
  { lang: 'zh', slug: 'xianggang', hreflang: 'zh-HK', cluster: 'hong-kong', name: '香港', cities: [
    ['香港岛', 'hong-kong-island', '中环、湾仔、铜锣湾'], ['九龙', 'kowloon', '尖沙咀、旺角、观塘'],
    ['沙田', 'shatin', '沙田市中心、大围、马鞍山'], ['屯门', 'tuen-mun', '屯门市中心、兆康、三圣'],
    ['元朗', 'yuen-long', '元朗市中心、天水围、锦田'] ] },
  // --------------------------------------------------------------------- Malay
  { lang: 'ms', slug: 'brunei', hreflang: 'ms-BN', cluster: 'brunei', name: 'Brunei', cities: [
    ['Bandar Seri Begawan', 'bandar-seri-begawan', 'Kiulap, Gadong, Pusat Bandar'], ['Kuala Belait', 'kuala-belait', 'Pekan Kuala Belait, Panaga, Rasau'],
    ['Seria', 'seria', 'Pekan Seria, Lumut, Anduki'], ['Tutong', 'tutong', 'Pekan Tutong, Sengkurong, Telisai'],
    ['Bangar', 'bangar', 'Pekan Bangar, Labu, Batu Apoi'] ] },
  // ------------------------------------------------------------------- Persian
  { lang: 'fa', slug: 'afghanistan', hreflang: 'fa-AF', cluster: 'afghanistan', name: 'افغانستان', cities: [
    ['کابل', 'kabul', 'شهرنو، وزیر اکبر خان، کارته سه'], ['هرات', 'herat', 'مرکز شهر، جاده مخابرات، شهرک وکیل'],
    ['مزار شریف', 'mazar-i-sharif', 'مرکز شهر، کارته صلح، ده‌دادی'], ['قندهار', 'kandahar', 'مرکز شهر، شهرک الفتح، عینو مینه'],
    ['جلال‌آباد', 'jalalabad', 'مرکز شهر، ورودی شهر، بهسود'] ] },
  { lang: 'fa', slug: 'tajikistan', hreflang: 'fa-TJ', cluster: 'tajikistan', name: 'تاجیکستان', cities: [
    ['دوشنبه', 'dushanbe', 'مرکز شهر، رودکی، شهمنصور'], ['خجند', 'khujand', 'مرکز شهر، پانچشانبه، بوستان'],
    ['کولاب', 'kulob', 'مرکز شهر، هوفالون، ینگی‌آباد'], ['باختر', 'bakhtar', 'مرکز شهر، کورگان‌تپه، نوآباد'],
    ['نارک', 'nurak', 'مرکز شهر، دره‌ی نارک، سرخ‌آب'] ] },
  // ---------------------------------------------------- Additional markets 2026
  // ------------------------------------------------------------------ English
  { lang: 'en', slug: 'pakistan', hreflang: 'en-PK', cluster: 'pakistan', name: 'Pakistan', cities: [
    ['Karachi', 'karachi', 'Clifton, Gulshan-e-Iqbal, DHA'], ['Lahore', 'lahore', 'Gulberg, DHA, Johar Town'],
    ['Islamabad', 'islamabad', 'F-7, Blue Area, Bahria Town'], ['Faisalabad', 'faisalabad', 'D Ground, Peoples Colony, Madina Town'],
    ['Peshawar', 'peshawar', 'University Town, Hayatabad, Saddar'] ] },
  { lang: 'en', slug: 'bangladesh', hreflang: 'en-BD', cluster: 'bangladesh', name: 'Bangladesh', cities: [
    ['Dhaka', 'dhaka', 'Gulshan, Banani, Dhanmondi'], ['Chattogram', 'chattogram', 'Agrabad, Khulshi, GEC'],
    ['Sylhet', 'sylhet', 'Zindabazar, Amberkhana, Shahjalal'], ['Khulna', 'khulna', 'Sonadanga, Khalishpur, Boyra'],
    ['Rajshahi', 'rajshahi', 'Shaheb Bazar, Uposhohor, Kazla'] ] },
  { lang: 'en', slug: 'vietnam', hreflang: 'en-VN', cluster: 'vietnam', name: 'Vietnam', cities: [
    ['Ho Chi Minh City', 'ho-chi-minh-city', 'District 1, District 3, Thu Duc'], ['Hanoi', 'hanoi', 'Hoan Kiem, Cau Giay, Tay Ho'],
    ['Da Nang', 'da-nang', 'Hai Chau, Son Tra, Ngu Hanh Son'], ['Hai Phong', 'hai-phong', 'Le Chan, Ngo Quyen, Hai An'],
    ['Can Tho', 'can-tho', 'Ninh Kieu, Cai Rang, Binh Thuy'] ] },
  { lang: 'en', slug: 'italy', hreflang: 'en-IT', cluster: 'italy', name: 'Italy', cities: [
    ['Rome', 'rome', 'Centro Storico, Trastevere, Prati'], ['Milan', 'milan', 'Brera, Navigli, Isola'],
    ['Naples', 'naples', 'Chiaia, Vomero, Centro Storico'], ['Turin', 'turin', 'Centro, San Salvario, Vanchiglia'],
    ['Florence', 'florence', 'Santa Croce, Oltrarno, Campo di Marte'] ] },
  { lang: 'en', slug: 'netherlands', hreflang: 'en-NL', cluster: 'netherlands', name: 'Netherlands', cities: [
    ['Amsterdam', 'amsterdam', 'Centrum, De Pijp, Jordaan'], ['Rotterdam', 'rotterdam', 'Centrum, Kop van Zuid, Kralingen'],
    ['The Hague', 'the-hague', 'Centrum, Scheveningen, Bezuidenhout'], ['Utrecht', 'utrecht', 'Binnenstad, Lombok, Oost'],
    ['Eindhoven', 'eindhoven', 'Centrum, Strijp-S, Woensel'] ] },
  { lang: 'en', slug: 'poland', hreflang: 'en-PL', cluster: 'poland', name: 'Poland', cities: [
    ['Warsaw', 'warsaw', 'Srodmiescie, Mokotow, Praga'], ['Krakow', 'krakow', 'Stare Miasto, Kazimierz, Podgorze'],
    ['Lodz', 'lodz', 'Piotrkowska, Srodmiescie, Widzew'], ['Wroclaw', 'wroclaw', 'Stare Miasto, Krzyki, Nadodrze'],
    ['Gdansk', 'gdansk', 'Glowne Miasto, Oliwa, Wrzeszcz'] ] },
  { lang: 'en', slug: 'ukraine', hreflang: 'en-UA', cluster: 'ukraine', name: 'Ukraine', cities: [
    ['Kyiv', 'kyiv', 'Pechersk, Podil, Obolon'], ['Kharkiv', 'kharkiv', 'Saltivka, Center, Oleksiyivka'],
    ['Odesa', 'odesa', 'Primorsky, Arcadia, Moldavanka'], ['Dnipro', 'dnipro', 'Center, Pobeda, Left Bank'],
    ['Lviv', 'lviv', 'Rynok Square, Sychiv, Pidzamche'] ] },
  { lang: 'en', slug: 'ethiopia', hreflang: 'en-ET', cluster: 'ethiopia', name: 'Ethiopia', cities: [
    ['Addis Ababa', 'addis-ababa', 'Bole, Kazanchis, Old Airport'], ['Dire Dawa', 'dire-dawa', 'Kezira, Sabian, Dechatu'],
    ['Mekelle', 'mekelle', 'Hadnet, Ayder, Hawelti'], ['Gondar', 'gondar', 'Arada, Piassa, Abay Mado'],
    ['Hawassa', 'hawassa', 'Lake Side, Tabor, Dato'] ] },
  { lang: 'en', slug: 'tanzania', hreflang: 'en-TZ', cluster: 'tanzania', name: 'Tanzania', cities: [
    ['Dar es Salaam', 'dar-es-salaam', 'Masaki, Oyster Bay, Kariakoo'], ['Dodoma', 'dodoma', 'Town Centre, Nzuguni, Chang\'ombe'],
    ['Mwanza', 'mwanza', 'Capripoint, Isamilo, Nyamagana'], ['Arusha', 'arusha', 'Sakina, Njiro, Town Centre'],
    ['Zanzibar City', 'zanzibar-city', 'Stone Town, Michenzani, Mwanakwerekwe'] ] },
  { lang: 'en', slug: 'uganda', hreflang: 'en-UG', cluster: 'uganda', name: 'Uganda', cities: [
    ['Kampala', 'kampala', 'Nakasero, Kololo, Bugolobi'], ['Gulu', 'gulu', 'Town Centre, Pece, Layibi'],
    ['Mbarara', 'mbarara', 'Town Centre, Kakoba, Kicwamba'], ['Jinja', 'jinja', 'Main Street, Walukuba, Njeru'],
    ['Mbale', 'mbale', 'Town Centre, Wanale, Nabumali'] ] },
  { lang: 'en', slug: 'zimbabwe', hreflang: 'en-ZW', cluster: 'zimbabwe', name: 'Zimbabwe', cities: [
    ['Harare', 'harare', 'Avondale, Borrowdale, CBD'], ['Bulawayo', 'bulawayo', 'Hillside, Suburbs, CBD'],
    ['Chitungwiza', 'chitungwiza', 'Zengeza, Seke, Manyame'], ['Mutare', 'mutare', 'City Centre, Dangamvura, Sakubva'],
    ['Gweru', 'gweru', 'City Centre, Mkoba, Ascot'] ] },
  { lang: 'en', slug: 'sri-lanka', hreflang: 'en-LK', cluster: 'sri-lanka', name: 'Sri Lanka', cities: [
    ['Colombo', 'colombo', 'Fort, Bambalapitiya, Cinnamon Gardens'], ['Kandy', 'kandy', 'City Centre, Peradeniya, Hantana'],
    ['Galle', 'galle', 'Fort, Unawatuna, City Centre'], ['Jaffna', 'jaffna', 'Nallur, City Centre, Chundikuli'],
    ['Negombo', 'negombo', 'Lewis Place, Negombo Beach, Town Centre'] ] },
  { lang: 'en', slug: 'singapore', hreflang: 'en-SG', cluster: 'singapore', name: 'Singapore', cities: [
    ['Singapore', 'singapore', 'Orchard, Marina Bay, Tiong Bahru'], ['Jurong East', 'jurong-east', 'Jurong Gateway, Lakeside, Teban'],
    ['Tampines', 'tampines', 'Tampines Central, Pasir Ris, Simei'], ['Woodlands', 'woodlands', 'Woodlands Centre, Admiralty, Marsiling'],
    ['Bedok', 'bedok', 'Bedok Central, East Coast, Kembangan'] ] },
  { lang: 'en', slug: 'new-zealand', hreflang: 'en-NZ', cluster: 'new-zealand', name: 'New Zealand', cities: [
    ['Auckland', 'auckland', 'CBD, Ponsonby, Parnell'], ['Wellington', 'wellington', 'CBD, Te Aro, Thorndon'],
    ['Christchurch', 'christchurch', 'Central City, Riccarton, Addington'], ['Hamilton', 'hamilton', 'CBD, Chartwell, Rototuna'],
    ['Tauranga', 'tauranga', 'CBD, Mount Maunganui, Papamoa'] ] },
  { lang: 'en', slug: 'ireland', hreflang: 'en-IE', cluster: 'ireland', name: 'Ireland', cities: [
    ['Dublin', 'dublin', 'Temple Bar, Rathmines, Docklands'], ['Cork', 'cork', 'City Centre, Blackrock, Douglas'],
    ['Galway', 'galway', 'Latin Quarter, Salthill, Eyre Square'], ['Limerick', 'limerick', 'City Centre, Castletroy, Adare'],
    ['Waterford', 'waterford', 'City Centre, Tramore, Ardkeen'] ] },
  { lang: 'en', slug: 'romania', hreflang: 'en-RO', cluster: 'romania', name: 'Romania', cities: [
    ['Bucharest', 'bucharest', 'Centrul Vechi, Floreasca, Aviatorilor'], ['Cluj-Napoca', 'cluj-napoca', 'Centru, Zorilor, Manastur'],
    ['Timisoara', 'timisoara', 'Cetate, Iosefin, Fabric'], ['Iasi', 'iasi', 'Centru, Copou, Nicolina'],
    ['Constanta', 'constanta', 'Centru, Mamaia, Tomis'] ] },
  { lang: 'en', slug: 'greece', hreflang: 'en-GR', cluster: 'greece', name: 'Greece', cities: [
    ['Athens', 'athens', 'Syntagma, Plaka, Kolonaki'], ['Thessaloniki', 'thessaloniki', 'Aristotelous, Kalamaria, Ladadika'],
    ['Patras', 'patras', 'Rio, City Centre, Psila Alonia'], ['Heraklion', 'heraklion', 'Center, Harbour, Knossos'],
    ['Larissa', 'larissa', 'Center, Frourio, Neapoli'] ] },
  { lang: 'en', slug: 'czechia', hreflang: 'en-CZ', cluster: 'czechia', name: 'Czechia', cities: [
    ['Prague', 'prague', 'Old Town, Vinohrady, Zizkov'], ['Brno', 'brno', 'City Centre, Zabovresky, Kralovo Pole'],
    ['Ostrava', 'ostrava', 'City Centre, Poruba, Vitkovice'], ['Plzen', 'plzen', 'Old Town, Bory, Doubravka'],
    ['Olomouc', 'olomouc', 'Historic Centre, Neředin, Povel'] ] },
  { lang: 'en', slug: 'sweden', hreflang: 'en-SE', cluster: 'sweden', name: 'Sweden', cities: [
    ['Stockholm', 'stockholm', 'Gamla Stan, Sodermalm, Ostermalm'], ['Gothenburg', 'gothenburg', 'Linnestaden, Haga, Majorna'],
    ['Malmo', 'malmo', 'Gamla Staden, Mollevangen, Vagghallarna'], ['Uppsala', 'uppsala', 'City Centre, Langbro, Eriksberg'],
    ['Linkoping', 'linkoping', 'City Centre, Ryd, Lambohov'] ] },
  { lang: 'en', slug: 'norway', hreflang: 'en-NO', cluster: 'norway', name: 'Norway', cities: [
    ['Oslo', 'oslo', 'Sentrum, Grunerlokka, Frogner'], ['Bergen', 'bergen', 'Sentrum, Bryggen, Nordnes'],
    ['Trondheim', 'trondheim', 'Midtbyen, Byasen, Heimdal'], ['Stavanger', 'stavanger', 'Sentrum, Bjergsted, Hillevag'],
    ['Tromso', 'tromso', 'Sentrum, Kroken, Stakkevollan'] ] },
  { lang: 'en', slug: 'denmark', hreflang: 'en-DK', cluster: 'denmark', name: 'Denmark', cities: [
    ['Copenhagen', 'copenhagen', 'Indre By, Norrebro, Vesterbro'], ['Aarhus', 'aarhus', 'Midtbyen, Frederiksbjerg, Trøjborg'],
    ['Odense', 'odense', 'City Centre, Hjallese, Bolbro'], ['Aalborg', 'aalborg', 'Centrum, Hasseris, Norresundby'],
    ['Esbjerg', 'esbjerg', 'City Centre, Vesterby, Hjerting'] ] },
  { lang: 'en', slug: 'finland', hreflang: 'en-FI', cluster: 'finland', name: 'Finland', cities: [
    ['Helsinki', 'helsinki', 'Kamppi, Kallio, Punavuori'], ['Espoo', 'espoo', 'Tapiola, Leppavaara, Matinkyla'],
    ['Tampere', 'tampere', 'Keskusta, Hervanta, Tammela'], ['Turku', 'turku', 'Keskusta, Port Arthur, Nummi'],
    ['Oulu', 'oulu', 'Keskusta, Tuira, Kaijonharju'] ] },
  // ------------------------------------------------------------------ Spanish
  { lang: 'es', slug: 'paraguay', hreflang: 'es-PY', cluster: 'paraguay', name: 'Paraguay', cities: [
    ['Asunción', 'asuncion', 'Villa Morra, Carmelitas, Centro'], ['Ciudad del Este', 'ciudad-del-este', 'Área 1, Km 7, San Rafael'],
    ['Encarnación', 'encarnacion', 'Centro, Costanera, Itapúa'], ['San Lorenzo', 'san-lorenzo', 'Centro, Reducto, Jara'],
    ['Luque', 'luque', 'Centro, Ycua Karanday, Aeropuerto'] ] },
  { lang: 'es', slug: 'puerto-rico', hreflang: 'es-PR', cluster: 'puerto-rico', name: 'Puerto Rico', cities: [
    ['San Juan', 'san-juan', 'Condado, Old San Juan, Santurce'], ['Ponce', 'ponce', 'Centro, Playa, Clausells'],
    ['Bayamón', 'bayamon', 'Centro, Santa Juanita, Lomas Verdes'], ['Caguas', 'caguas', 'Centro, Delgado, Bairoa'],
    ['Mayagüez', 'mayaguez', 'Centro, Palacio, Malezas'] ] },
  // ------------------------------------------------------------------- Arabic
  { lang: 'ar', slug: 'sudan', hreflang: 'ar-SD', cluster: 'sudan', name: 'السودان', cities: [
    ['الخرطوم', 'khartoum', 'الخرطوم بحري، أم درمان، الرياض'], ['أم درمان', 'omdurman', 'السوق الكبير، بيت المال، المشرف'],
    ['خرطوم بحري', 'khartoum-north', 'الدامر، شمبات، كافوري'], ['بورتسودان', 'port-sudan', 'وسط المدينة، الديم، الغربية'],
    ['كسلا', 'kassala', 'وسط المدينة، خشم القربة، توتيل'] ] },
  { lang: 'ar', slug: 'yemen', hreflang: 'ar-YE', cluster: 'yemen', name: 'اليمن', cities: [
    ['صنعاء', 'sanaa', 'حدة، شملان، الصافية'], ['عدن', 'aden', 'كريتر، المنصورة، خورمكسر'],
    ['تعز', 'taiz', 'وسط المدينة، الحوبان، وادي القاضي'], ['الحديدة', 'hodeidah', 'وسط المدينة، الحوك، الميناء'],
    ['المكلا', 'mukalla', 'وسط المدينة، فوه، الديس'] ] },
  { lang: 'ar', slug: 'somalia', hreflang: 'ar-SO', cluster: 'somalia', name: 'الصومال', cities: [
    ['مقديشو', 'mogadishu', 'حمر وين، شيبيس، هودان'], ['هرجيسا', 'hargeisa', 'وسط المدينة، أحمد دغاش، إيغال'],
    ['بوصاصو', 'bosaso', 'وسط المدينة، الميناء، بياد'], ['كيسمايو', 'kismayo', 'وسط المدينة، كالاباي، فارح'],
    ['غاروي', 'garowe', 'وسط المدينة، واداجير، هودو'] ] },
  // ------------------------------------------------------------------- French
  { lang: 'fr', slug: 'madagascar', hreflang: 'fr-MG', cluster: 'madagascar', name: 'Madagascar', cities: [
    ['Antananarivo', 'antananarivo', 'Analakely, Ivandry, Ankorondrano'], ['Toamasina', 'toamasina', 'Centre-ville, Tanambao, Mangarano'],
    ['Antsirabe', 'antsirabe', 'Centre-ville, Mahazoarivo, Ambohibary'], ['Fianarantsoa', 'fianarantsoa', 'Haute-Ville, Tanambao, Ampasambazaha'],
    ['Mahajanga', 'mahajanga', 'Centre-ville, Majunga Be, Amborovy'] ] },
  { lang: 'fr', slug: 'mali', hreflang: 'fr-ML', cluster: 'mali', name: 'Mali', cities: [
    ['Bamako', 'bamako', 'Hamdallaye, Badalabougou, Lafiabougou'], ['Sikasso', 'sikasso', 'Centre-ville, Wayerma, Koulikoro'],
    ['Ségou', 'segou', 'Quartier Administratif, Somono, Pelengana'], ['Mopti', 'mopti', 'Centre-ville, Komoguel, Sevaré'],
    ['Kayes', 'kayes', 'Centre-ville, Diamou, Khouloum'] ] },
  // ---------------------------------------------------------------- Portuguese
  { lang: 'pt', slug: 'cabo-verde', hreflang: 'pt-CV', cluster: 'cabo-verde', name: 'Cabo Verde', cities: [
    ['Praia', 'praia', 'Plateau, Palmarejo, Tira Chapéu'], ['Mindelo', 'mindelo', 'Centro, Alto Mira, Ribeira Bote'],
    ['Santa Maria', 'santa-maria', 'Centro, Salinas, Ponta Preta'], ['Espargos', 'espargos', 'Centro, Hortelã, Preguiça'],
    ['Assomada', 'assomada', 'Centro, Boa Entrada, Chão de Tanque'] ] },
  { lang: 'pt', slug: 'guine-bissau', hreflang: 'pt-GW', cluster: 'guine-bissau', name: 'Guiné-Bissau', cities: [
    ['Bissau', 'bissau', 'Pluba, Bandim, Bairro Militar'], ['Bafatá', 'bafata', 'Centro, Contuboel, Bambadinca'],
    ['Gabú', 'gabu', 'Centro, Pitche, Sonaco'], ['Canchungo', 'canchungo', 'Centro, Caió, Pelundo'],
    ['Bolama', 'bolama', 'Centro, Bolama Velho, Santa Catarina'] ] },
  // ------------------------------------------------------------------- German
  { lang: 'de', slug: 'luxemburg', hreflang: 'de-LU', cluster: 'luxemburg', name: 'Luxemburg', cities: [
    ['Luxemburg', 'luxemburg-stadt', 'Gare, Grund, Clausen'], ['Esch-sur-Alzette', 'esch-sur-alzette', 'Zentrum, Belval, Brill'],
    ['Differdingen', 'differdingen', 'Zentrum, Oberkorn, Niederkorn'], ['Düdelingen', 'duedelingen', 'Zentrum, Budersberg, Burange'],
    ['Ettelbrück', 'ettelbrueck', 'Zentrum, Warken, Erpeldingen'] ] },
  // ------------------------------------------------------------------ Russian
  { lang: 'ru', slug: 'moldova', hreflang: 'ru-MD', cluster: 'moldova', name: 'Молдова', cities: [
    ['Кишинёв', 'chisinau', 'Центр, Ботаника, Буюканы'], ['Бельцы', 'balti', 'Центр, Слободзея, Дачия'],
    ['Тирасполь', 'tiraspol', 'Центр, Октябрьский, Бородино'], ['Бендеры', 'bender', 'Центр, Липканы, Протягайловка'],
    ['Кагул', 'cahul', 'Центр, Шугута, Слободзия'] ] },
  { lang: 'ru', slug: 'turkmenistan', hreflang: 'ru-TM', cluster: 'turkmenistan', name: 'Туркменистан', cities: [
    ['Ашхабад', 'ashgabat', 'Копетдаг, Берзенги, Арчабиль'], ['Туркменабад', 'turkmenabat', 'Центр, Захмет, Фарап'],
    ['Дашогуз', 'dashoguz', 'Центр, Губадаг, Рухабат'], ['Мары', 'mary', 'Центр, Байрамали, Сакарчага'],
    ['Балканабад', 'balkanabat', 'Центр, Гумдаг, Хазар'] ] },
  // --------------------------------------------------------------------- Hindi
  { lang: 'hi', slug: 'nepal', hreflang: 'hi-NP', cluster: 'nepal', name: 'नेपाल', cities: [
    ['काठमांडौ', 'kathmandu', 'ठमेल, लाजिम्पाट, पाटन'], ['पोखरा', 'pokhara', 'लेकसाइड, बागबजार, लामाचौर'],
    ['ललितपुर', 'lalitpur', 'पाटन, जावलाखेल, सानेपा'], ['बिराटनगर', 'biratnagar', 'मुख्य बाजार, रातुवा, बिराटनगर'], 
    ['भरतपुर', 'bharatpur', 'नारायणी, भरतपुर बाजार, गैंडाकोट'] ] },
  // -------------------------------------------- Cross-market expansion 2026-12
  // ---------------------------------------------------------------- Turkish
  { lang: 'tr', slug: 'almanya', hreflang: 'tr-DE', cluster: 'deutschland', name: 'Almanya', cities: [
    ['Berlin', 'berlin', 'Mitte, Kreuzberg, Charlottenburg'], ['Hamburg', 'hamburg', 'Altona, Eimsbüttel, HafenCity'],
    ['Münih', 'muenchen', 'Altstadt, Schwabing, Sendling'], ['Köln', 'koeln', 'Innenstadt, Ehrenfeld, Lindenthal'],
    ['Frankfurt', 'frankfurt', 'Sachsenhausen, Bornheim, Westend'] ] },
  // ----------------------------------------------------------------- Russian
  { lang: 'ru', slug: 'germaniya', hreflang: 'ru-DE', cluster: 'deutschland', name: 'Германия', cities: [
    ['Берлин', 'berlin', 'Митте, Кройцберг, Шарлоттенбург'], ['Гамбург', 'hamburg', 'Альтона, Аймсбюттель, Хафен-Сити'],
    ['Мюнхен', 'muenchen', 'Старый город, Швабинг, Зендлинг'], ['Кёльн', 'koeln', 'Центр, Эренфельд, Линденталь'],
    ['Франкфурт', 'frankfurt', 'Заксенхаузен, Борнхайм, Вестенд'] ] },
  // --------------------------------------------------------------- Filipino
  { lang: 'fil', slug: 'saudi-arabia', hreflang: 'fil-SA', cluster: 'saudi-arabia', name: 'Saudi Arabia', cities: [
    ['Riyadh', 'riyadh', 'Al Olaya, Al Malaz, Al Murabba'], ['Jeddah', 'jeddah', 'Al Balad, Corniche, Al Hamra'],
    ['Dammam', 'dammam', 'Al Faisaliyah, Al Mazruiyah, Al Shatea'], ['Mecca', 'makkah', 'Al Haram, Al Aziziyah, Al Awali'],
    ['Medina', 'madinah', 'Al Haram, Quba, Al Salam'] ] },
  { lang: 'fil', slug: 'uae', hreflang: 'fil-AE', cluster: 'uae', name: 'UAE', cities: [
    ['Dubai', 'dubai', 'Downtown, Deira, Marina'], ['Abu Dhabi', 'abu-dhabi', 'Corniche, Al Wahda, Khalifa City'],
    ['Sharjah', 'sharjah', 'Al Majaz, Al Nahda, Al Qasimia'], ['Ajman', 'ajman', 'Al Nuaimiya, Al Rashidiya, Al Jurf'],
    ['Al Ain', 'al-ain', 'Al Jimi, Al Mutaredh, Al Khabisi'] ] },
  // --------------------------------------------------------------- Indonesian
  { lang: 'id', slug: 'malaysia', hreflang: 'id-MY', cluster: 'malaysia', name: 'Malaysia', cities: [
    ['Kuala Lumpur', 'kuala-lumpur', 'Bukit Bintang, KLCC, Bangsar'], ['Penang', 'penang', 'Georgetown, Gurney, Bayan Lepas'],
    ['Johor Bahru', 'johor-baharu', 'JB Sentral, Taman Molek, Danga Bay'], ['Kota Kinabalu', 'kota-kinabalu', 'Pusat Bandar, Tanjung Aru, Likas'],
    ['Kuching', 'kuching', 'Waterfront, Padungan, Batu Lintang'] ] },
  { lang: 'id', slug: 'arab-saudi', hreflang: 'id-SA', cluster: 'saudi-arabia', name: 'Arab Saudi', cities: [
    ['Riyadh', 'riyadh', 'Al Olaya, Al Malaz, Al Murabba'], ['Jeddah', 'jeddah', 'Al Balad, Corniche, Al Hamra'],
    ['Dammam', 'dammam', 'Al Faisaliyah, Al Mazruiyah, Al Shatea'], ['Mekah', 'makkah', 'Masjidil Haram, Al Aziziyah, Al Awali'],
    ['Madinah', 'madinah', 'Masjid Nabawi, Quba, Al Salam'] ] },
  // ------------------------------------------------------------------- Malay
  { lang: 'ms', slug: 'singapura', hreflang: 'ms-SG', cluster: 'singapore', name: 'Singapura', cities: [
    ['Pusat Bandar', 'singapore', 'Orchard, Marina Bay, Tiong Bahru'], ['Jurong East', 'jurong-east', 'Jurong Gateway, Lakeside, Teban'],
    ['Tampines', 'tampines', 'Tampines Central, Pasir Ris, Simei'], ['Woodlands', 'woodlands', 'Woodlands Centre, Admiralty, Marsiling'],
    ['Bedok', 'bedok', 'Bedok Central, East Coast, Kembangan'] ] },
  // ------------------------------------------------------------------- French
  { lang: 'fr', slug: 'etats-unis', hreflang: 'fr-US', cluster: 'united-states', name: 'États-Unis', cities: [
    ['New York', 'new-york', 'Manhattan, Brooklyn, Queens'], ['Los Angeles', 'los-angeles', 'Downtown, Hollywood, Santa Monica'],
    ['Chicago', 'chicago', 'Loop, Lincoln Park, Wicker Park'], ['Houston', 'houston', 'Downtown, Montrose, The Heights'],
    ['Miami', 'miami', 'Brickell, South Beach, Wynwood'] ] },
  // ------------------------------------------------------------------- German
  { lang: 'de', slug: 'usa', hreflang: 'de-US', cluster: 'united-states', name: 'USA', cities: [
    ['New York', 'new-york', 'Manhattan, Brooklyn, Queens'], ['Los Angeles', 'los-angeles', 'Downtown, Hollywood, Santa Monica'],
    ['Chicago', 'chicago', 'Loop, Lincoln Park, Wicker Park'], ['Houston', 'houston', 'Downtown, Montrose, The Heights'],
    ['Miami', 'miami', 'Brickell, South Beach, Wynwood'] ] },
  // ------------------------------------------------------------------- Thai
  { lang: 'th', slug: 'yipun', hreflang: 'th-JP', cluster: 'japan', name: 'ญี่ปุ่น', cities: [
    ['โตเกียว', 'tokyo', 'ชินจูกุ, ชิบูย่า, อิ케บุคุโระ'], ['โอซาก้า', 'osaka', 'นัมบะ, อุเมดะ, ชินไซบาชิ'],
    ['นาโกย่า', 'nagoya', 'ซากาเอะ, นาคามุระ, ซากุระโดริ'], ['ฟุกุโอกะ', 'fukuoka', 'ฮาคาตะ, เทนจิน, นาคาสุ'],
    ['ซัปโปโร', 'sapporo', 'ชูโอ, โอดори, ซูซูกิโนะ'] ] },
  // ---------------------------------------------------------------- Japanese
  { lang: 'ja', slug: 'amerika', hreflang: 'ja-US', cluster: 'united-states', name: 'アメリカ', cities: [
    ['ニューヨーク', 'new-york', 'マンハッタン、ブルックリン、クイーンズ'], ['ロサンゼルス', 'los-angeles', 'ダウンタウン、ハリウッド、サンタモニカ'],
    ['シカゴ', 'chicago', 'ループ、リンカーンパーク、ウィッカーパーク'], ['ヒューストン', 'houston', 'ダウンタウン、モントローズ、ザハイツ'],
    ['マイアミ', 'miami', 'ブリッケル、サウスビーチ、ウィンウッド'] ] },
  // ------------------------------------------------------------------ Korean
  { lang: 'ko', slug: 'miguk', hreflang: 'ko-US', cluster: 'united-states', name: '미국', cities: [
    ['뉴욕', 'new-york', '맨해튼, 브루클린, 퀸스'], ['로스앤젤레스', 'los-angeles', '다운타운, 할리우드, 산타모니카'],
    ['시카고', 'chicago', '루프, 링컨 파크, 위커 파크'], ['휴스턴', 'houston', '다운타운, 몬트로즈, 더 하이츠'],
    ['마이애미', 'miami', '브리켈, 사우스 비치, 윈우드'] ] },
  // ----------------------------------------------------------------- Chinese
  { lang: 'zh', slug: 'meiguo', hreflang: 'zh-US', cluster: 'united-states', name: '美国', cities: [
    ['纽约', 'new-york', '曼哈顿、布鲁克林、皇后区'], ['洛杉矶', 'los-angeles', '市中心、好莱坞、圣莫尼卡'],
    ['芝加哥', 'chicago', '卢普区、林肯公园、威克公园'], ['休斯顿', 'houston', '市中心、蒙特罗斯、海茨区'],
    ['迈阿密', 'miami', '布里克尔、南海滩、温伍德'] ] },
  // ----------------------------------------------------------------- Persian
  { lang: 'fa', slug: 'emarat', hreflang: 'fa-AE', cluster: 'uae', name: 'امارات متحده عربی', cities: [
    ['دبی', 'dubai', 'مرکز شهر، دیره، مارینا'], ['ابوظبی', 'abu-dhabi', 'کورنیش، الوحده، شهر خلیفه'],
    ['شارجه', 'sharjah', 'المجاز، النهده، القاسمیه'], ['عجمان', 'ajman', 'النعیمیه، الراشدیه، الجرف'],
    ['العین', 'al-ain', 'الجیمی، المتارده، الخبیسی'] ] },
];

const LIST = (cities) => cities.join(', ');

const COUNTRY_TEMPLATES = {
  en: ({ name, cityList }) => ({
    title: `Sigo ${name} — private chat with adults nearby`,
    description: `Sigo in ${name}: browse adult profiles nearby, send private messages, translate chats and start video calls only with consent. Free download, 18+.`,
    h1: `Meet adults nearby in ${name}.`,
    intro: `Across ${name} — including ${cityList} — Sigo offers a calm way to meet adults in your area. No follower race: just profiles, private messages and boundaries you set yourself.`,
    sections: [
      { h: `Nearby discovery in ${name} without your address`, p: `The Discover tab shows an approximate distance, so you can browse people in ${name} while your exact location stays private. You never have to share your street or address, and you can change location permissions in your phone and app settings at any time.` },
      { h: 'Private messages in your own language', p: `Start with a simple hello, and keep photos, videos and voice notes inside the chat. Messages can be translated in the conversation, and you can block or report an account in a few taps.` },
      { h: 'Video calls only when both people agree', p: 'Calls start from inside a chat, never from a public profile. If you are not ready, decline the call and keep writing; the camera is always optional.' },
    ],
    faqs: [
      { q: `Is Sigo available in ${name}?`, a: `Sigo is built for iOS and Android and downloads from the App Store and Google Play. Store availability can vary by country and store; use the download buttons on this page to open your store listing.` },
      { q: `Does the app work in my language?`, a: 'The Sigo interface supports several languages and chat messages can be translated inside the conversation.' },
      { q: `Is my exact location shown in ${name}?`, a: 'No. Discover uses only an approximate distance; your address and exact location are never displayed to other users.' },
    ],
  }),
  tr: ({ name, cityList }) => ({
    title: `Sigo ${name} — yakınındaki yetişkinlerle özel sohbet`,
    description: `Sigo ${name}: yakınındaki 18+ profilleri keşfet, özel mesaj gönder, mesajları çevir ve görüntülü aramayı yalnızca karşılıklı rızayla başlat. Ücretsiz, 18+.`,
    h1: `${name} içinde yakınındaki yetişkinlerle tanış.`,
    intro: `${name} genelinde — ${cityList} dahil — Sigo, bölgendeki yetişkinlerle tanışmanın sakin bir yolunu sunar. Paylaşım isteğe bağlı, takipçi yarışı yok: sadece profiller, özel mesajlar ve kendi koyduğun sınırlar.`,
    sections: [
      { h: `${name} içinde yakınlık, adresin gizli`, p: `Keşfet ekranı yaklaşık mesafe gösterir; ${name} içindeki insanları bulurken tam konumun gizli kalır. Sokak veya ev adresini paylaşmak zorunda değilsin; konum iznini telefonundan ve uygulama ayarlarından dilediğin zaman değiştirebilirsin.` },
      { h: 'Kendi dilinde özel mesajlar', p: 'Basit bir merhabayla başla; fotoğraf, video ve sesli notlar özel sohbet içinde kalsın. Mesajlar içeride çevrilebilir, rahatsız edici bir hesabı birkaç dokunuşla engelleyebilir veya bildirebilirsin.' },
      { h: 'Arama yalnızca iki taraf da isterse', p: 'Aramalar herkese açık bir profilden değil, sohbetin içinden başlar. Hazır değilsen aramayı yok say ve yazışmaya devam et; kamera her zaman isteğe bağlıdır.' },
    ],
    faqs: [
      { q: `Sigo ${name} içinde kullanılabilir mi?`, a: 'Sigo iOS ve Android için geliştirildi ve App Store ile Google Play üzerinden indirilebilir. Mağaza kullanılabilirliği ülkeye ve mağazaya göre değişebilir; bu sayfadaki indirme düğmeleriyle mağaza sayfanı açabilirsin.' },
      { q: 'Uygulama kendi dilimde çalışıyor mu?', a: 'Sigo arayüzü birkaç dili destekler ve sohbet mesajları konuşma içinde çevrilebilir.' },
      { q: `${name} içinde tam konumum görünür mü?`, a: 'Hayır. Keşfet yalnızca yaklaşık mesafe gösterir; adresin ve kesin konumun diğer kullanıcılara asla gösterilmez.' },
    ],
  }),
  es: ({ name, cityList }) => ({
    title: `Sigo ${name} — conoce adultos cerca de ti`,
    description: `Sigo en ${name}: descubre perfiles de adultos 18+ cerca de ti, envía mensajes privados, traduce chats y haz videollamadas solo con consentimiento. Gratis.`,
    h1: `Conoce adultos cerca de ti en ${name}.`,
    intro: `En todo ${name} —incluidas ${cityList}— Sigo ofrece una forma tranquila de conocer adultos de tu zona. El feed es opcional y sin carrera de seguidores: solo perfiles, mensajes privados y límites que decides tú.`,
    sections: [
      { h: `Cercanía en ${name} sin mostrar tu dirección`, p: `La pestaña Descubrir muestra una distancia aproximada, así puedes ver personas en ${name} mientras tu ubicación exacta sigue siendo privada. No tienes que compartir tu calle ni tu dirección, y puedes cambiar el permiso de ubicación en los ajustes del teléfono y de la app.` },
      { h: 'Mensajes privados en tu idioma', p: 'Empieza con un saludo sencillo y mantén fotos, vídeos y notas de voz dentro del chat. Los mensajes se pueden traducir en la conversación y puedes bloquear o denunciar una cuenta en unos toques.' },
      { h: 'Videollamadas solo si ambos quieren', p: 'Las llamadas empiezan desde el chat, nunca desde un perfil público. Si no estás listo, rechaza la llamada y sigue escribiendo; la cámara siempre es opcional.' },
    ],
    faqs: [
      { q: `¿Sigo está disponible en ${name}?`, a: 'Sigo está desarrollado para iOS y Android y se descarga desde App Store y Google Play. La disponibilidad en las tiendas puede variar según el país; usa los botones de descarga de esta página para abrir tu tienda.' },
      { q: '¿La app funciona en mi idioma?', a: 'La interfaz de Sigo admite varios idiomas y los mensajes del chat se pueden traducir dentro de la conversación.' },
      { q: `¿Se ve mi ubicación exacta en ${name}?`, a: 'No. Descubrir solo usa una distancia aproximada; tu dirección y ubicación exacta nunca se muestran a otros usuarios.' },
    ],
  }),
  ar: ({ name, cityList }) => ({
    title: `Sigo ${name} — تعرّف على البالغين القريبين منك`,
    description: `Sigo في ${name}: اكتشف ملفات البالغين 18+ القريبين منك، أرسل رسائل خاصة، ترجم المحادثات وابدأ مكالمة فيديو فقط بموافقة الطرفين. مجاني.`,
    h1: `تعرّف على البالغين القريبين منك في ${name}.`,
    intro: `في جميع أنحاء ${name} — بما في ذلك ${cityList} — يقدّم Sigo طريقة هادئة للتعرّف على البالغين في منطقتك. الخلاصة اختيارية ولا سباق متابعين: فقط ملفات شخصية ورسائل خاصة وحدود تضعها بنفسك.`,
    sections: [
      { h: `اكتشاف قريب في ${name} دون كشف عنوانك`, p: `يعرض قسم الاستكشاف مسافة تقريبية، لتتصفح الأشخاص في ${name} بينما يبقى موقعك الدقيق خاصًا. لست مضطرًا لمشاركة شارعك أو عنوانك، ويمكنك تغيير إذن الموقع من إعدادات الهاتف والتطبيق في أي وقت.` },
      { h: 'رسائل خاصة بلغتك', p: 'ابدأ بتحية بسيطة، وأبقِ الصور والفيديوهات والرسائل الصوتية داخل المحادثة. يمكن ترجمة الرسائل داخل المحادثة، ويمكنك حظر أي حساب أو الإبلاغ عنه بلمسات قليلة.' },
      { h: 'مكالمات الفيديو فقط بموافقة الطرفين', p: 'تبدأ المكالمات من داخل المحادثة، وليس من ملف عام. إذا لم تكن مستعدًا، تجاهل المكالمة وتابع الكتابة؛ الكاميرا اختيارية دائمًا.' },
    ],
    faqs: [
      { q: `هل Sigo متاح في ${name}؟`, a: 'تم تطوير Sigo لنظامي iOS وAndroid ويمكن تنزيله من App Store وGoogle Play. قد يختلف التوفر في المتاجر حسب البلد والمتجر؛ استخدم أزرار التنزيل في هذه الصفحة لفتح صفحة متجرك.' },
      { q: 'هل يعمل التطبيق بلغتي؟', a: 'تدعم واجهة Sigo عدة لغات، ويمكن ترجمة رسائل المحادثة داخل الحوار.' },
      { q: `هل يظهر موقعي الدقيق في ${name}؟`, a: 'لا. يستخدم الاستكشاف مسافة تقريبية فقط؛ عنوانك وموقعك الدقيق لا يُعرضان أبدًا للمستخدمين الآخرين.' },
    ],
  }),
  fil: ({ name, cityList }) => ({
    title: `Sigo ${name} — pribadong chat sa mga adult na malapit`,
    description: `Sigo sa ${name}: tingnan ang mga adult na 18+ na malapit sa iyo, magpadala ng pribadong mensahe, magtranslate at tumawag ng video kung may pagsang-ayon. Libre.`,
    h1: `Makilala ang mga adult na malapit sa iyo sa ${name}.`,
    intro: `Sa buong ${name} — kabilang ang ${cityList} — nag-aalok ang Sigo ng kalmadong paraan para makilala ang mga adult sa iyong lugar. Walang pampublikong feed, walang karera sa follower: mga profile, pribadong mensahe at hangganang ikaw ang nagtatakda.`,
    sections: [
      { h: `Malapit sa ${name} nang hindi ibinubunyag ang address`, p: `Nagpapakita ang Discover ng tinatayang distansya, kaya makikita mo ang mga tao sa ${name} habang pribado ang eksaktong lokasyon mo. Hindi mo kailangang ibahagi ang kalye o address, at mababago ang pahintulot sa lokasyon sa settings ng telepono at app.` },
      { h: 'Pribadong mensahe sa sarili mong wika', p: 'Magsimula sa simpleng kumusta, at panatilihing nasa loob ng chat ang mga larawan, video at voice note. Maaaring isalin ang mga mensahe sa usapan, at maboblock o mareport ang account sa ilang tap lang.' },
      { h: 'Video call lang kapag pareho kayong pumayag', p: 'Nagsisimula ang tawag sa loob ng chat, hindi sa pampublikong profile. Kung hindi pa handa, tanggihan ang tawag at magpatuloy sa pag-type; opsyonal lang ang camera.' },
    ],
    faqs: [
      { q: `Available ba ang Sigo sa ${name}?`, a: 'Ginawa ang Sigo para sa iOS at Android at nadodownload sa App Store at Google Play. Maaaring magkaiba ang availability sa store ayon sa bansa; gamitin ang download buttons sa page na ito para buksan ang iyong store.' },
      { q: 'Gumagana ba ang app sa aking wika?', a: 'Sinusuportahan ng interface ng Sigo ang ilang wika at maaaring isalin ang mga chat message sa loob ng usapan.' },
      { q: `Nakikita ba ang eksaktong lokasyon ko sa ${name}?`, a: 'Hindi. Tinatayang distansya lang ang ginagamit ng Discover; ang address at eksaktong lokasyon ay hindi ipinapakita sa ibang user.' },
    ],
  }),
  pt: ({ name, cityList }) => ({
    title: `Sigo ${name} — conheça adultos perto de você`,
    description: `Sigo em ${name}: veja perfis de adultos 18+ perto de você, envie mensagens privadas, traduza conversas e faça chamadas de vídeo só com acordo. Grátis.`,
    h1: `Conheça adultos perto de você em ${name}.`,
    intro: `Em todo o ${name} — incluindo ${cityList} — o Sigo oferece uma forma tranquila de conhecer adultos da sua região. Feed opcional e sem disputa por seguidores: só perfis, mensagens privadas e limites que você mesmo define.`,
    sections: [
      { h: `Proximidade em ${name} sem mostrar seu endereço`, p: `A aba Descobrir mostra uma distância aproximada, para você ver pessoas em ${name} enquanto sua localização exata fica privada. Você não precisa compartilhar sua rua ou endereço, e pode mudar a permissão de localização nas configurações do celular e do app.` },
      { h: 'Mensagens privadas no seu idioma', p: 'Comece com um oi simples e mantenha fotos, vídeos e áudios dentro da conversa. As mensagens podem ser traduzidas no chat, e você pode bloquear ou denunciar uma conta em poucos toques.' },
      { h: 'Chamada de vídeo só quando os dois concordam', p: 'As chamadas começam de dentro do chat, nunca de um perfil público. Se não estiver pronto, recuse a chamada e continue escrevendo; a câmera é sempre opcional.' },
    ],
    faqs: [
      { q: `O Sigo está disponível em ${name}?`, a: 'O Sigo foi desenvolvido para iOS e Android e é baixado pela App Store e Google Play. A disponibilidade nas lojas pode variar por país; use os botões de download desta página para abrir sua loja.' },
      { q: 'O aplicativo funciona no meu idioma?', a: 'A interface do Sigo suporta vários idiomas e as mensagens do chat podem ser traduzidas dentro da conversa.' },
      { q: `Minha localização exata aparece em ${name}?`, a: 'Não. O Descobrir usa apenas uma distância aproximada; seu endereço e localização exata nunca são exibidos para outros usuários.' },
    ],
  }),
  fr: ({ name, cityList }) => ({
    title: `Sigo ${name} — rencontrez des adultes près de vous`,
    description: `Sigo en ${name} : adultes 18+ à proximité, chat privé, traduction et appels vidéo seulement avec accord. Téléchargement gratuit, sans feed public.`,
    h1: `Rencontrez des adultes près de vous en ${name}.`,
    intro: `Partout en ${name} — dont ${cityList} — Sigo propose une façon sereine de rencontrer des adultes de votre région. Pas de feed public ni de course aux abonnés : des profils, des messages privés et des limites que vous fixez vous-même.`,
    sections: [
      { h: `La proximité en ${name} sans montrer votre adresse`, p: `L’onglet Découvrir affiche une distance approximative : vous voyez des personnes en ${name} sans exposer votre position exacte. Inutile de partager votre rue ou votre adresse, et vous pouvez modifier l’autorisation de localisation dans les réglages du téléphone et de l’application.` },
      { h: 'Des messages privés dans votre langue', p: 'Commencez par un simple bonjour et gardez photos, vidéos et notes vocales dans le chat. Les messages peuvent être traduits dans la conversation et vous pouvez bloquer ou signaler un compte en quelques touches.' },
      { h: 'Visio uniquement quand les deux sont d’accord', p: 'Les appels démarrent depuis le chat, jamais depuis un profil public. Si vous n’êtes pas prêt, refusez l’appel et continuez à écrire ; la caméra reste toujours optionnelle.' },
    ],
    faqs: [
      { q: `Sigo est-il disponible en ${name} ?`, a: 'Sigo est développé pour iOS et Android et se télécharge sur l’App Store et Google Play. La disponibilité en boutique peut varier selon le pays et la boutique ; utilisez les boutons de téléchargement de cette page pour ouvrir votre boutique.' },
      { q: 'L’application fonctionne-t-elle dans ma langue ?', a: 'L’interface Sigo prend en charge plusieurs langues et les messages du chat peuvent être traduits dans la conversation.' },
      { q: `Mon adresse exacte est-elle visible en ${name} ?`, a: 'Non. Découvrir n’utilise qu’une distance approximative ; votre adresse et votre position exacte ne sont jamais montrées aux autres utilisateurs.' },
    ],
  }),
  de: ({ name, cityList }) => ({
    title: `Sigo ${name} — Erwachsene in der Nähe kennenlernen`,
    description: `Sigo in ${name}: Profile von Erwachsenen ab 18 in der Nähe, private Nachrichten, Übersetzung und Videoanrufe nur mit Zustimmung. Kostenlos, mit optionalem Feed.`,
    h1: `Lerne Erwachsene in der Nähe in ${name} kennen.`,
    intro: `In ganz ${name} — darunter ${cityList} — bietet Sigo einen ruhigen Weg, Erwachsene aus deiner Region kennenzulernen. Feed ist optional, kein Follower-Wettbewerb: nur Profile, private Nachrichten und Grenzen, die du selbst setzt.`,
    sections: [
      { h: `Nähe in ${name}, ohne deine Adresse zu zeigen`, p: `Der Entdecken-Tab zeigt nur eine ungefähre Entfernung, sodass du Menschen in ${name} siehst und dein genauer Standort privat bleibt. Du musst weder Straße noch Adresse teilen und kannst die Standortfreigabe jederzeit in den Telefon- und App-Einstellungen ändern.` },
      { h: 'Private Nachrichten in deiner Sprache', p: 'Starte mit einem einfachen Hallo und lass Fotos, Videos und Sprachnachrichten im Chat. Nachrichten lassen sich im Gespräch übersetzen, und du kannst ein Konto mit wenigen Tipps blockieren oder melden.' },
      { h: 'Videoanruf nur, wenn beide zustimmen', p: 'Anrufe starten aus dem Chat, nie aus einem öffentlichen Profil. Wenn du nicht bereit bist, lehne den Anruf ab und schreibe weiter; die Kamera ist immer optional.' },
    ],
    faqs: [
      { q: `Ist Sigo in ${name} verfügbar?`, a: 'Sigo wurde für iOS und Android entwickelt und wird über App Store und Google Play geladen. Die Verfügbarkeit im Store kann je nach Land und Store variieren; nutze die Download-Buttons auf dieser Seite, um deinen Store zu öffnen.' },
      { q: 'Funktioniert die App in meiner Sprache?', a: 'Die Oberfläche von Sigo unterstützt mehrere Sprachen und Chatnachrichten lassen sich im Gespräch übersetzen.' },
      { q: `Wird mein genauer Standort in ${name} angezeigt?`, a: 'Nein. Entdecken nutzt nur eine ungefähre Entfernung; Adresse und genauer Standort werden anderen nie angezeigt.' },
    ],
  }),
  ru: ({ name, cityList }) => ({
    title: `Sigo ${name} — знакомства со взрослыми рядом`,
    description: `Sigo — ${name}: взрослые 18+ рядом, личные сообщения, перевод и видеозвонки только с согласия. Бесплатно, публичная лента — по желанию.`,
    h1: `${name}: знакомства со взрослыми рядом.`,
    intro: `${name} и окрестности (${cityList} и другие города): Sigo помогает находить взрослых поблизости и начинать личную беседу. Без публичной ленты и гонки за подписчиками — только анкеты, сообщения и звонки в вашем темпе.`,
    sections: [
      { h: `${name}: близость без адреса`, p: `Раздел «Поиск» показывает примерное расстояние до людей рядом с вами, включая ${name} и окрестности. Точное местоположение остаётся скрытым, а разрешение на геолокацию можно изменить в настройках телефона и приложения.` },
      { h: 'Личные сообщения на вашем языке', p: 'Начните с простого приветствия и оставляйте фото, видео и голосовые сообщения в чате. Текст можно перевести прямо в переписке, а аккаунт — заблокировать или отправить на проверку в пару касаний.' },
      { h: 'Видеозвонок только по согласию', p: 'Звонки начинаются из чата, а не из публичной анкеты. Если вы не готовы, отклоните звонок и продолжайте писать; камера всегда по желанию.' },
    ],
    faqs: [
      { q: `Доступен ли Sigo в ${name}?`, a: 'Sigo создан для iOS и Android и скачивается из App Store и Google Play. Доступность в магазинах может зависеть от страны и магазина; используйте кнопки загрузки на этой странице, чтобы открыть свой магазин.' },
      { q: 'Работает ли приложение на моём языке?', a: 'Интерфейс Sigo поддерживает несколько языков, а сообщения в чате можно переводить прямо в диалоге.' },
      { q: 'Видно ли моё точное местоположение?', a: 'Нет. «Поиск» показывает только примерное расстояние; адрес и точное местоположение никогда не показываются другим пользователям.' },
    ],
  }),
  hi: ({ name, cityList }) => ({
    title: `Sigo ${name} — पास के वयस्कों से निजी चैट`,
    description: `Sigo ${name}: ${name} में पास के 18+ वयस्कों की प्रोफ़ाइल देखें, निजी संदेश भेजें, चैट का अनुवाद करें और दोनों की सहमति से वीडियो कॉल करें। मुफ़्त।`,
    h1: `${name} में अपने आस-पास के वयस्कों से मिलिए।`,
    intro: `${name} भर में — ${cityList} सहित — Sigo आपके क्षेत्र के वयस्कों से मिलने का शांत तरीका देता है। पब्लिक फ़ीड वैकल्पिक है, फ़ॉलोअर की रेस नहीं: सिर्फ़ प्रोफ़ाइल, निजी संदेश और आपकी तय की हुई सीमाएँ।`,
    sections: [
      { h: `${name} में पास होना, पता उजागर हुए बिना`, p: `डिस्कवर अनुमानित दूरी दिखाता है, ताकि आप ${name} में लोगों को ढूँढ सकें और आपका सटीक स्थान निजी रहे। आपको अपनी गली या पता साझा नहीं करना होता, और लोकेशन की अनुमति फ़ोन व ऐप की सेटिंग से कभी भी बदल सकते हैं।` },
      { h: 'अपनी भाषा में निजी संदेश', p: 'सीधे नमस्ते से शुरू करें और फ़ोटो, वीडियो व वॉइस नोट चैट के अंदर ही रखें। संदेशों का अनुवाद बातचीत में किया जा सकता है, और कुछ ही टैप में किसी खाते को ब्लॉक या रिपोर्ट किया जा सकता है।' },
      { h: 'वीडियो कॉल दोनों की सहमति से ही', p: 'कॉल हमेशा चैट के अंदर से शुरू होती है, किसी पब्लिक प्रोफ़ाइल से नहीं। तैयार न हों तो कॉल अनदेखा करें और लिखना जारी रखें; कैमरा हमेशा वैकल्पिक है।' },
    ],
    faqs: [
      { q: `क्या Sigo ${name} में उपलब्ध है?`, a: `Sigo iOS और Android के लिए बनाया गया है और App Store तथा Google Play से डाउनलोड होता है। स्टोर के हिसाब से उपलब्धता अलग हो सकती है; इस पेज के डाउनलोड बटन से अपना स्टोर पेज खोलें।` },
      { q: 'क्या ऐप मेरी भाषा में काम करता है?', a: 'Sigo का इंटरफ़ेस कई भाषाओं का समर्थन करता है और चैट संदेशों का अनुवाद बातचीत के अंदर किया जा सकता है।' },
      { q: `क्या ${name} में मेरा सटीक स्थान दिखता है?`, a: 'नहीं। डिस्कवर केवल अनुमानित दूरी दिखाता है; आपका पता और सटीक स्थान दूसरे उपयोगकर्ताओं को कभी नहीं दिखाया जाता।' },
    ],
  }),
  id: ({ name, cityList }) => ({
    title: `Sigo ${name} — obrolan pribadi dengan dewasa di sekitarmu`,
    description: `Sigo di ${name}: lihat profil dewasa 18+ di sekitarmu, kirim pesan pribadi, terjemahkan obrolan dan panggilan video hanya dengan persetujuan. Gratis.`,
    h1: `Kenali orang dewasa di sekitarmu di ${name}.`,
    intro: `Di seluruh ${name} — termasuk ${cityList} — Sigo menawarkan cara tenang untuk berkenalan dengan orang dewasa di daerahmu. Tanpa feed publik dan tanpa perlombaan pengikut: hanya profil, pesan pribadi dan batas yang kamu tentukan sendiri.`,
    sections: [
      { h: `Dekat di ${name} tanpa membuka alamat`, p: `Tab Jelajahi menampilkan jarak perkiraan, jadi kamu bisa melihat orang di ${name} sementara lokasi tepatmu tetap pribadi. Kamu tidak perlu membagikan jalan atau alamat, dan izin lokasi bisa diubah di pengaturan ponsel dan aplikasi.` },
      { h: 'Pesan pribadi dalam bahasamu', p: 'Mulai dengan halo sederhana dan simpan foto, video serta pesan suara di dalam obrolan. Pesan bisa diterjemahkan dalam percakapan, dan kamu bisa memblokir atau melaporkan akun dalam beberapa ketukan.' },
      { h: 'Panggilan video hanya saat keduanya setuju', p: 'Panggilan dimulai dari dalam obrolan, bukan dari profil publik. Jika belum siap, tolak panggilan dan lanjutkan menulis; kamera selalu opsional.' },
    ],
    faqs: [
      { q: `Apakah Sigo tersedia di ${name}?`, a: 'Sigo dikembangkan untuk iOS dan Android dan diunduh dari App Store dan Google Play. Ketersediaan di toko bisa berbeda menurut negara; gunakan tombol unduh di halaman ini untuk membuka toko kamu.' },
      { q: 'Apakah aplikasi berjalan dalam bahasaku?', a: 'Antarmuka Sigo mendukung beberapa bahasa dan pesan obrolan bisa diterjemahkan di dalam percakapan.' },
      { q: `Apakah lokasi tepatku terlihat di ${name}?`, a: 'Tidak. Jelajahi hanya memakai jarak perkiraan; alamat dan lokasi tepatmu tidak pernah ditampilkan ke pengguna lain.' },
    ],
  }),
  th: ({ name, cityList }) => ({
    title: `Sigo ${name} — แชตส่วนตัวกับผู้ใหญ่ใกล้คุณ`,
    description: `Sigo ใน${name}: ดูโปรไฟล์ผู้ใหญ่ 18+ ใกล้คุณ ส่งข้อความส่วนตัว แปลข้อความ และวิดีโอคอลเมื่อทั้งสองฝ่ายยินยอม ฟรี ฟีดสาธารณะเลือกได้`,
    h1: `ทำความรู้จักผู้ใหญ่ใกล้คุณใน${name}`,
    intro: `ทั่ว${name} — รวมถึง ${cityList} — Sigo ช่วยให้คุณทำความรู้จักผู้ใหญ่ในพื้นที่อย่างสงบ ฟีดสาธารณะเลือกได้และไม่มีการไล่ตามผู้ติดตาม มีเพียงโปรไฟล์ ข้อความส่วนตัว และขอบเขตที่คุณกำหนดเอง`,
    sections: [
      { h: `ใกล้คุณใน${name} โดยไม่เปิดเผยที่อยู่`, p: `แท็บสำรวจแสดงระยะทางโดยประมาณ คุณจึงดูผู้คนใน${name}ได้โดยไม่เปิดเผยตำแหน่งที่แน่นอน ไม่ต้องแชร์ถนนหรือที่อยู่ และเปลี่ยนสิทธิ์ตำแหน่งในตั้งค่าโทรศัพท์และแอปได้ทุกเมื่อ` },
      { h: 'ข้อความส่วนตัวในภาษาของคุณ', p: 'เริ่มด้วยคำทักทายง่าย ๆ และเก็บรูปภาพ วิดีโอ และข้อความเสียงไว้ในแชต ข้อความแปลได้ในบทสนทนา และบล็อกหรือรายงานบัญชีได้ในไม่กี่แตะ' },
      { h: 'วิดีโอคอลเมื่อทั้งสองฝ่ายยินยอม', p: 'การโทรเริ่มจากในแชต ไม่ใช่จากโปรไฟล์สาธารณะ หากยังไม่พร้อมก็ปฏิเสธสายและพิมพ์ต่อได้ กล้องเป็นตัวเลือกเสมอ' },
    ],
    faqs: [
      { q: `Sigo ใช้งานได้ใน${name}ไหม`, a: 'Sigo พัฒนาสำหรับ iOS และ Android และดาวน์โหลดจาก App Store และ Google Play ความพร้อมใช้งานในร้านอาจต่างกันตามประเทศ ใช้ปุ่มดาวน์โหลดในหน้านี้เพื่อเปิดร้านของคุณ' },
      { q: 'แอปใช้งานภาษาของฉันได้ไหม', a: 'อินเทอร์เฟซของ Sigo รองรับหลายภาษา และข้อความในแชตสามารถแปลได้ภายในบทสนทนา' },
      { q: `ตำแหน่งที่แน่นอนของฉันแสดงใน${name}ไหม`, a: 'ไม่ แท็บสำรวจใช้เพียงระยะทางโดยประมาณ ที่อยู่และตำแหน่งที่แน่นอนจะไม่แสดงให้ผู้ใช้อื่นเห็น' },
    ],
  }),
  ja: ({ name, cityList }) => ({
    title: `Sigo ${name} — 近くの大人と知り合う非公開チャット`,
    description: `Sigoの${name}ページ：近くにいる18歳以上の大人のプロフィールを見て、非公開メッセージや翻訳チャット、同意の上でのビデオ通話が無料で利用できます。`,
    h1: `${name}で近くの大人と知り合う。`,
    intro: `${name}各地 — ${cityList}を含む — で、Sigoは地域の大人と落ち着いて知り合う方法を提供します。公開フィードもフォロワー競争もなく、プロフィール、非公開メッセージ、そして自分で決める境界線だけがあります。`,
    sections: [
      { h: `${name}で住所を出さない近さ`, p: `「探す」タブはおおよその距離だけを表示するので、正確な位置を伏せたまま${name}の人を見つけられます。通りや住所を共有する必要はなく、位置情報の許可は端末とアプリの設定でいつでも変更できます。` },
      { h: '自分の言語で非公開メッセージ', p: '簡単な挨拶から始め、写真・動画・ボイスメッセージはチャットの中に残しましょう。メッセージは会話の中で翻訳でき、数回のタップでブロックや報告ができます。' },
      { h: 'ビデオ通話は双方の同意があるときだけ', p: '通話は公開プロフィールからではなく、必ずチャットの中から始まります。準備ができていなければ通話を断って文字で続けましょう。カメラは常に任意です。' },
    ],
    faqs: [
      { q: `${name}でSigoは利用できますか？`, a: 'SigoはiOSとAndroid向けで、App StoreとGoogle Playからダウンロードできます。提供状況は国やストアによって異なる場合があるため、このページのダウンロードボタンからストアを開いてください。' },
      { q: 'アプリは日本語など複数の言語に対応していますか？', a: 'Sigoのインターフェースは複数の言語に対応しており、チャットのメッセージは会話の中で翻訳できます。' },
      { q: `${name}で正確な位置は表示されますか？`, a: 'いいえ。「探す」はおおよその距離だけを使い、住所や正確な位置が他のユーザーに表示されることはありません。' },
    ],
  }),
  ko: ({ name, cityList }) => ({
    title: `Sigo ${name} — 주변 성인과의 비공개 채팅`,
    description: `Sigo ${name} 페이지: 주변의 18세 이상 성인 프로필을 보고 비공개 메시지, 번역 채팅, 동의 후 영상 통화를 무료로 이용할 수 있습니다.`,
    h1: `${name}에서 주변의 성인과 만나세요.`,
    intro: `${name} 전역 — ${cityList} 포함 — 에서 Sigo는 지역의 성인과 차분하게 인사할 수 있는 방법을 제공합니다. 공개 피드도 팔로워 경쟁도 없으며, 프로필과 비공개 메시지, 스스로 정하는 경계만 있습니다.`,
    sections: [
      { h: `${name}에서 주소 없이 가까워지기`, p: `둘러보기 탭은 대략적인 거리만 표시하므로 정확한 위치를 숨긴 채 ${name}의 사람들을 찾을 수 있습니다. 거리나 주소를 공유할 필요가 없고, 위치 권한은 휴대폰과 앱 설정에서 언제든 바꿀 수 있습니다.` },
      { h: '내 언어로 비공개 메시지', p: '간단한 인사로 시작하고 사진, 영상, 음성 메시지는 채팅 안에 두세요. 메시지는 대화 안에서 번역할 수 있으며 몇 번의 탭으로 계정을 차단하거나 신고할 수 있습니다.' },
      { h: '영상 통화는 모두 동의할 때만', p: '통화는 공개 프로필이 아니라 항상 채팅 안에서 시작됩니다. 준비되지 않았다면 통화를 거절하고 계속 입력하세요. 카메라는 항상 선택 사항입니다.' },
    ],
    faqs: [
      { q: `${name}에서 Sigo를 이용할 수 있나요?`, a: 'Sigo는 iOS와 Android용으로 개발되었으며 App Store와 Google Play에서 다운로드합니다. 스토어 제공 여부는 국가에 따라 다를 수 있으니 이 페이지의 다운로드 버튼으로 스토어를 여세요.' },
      { q: '앱이 여러 언어를 지원하나요?', a: 'Sigo 인터페이스는 여러 언어를 지원하며 채팅 메시지는 대화 안에서 번역할 수 있습니다.' },
      { q: `${name}에서 정확한 위치가 표시되나요?`, a: '아니요. 둘러보기는 대략적인 거리만 사용하며 주소와 정확한 위치는 다른 사용자에게 표시되지 않습니다.' },
    ],
  }),
  zh: ({ name, cityList }) => ({
    title: `Sigo ${name}——与附近成年人私密聊天`,
    description: `Sigo ${name} 页面：浏览附近 18 岁以上成年人的资料，发送私信、翻译消息，并在双方同意后视频通话。应用支持 iOS 和 Android，免费下载，公开动态可选，位置只显示大致距离。`,
    h1: `在${name}认识附近的成年人。`,
    intro: `在${name}各地——包括${cityList}——Sigo 提供一种安静的方式认识所在地区的成年人。公开动态可选，也没有粉丝竞争，只有资料、私信和由你决定的边界。`,
    sections: [
      { h: `${name}：显示距离，不暴露住址`, p: `“发现”页面只显示大致距离，你可以在不公开精确位置的情况下浏览${name}的人。无需分享街道或住址，位置权限可随时在手机和应用的设置中更改。` },
      { h: '用自己的语言私信', p: '从简单问候开始，照片、视频和语音都留在聊天中。消息可以在对话中翻译，几次点击就能屏蔽或举报账号。' },
      { h: '双方同意后再视频通话', p: '通话始终从聊天中发起，而不是从公开资料发起。如果还没准备好，拒绝通话并继续文字交流，摄像头始终可选。' },
    ],
    faqs: [
      { q: `Sigo 在${name}可以使用吗？`, a: 'Sigo 面向 iOS 和 Android 开发，可从 App Store 和 Google Play 下载。不同国家和商店的可用情况可能不同，请使用本页下载按钮打开你的商店页面。' },
      { q: '应用支持多种语言吗？', a: 'Sigo 界面支持多种语言，聊天消息可以在对话中直接翻译。' },
      { q: `在${name}我的精确位置会显示吗？`, a: '不会。“发现”页面只使用大致距离，住址和精确位置不会显示给其他用户。' },
    ],
  }),
  ms: ({ name, cityList }) => ({
    title: `Sigo ${name} — sembang peribadi dengan dewasa berdekatan`,
    description: `Sigo di ${name}: lihat profil dewasa 18+ berdekatan, hantar mesej peribadi, terjemah sembang dan buat panggilan video hanya dengan persetujuan. Percuma.`,
    h1: `Kenali orang dewasa berdekatan di ${name}.`,
    intro: `Di seluruh ${name} — termasuk ${cityList} — Sigo menawarkan cara tenang untuk berkenalan dengan orang dewasa di kawasan kamu. Suapan adalah pilihan dan tiada perlumbaan pengikut: hanya profil, mesej peribadi dan batas yang kamu tentukan sendiri.`,
    sections: [
      { h: `Berdekatan di ${name} tanpa mendedahkan alamat`, p: `Tab Terokai memaparkan jarak anggaran, jadi kamu boleh melihat orang di ${name} sementara lokasi tepat kekal peribadi. Kamu tidak perlu berkongsi jalan atau alamat, dan kebenaran lokasi boleh ditukar dalam tetapan telefon dan aplikasi.` },
      { h: 'Mesej peribadi dalam bahasa kamu', p: 'Mulakan dengan helo mudah dan simpan foto, video serta nota suara dalam sembang. Mesej boleh diterjemahkan dalam perbualan, dan kamu boleh menyekat atau melaporkan akaun dalam beberapa ketikan.' },
      { h: 'Panggilan video hanya apabila kedua-duanya setuju', p: 'Panggilan bermula dari dalam sembang, bukan dari profil awam. Jika belum bersedia, tolak panggilan dan teruskan menulis; kamera sentiasa pilihan.' },
    ],
    faqs: [
      { q: `Adakah Sigo tersedia di ${name}?`, a: 'Sigo dibangunkan untuk iOS dan Android dan dimuat turun dari App Store dan Google Play. Ketersediaan di kedai mungkin berbeza mengikut negara; gunakan butang muat turun di halaman ini untuk membuka kedai kamu.' },
      { q: 'Adakah aplikasi berfungsi dalam bahasa saya?', a: 'Antara muka Sigo menyokong beberapa bahasa dan mesej sembang boleh diterjemahkan dalam perbualan.' },
      { q: `Adakah lokasi tepat saya kelihatan di ${name}?`, a: 'Tidak. Terokai hanya menggunakan jarak anggaran; alamat dan lokasi tepat tidak pernah dipaparkan kepada pengguna lain.' },
    ],
  }),
  fa: ({ name, cityList }) => ({
    title: `Sigo ${name} — گفتگوی خصوصی با بزرگسالان نزدیک`,
    description: `Sigo در ${name}: پروفایل بزرگسالان ۱۸+ نزدیک خود را ببینید، پیام خصوصی بفرستید، گفتگو را ترجمه کنید و فقط با رضایت تماس تصویری بگیرید. رایگان.`,
    h1: `در ${name} با بزرگسالان نزدیک خود آشنا شوید.`,
    intro: `در سراسر ${name} — از جمله ${cityList} — Sigo راهی آرام برای آشنایی با بزرگسالان منطقه شماست. فید عمومی اختیاری و رقابت دنبال‌کننده: فقط پروفایل، پیام خصوصی و مرزهایی که خودتان تعیین می‌کنید.`,
    sections: [
      { h: `نزدیکی در ${name} بدون نمایش نشانی`, p: `بخش کاوش فاصله تقریبی را نشان می‌دهد تا افراد در ${name} را ببینید و موقعیت دقیق شما خصوصی بماند. لازم نیست خیابان یا نشانی خود را به اشتراک بگذارید و مجوز مکان را هر زمان در تنظیمات گوشی و برنامه عوض کنید.` },
      { h: 'پیام خصوصی به زبان خودتان', p: 'با سلامی ساده شروع کنید و عکس، ویدیو و پیام صوتی را داخل چت نگه دارید. پیام‌ها داخل گفتگو ترجمه می‌شوند و می‌توانید با چند ضربه حساب را مسدود یا گزارش کنید.' },
      { h: 'تماس تصویری فقط با رضایت طرفین', p: 'تماس‌ها از داخل چت شروع می‌شوند، نه از پروفایل عمومی. اگر آماده نیستید تماس را رد کنید و به نوشتن ادامه دهید؛ دوربین همیشه اختیاری است.' },
    ],
    faqs: [
      { q: `آیا Sigo در ${name} در دسترس است؟`, a: 'Sigo برای iOS و اندروید ساخته شده و از App Store و Google Play دانلود می‌شود. دسترسی در فروشگاه‌ها بسته به کشور متفاوت است؛ از دکمه‌های دانلود همین صفحه استفاده کنید.' },
      { q: 'آیا برنامه از زبان من پشتیبانی می‌کند؟', a: 'رابط Sigo از چند زبان پشتیبانی می‌کند و پیام‌های چت را می‌توانید داخل گفتگو ترجمه کنید.' },
      { q: `آیا موقعیت دقیق من در ${name} نمایش داده می‌شود؟`, a: 'خیر. بخش کاوش فقط از فاصله تقریبی استفاده می‌کند و نشانی و موقعیت دقیق شما هرگز به دیگران نمایش داده نمی‌شود.' },
    ],
  }),
};

function build(c) {
  const cityList = LIST(c.cities.map(([name]) => name));
  const copy = COUNTRY_TEMPLATES[c.lang]({ name: c.name, cityList });
  const key = `${c.lang}-${c.slug}`;
  const descriptionSuffix = {
    'ja-amerika': 'アプリはiOSとAndroidに対応しています。',
    'ko-miguk': '앱은 iOS와 Android를 지원합니다.',
  }[key] || '';
  return {
    key,
    cluster: c.cluster,
    language: c.lang,
    slug: c.slug,
    hreflang: c.hreflang,
    name: c.name,
    meta: { title: copy.title, description: `${copy.description}${descriptionSuffix}` },
    h1: copy.h1,
    intro: copy.intro,
    sections: copy.sections,
    faqs: copy.faqs,
  };
}

export const EXPANDED_COUNTRIES = RAW_COUNTRIES.map(build);

export const EXPANDED_CITY_SETS = Object.fromEntries(
  RAW_COUNTRIES.map((c) => [
    `${c.lang}-${c.slug}`,
    c.cities.map(([name, slug, areas]) => ({ key: slug, slug, name, areas })),
  ]),
);

// Generic city notes for generated cities that do not carry a custom note.
export const DEFAULT_CITY_NOTES = {
  en: 'A simple hello about local life usually starts a friendly conversation.',
  tr: 'Şehirde tanışmak için sade ve doğrudan bir ilk mesaj çoğu zaman yeterli.',
  es: 'Un saludo sencillo sobre la vida local suele bastar para empezar.',
  ar: 'رسالة ترحيب بسيطة عن الحياة اليومية غالبًا ما تفتح باب الحديث.',
  fil: 'Ang simpleng kumusta tungkol sa buhay sa lungsod ay madalas sapat na.',
  pt: 'Um oi simples sobre a vida local costuma bastar para começar.',
  fr: 'Un simple bonjour sur la vie locale suffit souvent à lancer la discussion.',
  de: 'Ein einfaches Hallo über das Leben vor Ort reicht oft für den Anfang.',
  ru: 'Простого приветствия и вопроса о местной жизни обычно достаточно.',
  hi: 'शहर की रोज़मर्रा की बातों से शुरू हुआ सादा नमस्ते अक्सर काफ़ी होता है।',
  id: 'Sapaan sederhana tentang keseharian kota biasanya sudah cukup untuk memulai.',
  th: 'คำทักทายง่าย ๆ เกี่ยวกับชีวิตในเมืองมักเพียงพอที่จะเริ่มบทสนทนา',
  ja: '街の暮らしについての簡単な挨拶が、会話を始めるきっかけになります。',
  ko: '도시의 일상에 관한 간단한 인사가 대화를 시작하기에 충분합니다.',
  zh: '一句关于当地生活的简单问候，往往就足以开始交谈。',
  ms: 'Sapaan mudah tentang kehidupan tempatan biasanya cukup untuk memulakan perbualan.',
  fa: 'یک سلام ساده و پرسش درباره زندگی محلی معمولاً برای شروع گفتگو کافی است.',
};
