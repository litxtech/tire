// Metro derleme ayarları.
//
// `inlineRequires`: modül içe aktarımları (import) ilk kullanıma kadar ertelenir.
// Uygulama açılışında yalnızca ilk ekranın gerçekten dokunduğu modüller çalışır;
// geri kalanı kullanıldığı anda yüklenir. Soğuk açılışı hızlandırır ve açılıştaki
// bellek/CPU tepesini düşürür (Expo'nun önerdiği ayar; Android ve iOS için ortak).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Expo'nun varsayılan dönüşüm seçeneklerini koruyup yalnızca inlineRequires'ı açarız.
const defaultGetTransformOptions = config.transformer.getTransformOptions;

config.transformer.getTransformOptions = async (entryPoints, options) => {
  const base = defaultGetTransformOptions
    ? await defaultGetTransformOptions(entryPoints, options)
    : {};
  return {
    ...base,
    transform: {
      ...(base.transform ?? {}),
      inlineRequires: true,
    },
  };
};

module.exports = config;
