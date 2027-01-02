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

// Windows'ta Watchman olmadan Metro her klasör için ayrı bir dosya izleyicisi açar.
// Projede node_modules altındaki yerel kaynak klasörleri (paket kökündeki
// android/, ios/, React/, ReactCommon, ReactAndroid; ayrıca .cxx/.gradle derleme
// artıkları) ve proje kökündeki native klasörler (android/, ios/) JS paketine
// girmez; yine de taranıp izlendiğinde binlerce gereksiz klasör/dosya eklenir.
// Bu da geliştirme sunucusunun dosya tanıtıcısı sınırına dayanmasına
// (`EMFILE: too many open files`) ve paket derlemesinin 500 dönmesine yol açar.
// Bu klasörleri Metro taramasından ve izleyicisinden çıkarıyoruz.
//
// DİKKAT: Yalnızca native kaynak kökleri engellenir. Paketlerin JS kaynakları
// içinde de `android/` veya `ios/` adlı alt klasörler olabilir (ör.
// react-native-screens/src/components/gamma/stack/header/android/...). Bu yüzden
// eşleşmeler paket köküne ve proje köküne sabitlenir; rastgele segment aranmaz.
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// escapeRegExp sonrası her ayırıcı iki ters bölü olur; iki biçimi de eşleştir.
const projectRoot = escapeRegExp(__dirname).replace(/\\\\/g, '[\\\\/]');

const nativeSourceDirs = [
  // node_modules/<paket>/{android,ios,...} ve node_modules/@kapsam/<paket>/{...}
  /[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+[\\/](?:android|ios|React|ReactCommon|ReactAndroid)(?:[\\/]|$)/,
  // Proje kökündeki native projeler: C:\tire\app\android, C:\tire\app\ios
  new RegExp(`^(?:${projectRoot}[\\\\/])?(?:android|ios)(?:[\\\\/]|$)`),
  // Yerel native modüller: modules/<modül>/{android,ios}
  /(?:^|[\\/])modules[\\/][^\\/]+[\\/](?:android|ios)(?:[\\/]|$)/,
  // Gradle/CMake derleme artıkları (her yerde)
  /[\\/]\.(?:cxx|gradle)(?:[\\/]|$)/,
];

config.resolver.blockList = [
  ...(Array.isArray(config.resolver.blockList)
    ? config.resolver.blockList
    : config.resolver.blockList
      ? [config.resolver.blockList]
      : []),
  ...nativeSourceDirs,
];

// Dönüştürme işçilerini sınırla: 16 çekirdekte varsayılan olarak 15 işçi açılıyor,
// bu da bellek ve eşzamanlı dosya açma sayısını (yine EMFILE riskini) şişiriyor.
config.maxWorkers = 4;

module.exports = config;
