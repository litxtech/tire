begin;

-- FAZ 8: ülke ve dil merkezi. FAZ 7'deki 249 ülke ve 17 dil ile birebir aynıdır.
-- Mobil uygulama şimdilik paketlenmiş veriyi kullanır; bu tablolar panelin
-- merkezi kaynağıdır ve ileride istemci senkronizasyonuna açılabilir.

create table public.supported_languages (
  code text primary key check (code ~ '^[a-z]{2,3}$'),
  english_name text not null check (char_length(btrim(english_name)) between 1 and 80),
  native_name text not null check (char_length(btrim(native_name)) between 1 and 80),
  rtl boolean not null default false,
  active boolean not null default true,
  sort_order smallint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger supported_languages_set_updated_at
before update on public.supported_languages
for each row execute function public.set_updated_at();

insert into public.supported_languages (code, english_name, native_name, rtl, active, sort_order)
values
  ('en', 'English', 'English', false, true, 10),
  ('tr', 'Turkish', 'Türkçe', false, true, 20),
  ('es', 'Spanish', 'Español', false, true, 30),
  ('fil', 'Filipino', 'Filipino', false, true, 40),
  ('ko', 'Korean', '한국어', false, true, 50),
  ('zh', 'Simplified Chinese', '简体中文', false, true, 60),
  ('ar', 'Arabic', 'العربية', true, true, 70),
  ('pt', 'Brazilian Portuguese', 'Português (Brasil)', false, true, 80),
  ('hi', 'Hindi', 'हिन्दी', false, true, 90),
  ('ja', 'Japanese', '日本語', false, true, 100),
  ('fr', 'French', 'Français', false, true, 110),
  ('de', 'German', 'Deutsch', false, true, 120),
  ('ru', 'Russian', 'Русский', false, true, 130),
  ('id', 'Indonesian', 'Bahasa Indonesia', false, true, 140),
  ('th', 'Thai', 'ไทย', false, true, 150),
  ('ms', 'Malay', 'Bahasa Melayu', false, true, 160),
  ('fa', 'Persian', 'فارسی', true, true, 170)
on conflict (code) do nothing;

create table public.countries (
  code char(2) primary key check (code ~ '^[A-Z]{2}$'),
  alpha3 text not null check (alpha3 ~ '^[A-Z]{3}$'),
  name_en text not null check (char_length(btrim(name_en)) between 1 and 120),
  name_tr text not null check (char_length(btrim(name_tr)) between 1 and 120),
  dial_code text check (dial_code is null or dial_code ~ '^\+\d{1,9}$'),
  currency_code char(3) check (currency_code is null or currency_code ~ '^[A-Z]{3}$'),
  suggested_language text not null references public.supported_languages (code)
    on update cascade on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index countries_active_idx on public.countries (active);
create index countries_suggested_language_idx on public.countries (suggested_language);

create trigger countries_set_updated_at
before update on public.countries
for each row execute function public.set_updated_at();

insert into public.countries (
  code, alpha3, name_en, name_tr, dial_code, currency_code, suggested_language, active
)
values
  ('AF', 'AFG', 'Afghanistan', 'Afganistan', '+93', 'AFN', 'en', true),
  ('AX', 'ALA', 'Åland Islands', 'Åland Adaları', '+35818', 'EUR', 'en', true),
  ('AL', 'ALB', 'Albania', 'Arnavutluk', '+355', 'ALL', 'en', true),
  ('DZ', 'DZA', 'Algeria', 'Cezayir', '+213', 'DZD', 'ar', true),
  ('AS', 'ASM', 'American Samoa', 'Amerikan Samoası', '+1684', 'USD', 'en', true),
  ('AD', 'AND', 'Andorra', 'Andorra', '+376', 'EUR', 'en', true),
  ('AO', 'AGO', 'Angola', 'Angola', '+244', 'AOA', 'pt', true),
  ('AI', 'AIA', 'Anguilla', 'Anguilla', '+1264', 'XCD', 'en', true),
  ('AQ', 'ATA', 'Antarctica', 'Antarktika', null, null, 'en', true),
  ('AG', 'ATG', 'Antigua & Barbuda', 'Antigua ve Barbuda', '+1268', 'XCD', 'en', true),
  ('AR', 'ARG', 'Argentina', 'Arjantin', '+54', 'ARS', 'es', true),
  ('AM', 'ARM', 'Armenia', 'Ermenistan', '+374', 'AMD', 'en', true),
  ('AW', 'ABW', 'Aruba', 'Aruba', '+297', 'AWG', 'en', true),
  ('AU', 'AUS', 'Australia', 'Avustralya', '+61', 'AUD', 'en', true),
  ('AT', 'AUT', 'Austria', 'Avusturya', '+43', 'EUR', 'en', true),
  ('AZ', 'AZE', 'Azerbaijan', 'Azerbaycan', '+994', 'AZN', 'ru', true),
  ('BS', 'BHS', 'Bahamas', 'Bahamalar', '+1242', 'BSD', 'en', true),
  ('BH', 'BHR', 'Bahrain', 'Bahreyn', '+973', 'BHD', 'ar', true),
  ('BD', 'BGD', 'Bangladesh', 'Bangladeş', '+880', 'BDT', 'en', true),
  ('BB', 'BRB', 'Barbados', 'Barbados', '+1246', 'BBD', 'en', true),
  ('BY', 'BLR', 'Belarus', 'Belarus', '+375', 'BYN', 'ru', true),
  ('BE', 'BEL', 'Belgium', 'Belçika', '+32', 'EUR', 'de', true),
  ('BZ', 'BLZ', 'Belize', 'Belize', '+501', 'BZD', 'en', true),
  ('BJ', 'BEN', 'Benin', 'Benin', '+229', 'XOF', 'fr', true),
  ('BM', 'BMU', 'Bermuda', 'Bermuda', '+1441', 'BMD', 'en', true),
  ('BT', 'BTN', 'Bhutan', 'Butan', '+975', 'BTN', 'en', true),
  ('BO', 'BOL', 'Bolivia', 'Bolivya', '+591', 'BOB', 'es', true),
  ('BA', 'BIH', 'Bosnia & Herzegovina', 'Bosna-Hersek', '+387', 'BAM', 'en', true),
  ('BW', 'BWA', 'Botswana', 'Botsvana', '+267', 'BWP', 'en', true),
  ('BV', 'BVT', 'Bouvet Island', 'Bouvet Adası', '+47', null, 'en', true),
  ('BR', 'BRA', 'Brazil', 'Brezilya', '+55', 'BRL', 'pt', true),
  ('IO', 'IOT', 'British Indian Ocean Territory', 'Britanya Hint Okyanusu Toprakları', '+246', 'USD', 'en', true),
  ('VG', 'VGB', 'British Virgin Islands', 'Britanya Virjin Adaları', '+1284', 'USD', 'en', true),
  ('BN', 'BRN', 'Brunei', 'Brunei', '+673', 'BND', 'ms', true),
  ('BG', 'BGR', 'Bulgaria', 'Bulgaristan', '+359', 'EUR', 'en', true),
  ('BF', 'BFA', 'Burkina Faso', 'Burkina Faso', '+226', 'XOF', 'fr', true),
  ('BI', 'BDI', 'Burundi', 'Burundi', '+257', 'BIF', 'fr', true),
  ('KH', 'KHM', 'Cambodia', 'Kamboçya', '+855', 'KHR', 'en', true),
  ('CM', 'CMR', 'Cameroon', 'Kamerun', '+237', 'XAF', 'fr', true),
  ('CA', 'CAN', 'Canada', 'Kanada', '+1204', 'CAD', 'en', true),
  ('CV', 'CPV', 'Cape Verde', 'Cabo Verde', '+238', 'CVE', 'pt', true),
  ('BQ', 'BES', 'Caribbean Netherlands', 'Karayip Hollandası', '+599', 'USD', 'en', true),
  ('KY', 'CYM', 'Cayman Islands', 'Cayman Adaları', '+1345', 'KYD', 'en', true),
  ('CF', 'CAF', 'Central African Republic', 'Orta Afrika Cumhuriyeti', '+236', 'XAF', 'fr', true),
  ('TD', 'TCD', 'Chad', 'Çad', '+235', 'XAF', 'ar', true),
  ('CL', 'CHL', 'Chile', 'Şili', '+56', 'CLP', 'es', true),
  ('CN', 'CHN', 'China', 'Çin', '+86', 'CNY', 'zh', true),
  ('CX', 'CXR', 'Christmas Island', 'Christmas Adası', '+61', 'AUD', 'en', true),
  ('CC', 'CCK', 'Cocos (Keeling) Islands', 'Cocos (Keeling) Adaları', '+61', 'AUD', 'en', true),
  ('CO', 'COL', 'Colombia', 'Kolombiya', '+57', 'COP', 'es', true),
  ('KM', 'COM', 'Comoros', 'Komorlar', '+269', 'KMF', 'ar', true),
  ('CG', 'COG', 'Congo - Brazzaville', 'Kongo - Brazavil', '+242', 'XAF', 'fr', true),
  ('CD', 'COD', 'Congo - Kinshasa', 'Kongo - Kinşasa', '+243', 'CDF', 'fr', true),
  ('CK', 'COK', 'Cook Islands', 'Cook Adaları', '+682', 'CKD', 'en', true),
  ('CR', 'CRI', 'Costa Rica', 'Kosta Rika', '+506', 'CRC', 'es', true),
  ('CI', 'CIV', 'Côte d’Ivoire', 'Côte d’Ivoire', '+225', 'XOF', 'fr', true),
  ('HR', 'HRV', 'Croatia', 'Hırvatistan', '+385', 'EUR', 'en', true),
  ('CU', 'CUB', 'Cuba', 'Küba', '+53', 'CUP', 'es', true),
  ('CW', 'CUW', 'Curaçao', 'Curaçao', '+599', 'XCG', 'en', true),
  ('CY', 'CYP', 'Cyprus', 'Kıbrıs', '+357', 'EUR', 'en', true),
  ('CZ', 'CZE', 'Czechia', 'Çekya', '+420', 'CZK', 'en', true),
  ('DK', 'DNK', 'Denmark', 'Danimarka', '+45', 'DKK', 'en', true),
  ('DJ', 'DJI', 'Djibouti', 'Cibuti', '+253', 'DJF', 'ar', true),
  ('DM', 'DMA', 'Dominica', 'Dominika', '+1767', 'XCD', 'en', true),
  ('DO', 'DOM', 'Dominican Republic', 'Dominik Cumhuriyeti', '+1809', 'DOP', 'es', true),
  ('EC', 'ECU', 'Ecuador', 'Ekvador', '+593', 'USD', 'es', true),
  ('EG', 'EGY', 'Egypt', 'Mısır', '+20', 'EGP', 'ar', true),
  ('SV', 'SLV', 'El Salvador', 'El Salvador', '+503', 'USD', 'es', true),
  ('GQ', 'GNQ', 'Equatorial Guinea', 'Ekvator Ginesi', '+240', 'XAF', 'fr', true),
  ('ER', 'ERI', 'Eritrea', 'Eritre', '+291', 'ERN', 'ar', true),
  ('EE', 'EST', 'Estonia', 'Estonya', '+372', 'EUR', 'en', true),
  ('SZ', 'SWZ', 'Eswatini', 'Esvatini', '+268', 'SZL', 'en', true),
  ('ET', 'ETH', 'Ethiopia', 'Etiyopya', '+251', 'ETB', 'en', true),
  ('FK', 'FLK', 'Falkland Islands', 'Falkland Adaları', '+500', 'FKP', 'en', true),
  ('FO', 'FRO', 'Faroe Islands', 'Faroe Adaları', '+298', 'DKK', 'en', true),
  ('FJ', 'FJI', 'Fiji', 'Fiji', '+679', 'FJD', 'en', true),
  ('FI', 'FIN', 'Finland', 'Finlandiya', '+358', 'EUR', 'en', true),
  ('FR', 'FRA', 'France', 'Fransa', '+33', 'EUR', 'fr', true),
  ('GF', 'GUF', 'French Guiana', 'Fransız Guyanası', '+594', 'EUR', 'fr', true),
  ('PF', 'PYF', 'French Polynesia', 'Fransız Polinezyası', '+689', 'XPF', 'fr', true),
  ('TF', 'ATF', 'French Southern Territories', 'Fransız Güney Toprakları', '+262', 'EUR', 'fr', true),
  ('GA', 'GAB', 'Gabon', 'Gabon', '+241', 'XAF', 'fr', true),
  ('GM', 'GMB', 'Gambia', 'Gambiya', '+220', 'GMD', 'en', true),
  ('GE', 'GEO', 'Georgia', 'Gürcistan', '+995', 'GEL', 'en', true),
  ('DE', 'DEU', 'Germany', 'Almanya', '+49', 'EUR', 'de', true),
  ('GH', 'GHA', 'Ghana', 'Gana', '+233', 'GHS', 'en', true),
  ('GI', 'GIB', 'Gibraltar', 'Cebelitarık', '+350', 'GIP', 'en', true),
  ('GR', 'GRC', 'Greece', 'Yunanistan', '+30', 'EUR', 'en', true),
  ('GL', 'GRL', 'Greenland', 'Grönland', '+299', 'DKK', 'en', true),
  ('GD', 'GRD', 'Grenada', 'Grenada', '+1473', 'XCD', 'en', true),
  ('GP', 'GLP', 'Guadeloupe', 'Guadeloupe', '+590', 'EUR', 'fr', true),
  ('GU', 'GUM', 'Guam', 'Guam', '+1671', 'USD', 'es', true),
  ('GT', 'GTM', 'Guatemala', 'Guatemala', '+502', 'GTQ', 'es', true),
  ('GG', 'GGY', 'Guernsey', 'Guernsey', '+44', 'GBP', 'fr', true),
  ('GN', 'GIN', 'Guinea', 'Gine', '+224', 'GNF', 'fr', true),
  ('GW', 'GNB', 'Guinea-Bissau', 'Gine-Bissau', '+245', 'XOF', 'pt', true),
  ('GY', 'GUY', 'Guyana', 'Guyana', '+592', 'GYD', 'en', true),
  ('HT', 'HTI', 'Haiti', 'Haiti', '+509', 'HTG', 'fr', true),
  ('HM', 'HMD', 'Heard & McDonald Islands', 'Heard Adası ve McDonald Adaları', null, null, 'en', true),
  ('HN', 'HND', 'Honduras', 'Honduras', '+504', 'HNL', 'es', true),
  ('HK', 'HKG', 'Hong Kong SAR China', 'Çin Hong Kong ÖİB', '+852', 'HKD', 'zh', true),
  ('HU', 'HUN', 'Hungary', 'Macaristan', '+36', 'HUF', 'en', true),
  ('IS', 'ISL', 'Iceland', 'İzlanda', '+354', 'ISK', 'en', true),
  ('IN', 'IND', 'India', 'Hindistan', '+91', 'INR', 'hi', true),
  ('ID', 'IDN', 'Indonesia', 'Endonezya', '+62', 'IDR', 'id', true),
  ('IR', 'IRN', 'Iran', 'İran', '+98', 'IRR', 'fa', true),
  ('IQ', 'IRQ', 'Iraq', 'Irak', '+964', 'IQD', 'ar', true),
  ('IE', 'IRL', 'Ireland', 'İrlanda', '+353', 'EUR', 'en', true),
  ('IM', 'IMN', 'Isle of Man', 'Man Adası', '+44', 'GBP', 'en', true),
  ('IL', 'ISR', 'Israel', 'İsrail', '+972', 'ILS', 'en', true),
  ('IT', 'ITA', 'Italy', 'İtalya', '+39', 'EUR', 'en', true),
  ('JM', 'JAM', 'Jamaica', 'Jamaika', '+1876', 'JMD', 'en', true),
  ('JP', 'JPN', 'Japan', 'Japonya', '+81', 'JPY', 'ja', true),
  ('JE', 'JEY', 'Jersey', 'Jersey', '+44', 'GBP', 'fr', true),
  ('JO', 'JOR', 'Jordan', 'Ürdün', '+962', 'JOD', 'ar', true),
  ('KZ', 'KAZ', 'Kazakhstan', 'Kazakistan', '+76', 'KZT', 'ru', true),
  ('KE', 'KEN', 'Kenya', 'Kenya', '+254', 'KES', 'en', true),
  ('KI', 'KIR', 'Kiribati', 'Kiribati', '+686', 'AUD', 'en', true),
  ('KW', 'KWT', 'Kuwait', 'Kuveyt', '+965', 'KWD', 'ar', true),
  ('KG', 'KGZ', 'Kyrgyzstan', 'Kırgızistan', '+996', 'KGS', 'ru', true),
  ('LA', 'LAO', 'Laos', 'Laos', '+856', 'LAK', 'en', true),
  ('LV', 'LVA', 'Latvia', 'Letonya', '+371', 'EUR', 'en', true),
  ('LB', 'LBN', 'Lebanon', 'Lübnan', '+961', 'LBP', 'ar', true),
  ('LS', 'LSO', 'Lesotho', 'Lesotho', '+266', 'LSL', 'en', true),
  ('LR', 'LBR', 'Liberia', 'Liberya', '+231', 'LRD', 'en', true),
  ('LY', 'LBY', 'Libya', 'Libya', '+218', 'LYD', 'ar', true),
  ('LI', 'LIE', 'Liechtenstein', 'Liechtenstein', '+423', 'CHF', 'de', true),
  ('LT', 'LTU', 'Lithuania', 'Litvanya', '+370', 'EUR', 'en', true),
  ('LU', 'LUX', 'Luxembourg', 'Lüksemburg', '+352', 'EUR', 'de', true),
  ('MO', 'MAC', 'Macao SAR China', 'Çin Makao ÖİB', '+853', 'MOP', 'pt', true),
  ('MG', 'MDG', 'Madagascar', 'Madagaskar', '+261', 'MGA', 'fr', true),
  ('MW', 'MWI', 'Malawi', 'Malavi', '+265', 'MWK', 'en', true),
  ('MY', 'MYS', 'Malaysia', 'Malezya', '+60', 'MYR', 'ms', true),
  ('MV', 'MDV', 'Maldives', 'Maldivler', '+960', 'MVR', 'en', true),
  ('ML', 'MLI', 'Mali', 'Mali', '+223', 'XOF', 'fr', true),
  ('MT', 'MLT', 'Malta', 'Malta', '+356', 'EUR', 'en', true),
  ('MH', 'MHL', 'Marshall Islands', 'Marshall Adaları', '+692', 'USD', 'en', true),
  ('MQ', 'MTQ', 'Martinique', 'Martinik', '+596', 'EUR', 'fr', true),
  ('MR', 'MRT', 'Mauritania', 'Moritanya', '+222', 'MRU', 'ar', true),
  ('MU', 'MUS', 'Mauritius', 'Mauritius', '+230', 'MUR', 'fr', true),
  ('YT', 'MYT', 'Mayotte', 'Mayotte', '+262', 'EUR', 'fr', true),
  ('MX', 'MEX', 'Mexico', 'Meksika', '+52', 'MXN', 'es', true),
  ('FM', 'FSM', 'Micronesia', 'Mikronezya', '+691', null, 'en', true),
  ('MD', 'MDA', 'Moldova', 'Moldova', '+373', 'MDL', 'en', true),
  ('MC', 'MCO', 'Monaco', 'Monako', '+377', 'EUR', 'fr', true),
  ('MN', 'MNG', 'Mongolia', 'Moğolistan', '+976', 'MNT', 'en', true),
  ('ME', 'MNE', 'Montenegro', 'Karadağ', '+382', 'EUR', 'en', true),
  ('MS', 'MSR', 'Montserrat', 'Montserrat', '+1664', 'XCD', 'en', true),
  ('MA', 'MAR', 'Morocco', 'Fas', '+212', 'MAD', 'ar', true),
  ('MZ', 'MOZ', 'Mozambique', 'Mozambik', '+258', 'MZN', 'pt', true),
  ('MM', 'MMR', 'Myanmar (Burma)', 'Myanmar (Burma)', '+95', 'MMK', 'en', true),
  ('NA', 'NAM', 'Namibia', 'Namibya', '+264', 'NAD', 'en', true),
  ('NR', 'NRU', 'Nauru', 'Nauru', '+674', 'AUD', 'en', true),
  ('NP', 'NPL', 'Nepal', 'Nepal', '+977', 'NPR', 'en', true),
  ('NL', 'NLD', 'Netherlands', 'Hollanda', '+31', 'EUR', 'en', true),
  ('NC', 'NCL', 'New Caledonia', 'Yeni Kaledonya', '+687', 'XPF', 'fr', true),
  ('NZ', 'NZL', 'New Zealand', 'Yeni Zelanda', '+64', 'NZD', 'en', true),
  ('NI', 'NIC', 'Nicaragua', 'Nikaragua', '+505', 'NIO', 'es', true),
  ('NE', 'NER', 'Niger', 'Nijer', '+227', 'XOF', 'fr', true),
  ('NG', 'NGA', 'Nigeria', 'Nijerya', '+234', 'NGN', 'en', true),
  ('NU', 'NIU', 'Niue', 'Niue', '+683', 'NZD', 'en', true),
  ('NF', 'NFK', 'Norfolk Island', 'Norfolk Adası', '+672', 'AUD', 'en', true),
  ('KP', 'PRK', 'North Korea', 'Kuzey Kore', '+850', 'KPW', 'ko', true),
  ('MK', 'MKD', 'North Macedonia', 'Kuzey Makedonya', '+389', 'MKD', 'en', true),
  ('MP', 'MNP', 'Northern Mariana Islands', 'Kuzey Mariana Adaları', '+1670', 'USD', 'en', true),
  ('NO', 'NOR', 'Norway', 'Norveç', '+47', 'NOK', 'en', true),
  ('OM', 'OMN', 'Oman', 'Umman', '+968', 'OMR', 'ar', true),
  ('PK', 'PAK', 'Pakistan', 'Pakistan', '+92', 'PKR', 'en', true),
  ('PW', 'PLW', 'Palau', 'Palau', '+680', 'USD', 'en', true),
  ('PS', 'PSE', 'Palestinian Territories', 'Filistin Bölgeleri', '+970', 'EGP', 'ar', true),
  ('PA', 'PAN', 'Panama', 'Panama', '+507', 'PAB', 'es', true),
  ('PG', 'PNG', 'Papua New Guinea', 'Papua Yeni Gine', '+675', 'PGK', 'en', true),
  ('PY', 'PRY', 'Paraguay', 'Paraguay', '+595', 'PYG', 'es', true),
  ('PE', 'PER', 'Peru', 'Peru', '+51', 'PEN', 'es', true),
  ('PH', 'PHL', 'Philippines', 'Filipinler', '+63', 'PHP', 'fil', true),
  ('PN', 'PCN', 'Pitcairn Islands', 'Pitcairn Adaları', '+64', 'NZD', 'en', true),
  ('PL', 'POL', 'Poland', 'Polonya', '+48', 'PLN', 'en', true),
  ('PT', 'PRT', 'Portugal', 'Portekiz', '+351', 'EUR', 'pt', true),
  ('PR', 'PRI', 'Puerto Rico', 'Porto Riko', '+1787', 'USD', 'es', true),
  ('QA', 'QAT', 'Qatar', 'Katar', '+974', 'QAR', 'ar', true),
  ('RE', 'REU', 'Réunion', 'Reunion', '+262', 'EUR', 'fr', true),
  ('RO', 'ROU', 'Romania', 'Romanya', '+40', 'RON', 'en', true),
  ('RU', 'RUS', 'Russia', 'Rusya', '+73', 'RUB', 'ru', true),
  ('RW', 'RWA', 'Rwanda', 'Ruanda', '+250', 'RWF', 'en', true),
  ('WS', 'WSM', 'Samoa', 'Samoa', '+685', 'WST', 'en', true),
  ('SM', 'SMR', 'San Marino', 'San Marino', '+378', 'EUR', 'en', true),
  ('ST', 'STP', 'São Tomé & Príncipe', 'Sao Tome ve Principe', '+239', 'STN', 'pt', true),
  ('SA', 'SAU', 'Saudi Arabia', 'Suudi Arabistan', '+966', 'SAR', 'ar', true),
  ('SN', 'SEN', 'Senegal', 'Senegal', '+221', 'XOF', 'fr', true),
  ('RS', 'SRB', 'Serbia', 'Sırbistan', '+381', 'RSD', 'en', true),
  ('SC', 'SYC', 'Seychelles', 'Seyşeller', '+248', 'SCR', 'fr', true),
  ('SL', 'SLE', 'Sierra Leone', 'Sierra Leone', '+232', 'SLE', 'en', true),
  ('SG', 'SGP', 'Singapore', 'Singapur', '+65', 'SGD', 'en', true),
  ('SX', 'SXM', 'Sint Maarten', 'Sint Maarten', '+1721', 'XCG', 'fr', true),
  ('SK', 'SVK', 'Slovakia', 'Slovakya', '+421', 'EUR', 'en', true),
  ('SI', 'SVN', 'Slovenia', 'Slovenya', '+386', 'EUR', 'en', true),
  ('SB', 'SLB', 'Solomon Islands', 'Solomon Adaları', '+677', 'SBD', 'en', true),
  ('SO', 'SOM', 'Somalia', 'Somali', '+252', 'SOS', 'ar', true),
  ('ZA', 'ZAF', 'South Africa', 'Güney Afrika', '+27', 'ZAR', 'en', true),
  ('GS', 'SGS', 'South Georgia & South Sandwich Islands', 'Güney Georgia ve Güney Sandwich Adaları', '+500', 'SHP', 'en', true),
  ('KR', 'KOR', 'South Korea', 'Güney Kore', '+82', 'KRW', 'ko', true),
  ('SS', 'SSD', 'South Sudan', 'Güney Sudan', '+211', 'SSP', 'en', true),
  ('ES', 'ESP', 'Spain', 'İspanya', '+34', 'EUR', 'es', true),
  ('LK', 'LKA', 'Sri Lanka', 'Sri Lanka', '+94', 'LKR', 'en', true),
  ('BL', 'BLM', 'St. Barthélemy', 'Saint Barthelemy', '+590', 'EUR', 'fr', true),
  ('SH', 'SHN', 'St. Helena', 'Saint Helena', '+290', 'GBP', 'en', true),
  ('KN', 'KNA', 'St. Kitts & Nevis', 'Saint Kitts ve Nevis', '+1869', 'XCD', 'en', true),
  ('LC', 'LCA', 'St. Lucia', 'Saint Lucia', '+1758', 'XCD', 'en', true),
  ('MF', 'MAF', 'St. Martin', 'Saint Martin', '+590', 'EUR', 'fr', true),
  ('PM', 'SPM', 'St. Pierre & Miquelon', 'Saint Pierre ve Miquelon', '+508', 'EUR', 'fr', true),
  ('VC', 'VCT', 'St. Vincent & Grenadines', 'Saint Vincent ve Grenadinler', '+1784', 'XCD', 'en', true),
  ('SD', 'SDN', 'Sudan', 'Sudan', '+249', 'SDG', 'ar', true),
  ('SR', 'SUR', 'Suriname', 'Surinam', '+597', 'SRD', 'en', true),
  ('SJ', 'SJM', 'Svalbard & Jan Mayen', 'Svalbard ve Jan Mayen', '+4779', 'NOK', 'en', true),
  ('SE', 'SWE', 'Sweden', 'İsveç', '+46', 'SEK', 'en', true),
  ('CH', 'CHE', 'Switzerland', 'İsviçre', '+41', 'CHF', 'fr', true),
  ('SY', 'SYR', 'Syria', 'Suriye', '+963', 'SYP', 'ar', true),
  ('TW', 'TWN', 'Taiwan', 'Tayvan', '+886', 'TWD', 'zh', true),
  ('TJ', 'TJK', 'Tajikistan', 'Tacikistan', '+992', 'TJS', 'ru', true),
  ('TZ', 'TZA', 'Tanzania', 'Tanzanya', '+255', 'TZS', 'en', true),
  ('TH', 'THA', 'Thailand', 'Tayland', '+66', 'THB', 'th', true),
  ('TL', 'TLS', 'Timor-Leste', 'Timor-Leste', '+670', 'USD', 'pt', true),
  ('TG', 'TGO', 'Togo', 'Togo', '+228', 'XOF', 'fr', true),
  ('TK', 'TKL', 'Tokelau', 'Tokelau', '+690', 'NZD', 'en', true),
  ('TO', 'TON', 'Tonga', 'Tonga', '+676', 'TOP', 'en', true),
  ('TT', 'TTO', 'Trinidad & Tobago', 'Trinidad ve Tobago', '+1868', 'TTD', 'en', true),
  ('TN', 'TUN', 'Tunisia', 'Tunus', '+216', 'TND', 'ar', true),
  ('TM', 'TKM', 'Turkmenistan', 'Türkmenistan', '+993', 'TMT', 'ru', true),
  ('TC', 'TCA', 'Turks & Caicos Islands', 'Turks ve Caicos Adaları', '+1649', 'USD', 'en', true),
  ('TV', 'TUV', 'Tuvalu', 'Tuvalu', '+688', 'AUD', 'en', true),
  ('TR', 'TUR', 'Türkiye', 'Türkiye', '+90', 'TRY', 'tr', true),
  ('UM', 'UMI', 'U.S. Outlying Islands', 'ABD Küçük Harici Adaları', '+268', 'USD', 'en', true),
  ('VI', 'VIR', 'U.S. Virgin Islands', 'ABD Virjin Adaları', '+1340', 'USD', 'en', true),
  ('UG', 'UGA', 'Uganda', 'Uganda', '+256', 'UGX', 'en', true),
  ('UA', 'UKR', 'Ukraine', 'Ukrayna', '+380', 'UAH', 'en', true),
  ('AE', 'ARE', 'United Arab Emirates', 'Birleşik Arap Emirlikleri', '+971', 'AED', 'ar', true),
  ('GB', 'GBR', 'United Kingdom', 'Birleşik Krallık', '+44', 'GBP', 'en', true),
  ('US', 'USA', 'United States', 'Amerika Birleşik Devletleri', '+1201', 'USD', 'en', true),
  ('UY', 'URY', 'Uruguay', 'Uruguay', '+598', 'UYU', 'es', true),
  ('UZ', 'UZB', 'Uzbekistan', 'Özbekistan', '+998', 'UZS', 'ru', true),
  ('VU', 'VUT', 'Vanuatu', 'Vanuatu', '+678', 'VUV', 'en', true),
  ('VA', 'VAT', 'Vatican City', 'Vatikan', '+3906698', 'EUR', 'en', true),
  ('VE', 'VEN', 'Venezuela', 'Venezuela', '+58', 'VES', 'es', true),
  ('VN', 'VNM', 'Vietnam', 'Vietnam', '+84', 'VND', 'en', true),
  ('WF', 'WLF', 'Wallis & Futuna', 'Wallis ve Futuna', '+681', 'XPF', 'fr', true),
  ('EH', 'ESH', 'Western Sahara', 'Batı Sahra', '+2125288', 'DZD', 'es', true),
  ('YE', 'YEM', 'Yemen', 'Yemen', '+967', 'YER', 'ar', true),
  ('ZM', 'ZMB', 'Zambia', 'Zambiya', '+260', 'ZMW', 'en', true),
  ('ZW', 'ZWE', 'Zimbabwe', 'Zimbabve', '+263', 'BWP', 'en', true)
on conflict (code) do nothing;

-- Varsayılan dil artık merkezi dil tablosuna bağlıdır.
alter table public.platform_settings
  add constraint platform_settings_default_language_fk
  foreign key (default_language) references public.supported_languages (code);

alter table public.supported_languages enable row level security;
alter table public.countries enable row level security;

revoke all on public.supported_languages from anon, authenticated;
revoke all on public.countries from anon, authenticated;

grant select on public.supported_languages to authenticated;
grant select on public.countries to authenticated;

create policy supported_languages_select_permission
  on public.supported_languages for select to authenticated
  using (public.admin_has_permission('localization.view'));

create policy countries_select_permission
  on public.countries for select to authenticated
  using (public.admin_has_permission('localization.view'));

-- ---------------------------------------------------------------- okuma

create or replace function public.admin_list_countries(
  p_search text default null,
  p_active boolean default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_rows jsonb;
begin
  perform public.admin_require('localization.view');

  select coalesce(jsonb_agg(to_jsonb(t) order by t.name_en), '[]'::jsonb)
  into v_rows
  from (
    select
      c.code, c.alpha3, c.name_en, c.name_tr, c.dial_code, c.currency_code,
      c.suggested_language, c.active, c.created_at, c.updated_at,
      (select count(*) from public.profiles p where p.country_code = c.code) as user_count
    from public.countries c
    where (v_search is null
           or c.code ilike '%' || v_search || '%'
           or c.name_en ilike '%' || v_search || '%'
           or c.name_tr ilike '%' || v_search || '%'
           or c.dial_code ilike '%' || v_search || '%')
      and (p_active is null or c.active = p_active)
  ) t;

  return jsonb_build_object('total', jsonb_array_length(v_rows), 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_countries(text, boolean) from public;
grant execute on function public.admin_list_countries(text, boolean) to authenticated;

create or replace function public.admin_list_supported_languages()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_default text;
  v_rows jsonb;
begin
  perform public.admin_require('localization.view');

  select default_language into v_default from public.platform_settings where id = 1;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.sort_order), '[]'::jsonb)
  into v_rows
  from (
    select
      l.code, l.english_name, l.native_name, l.rtl, l.active, l.sort_order,
      l.created_at, l.updated_at,
      (l.code = v_default) as is_default,
      (select count(*) from public.profiles_private pp where pp.language = l.code) as user_count
    from public.supported_languages l
  ) t;

  return jsonb_build_object('total', jsonb_array_length(v_rows), 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_supported_languages() from public;
grant execute on function public.admin_list_supported_languages() to authenticated;

-- ---------------------------------------------------------------- ülke yazma

create or replace function public.admin_upsert_country(
  p_code text,
  p_alpha3 text,
  p_name_en text,
  p_name_tr text,
  p_dial_code text,
  p_currency_code text,
  p_suggested_language text,
  p_active boolean default true,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_alpha3 text := upper(btrim(coalesce(p_alpha3, '')));
  v_name_en text := btrim(coalesce(p_name_en, ''));
  v_name_tr text := btrim(coalesce(p_name_tr, ''));
  v_dial text := nullif(btrim(coalesce(p_dial_code, '')), '');
  v_currency text := nullif(upper(btrim(coalesce(p_currency_code, ''))), '');
  v_lang text := lower(btrim(coalesce(p_suggested_language, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('localization.manage');

  if v_code !~ '^[A-Z]{2}$' or v_alpha3 !~ '^[A-Z]{3}$' then
    raise exception 'invalid_country_code';
  end if;
  if char_length(v_name_en) < 1 or char_length(v_name_en) > 120
     or char_length(v_name_tr) < 1 or char_length(v_name_tr) > 120 then
    raise exception 'invalid_country_name';
  end if;
  if v_dial is not null and v_dial !~ '^\+\d{1,9}$' then
    raise exception 'invalid_dial_code';
  end if;
  if v_currency is not null and v_currency !~ '^[A-Z]{3}$' then
    raise exception 'invalid_currency_code';
  end if;
  if not exists (select 1 from public.supported_languages where code = v_lang) then
    raise exception 'invalid_language';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select to_jsonb(c) into v_before from public.countries c where c.code = v_code;

  insert into public.countries (
    code, alpha3, name_en, name_tr, dial_code, currency_code, suggested_language, active
  )
  values (
    v_code, v_alpha3, v_name_en, v_name_tr, v_dial, v_currency, v_lang, coalesce(p_active, true)
  )
  on conflict (code) do update
  set alpha3 = excluded.alpha3,
      name_en = excluded.name_en,
      name_tr = excluded.name_tr,
      dial_code = excluded.dial_code,
      currency_code = excluded.currency_code,
      suggested_language = excluded.suggested_language,
      active = excluded.active
  returning to_jsonb(countries) into v_after;

  perform public.admin_log(
    case when v_before is null then 'country_created' else 'country_updated' end,
    'countries', v_code,
    v_before, v_after, v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_upsert_country(text, text, text, text, text, text, text, boolean, text) from public;
grant execute on function public.admin_upsert_country(text, text, text, text, text, text, text, boolean, text) to authenticated;

create or replace function public.admin_set_country_active(
  p_code text,
  p_active boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('localization.manage');
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select to_jsonb(c) into v_before from public.countries c where c.code = v_code;
  if v_before is null then
    raise exception 'country_not_found';
  end if;

  update public.countries
  set active = coalesce(p_active, true)
  where code = v_code
  returning to_jsonb(countries) into v_after;

  perform public.admin_log(
    'country_activation_changed', 'countries', v_code,
    v_before, v_after, v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_set_country_active(text, boolean, text) from public;
grant execute on function public.admin_set_country_active(text, boolean, text) to authenticated;

-- ---------------------------------------------------------------- dil yazma

create or replace function public.admin_update_language(
  p_code text,
  p_active boolean,
  p_rtl boolean,
  p_english_name text,
  p_native_name text,
  p_sort_order smallint,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_english text := btrim(coalesce(p_english_name, ''));
  v_native text := btrim(coalesce(p_native_name, ''));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_default text;
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('localization.manage');

  if v_code !~ '^[a-z]{2,3}$' then
    raise exception 'invalid_language';
  end if;
  if char_length(v_english) < 1 or char_length(v_english) > 80
     or char_length(v_native) < 1 or char_length(v_native) > 80 then
    raise exception 'invalid_language_name';
  end if;
  if p_sort_order is null or p_sort_order < 1 or p_sort_order > 1000 then
    raise exception 'invalid_sort_order';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select to_jsonb(l) into v_before from public.supported_languages l where l.code = v_code;
  if v_before is null then
    raise exception 'language_not_found';
  end if;

  if v_code = 'en' and not coalesce(p_active, true) then
    raise exception 'english_required';
  end if;

  select default_language into v_default from public.platform_settings where id = 1;
  if not coalesce(p_active, true) and v_default = v_code then
    raise exception 'language_is_default';
  end if;

  update public.supported_languages
  set active = coalesce(p_active, true),
      rtl = coalesce(p_rtl, false),
      english_name = v_english,
      native_name = v_native,
      sort_order = p_sort_order
  where code = v_code
  returning to_jsonb(supported_languages) into v_after;

  perform public.admin_log(
    'language_updated', 'supported_languages', v_code,
    v_before, v_after, v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_update_language(text, boolean, boolean, text, text, smallint, text) from public;
grant execute on function public.admin_update_language(text, boolean, boolean, text, text, smallint, text) to authenticated;

create or replace function public.admin_set_default_language(
  p_code text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before text;
  v_active boolean;
begin
  perform public.admin_require('localization.manage');

  select default_language into v_before from public.platform_settings where id = 1;
  select active into v_active from public.supported_languages where code = v_code;
  if v_active is null then
    raise exception 'language_not_found';
  end if;
  if not v_active then
    raise exception 'language_inactive';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if v_before = v_code then
    return jsonb_build_object('default_language', v_code);
  end if;

  update public.platform_settings
  set default_language = v_code
  where id = 1;

  perform public.admin_log(
    'default_language_changed', 'platform_settings', '1',
    jsonb_build_object('default_language', v_before),
    jsonb_build_object('default_language', v_code),
    v_reason
  );

  return jsonb_build_object('default_language', v_code);
end;
$$;

revoke all on function public.admin_set_default_language(text, text) from public;
grant execute on function public.admin_set_default_language(text, text) to authenticated;

commit;
