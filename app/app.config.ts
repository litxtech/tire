import type { ExpoConfig } from 'expo/config';
import appJson from './app.json';

const IOS_CLIENT_SUFFIX = '.apps.googleusercontent.com';
const GOOGLE_PLUGIN = '@react-native-google-signin/google-signin';

/**
 * iOS Google Sign-In callback scheme is derived from the iOS OAuth client ID.
 * Keeping it out of app.json avoids shipping a placeholder scheme that would
 * make the native module fail at runtime.
 */
function googleIosUrlScheme(clientId: string | undefined): string | null {
  const value = clientId?.trim();
  if (!value) return null;
  if (value.startsWith('com.googleusercontent.apps.')) return value;
  return `com.googleusercontent.apps.${value.replace(IOS_CLIENT_SUFFIX, '')}`;
}

export default function appConfig(): ExpoConfig {
  const config = appJson.expo as ExpoConfig;
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const scheme = googleIosUrlScheme(iosClientId);
  if (!scheme) return config;

  const infoPlist = { ...(config.ios?.infoPlist ?? {}) } as Record<string, unknown>;
  const current = Array.isArray(infoPlist.CFBundleURLTypes)
    ? (infoPlist.CFBundleURLTypes as Record<string, unknown>[])
    : [];
  const alreadyPresent = current.some((entry) => {
    const schemes = entry.CFBundleURLSchemes;
    return Array.isArray(schemes) && schemes.includes(scheme);
  });

  const plugins = [...(config.plugins ?? [])];
  const pluginIndex = plugins.findIndex(
    (entry) => entry === GOOGLE_PLUGIN || (Array.isArray(entry) && entry[0] === GOOGLE_PLUGIN)
  );
  const configuredPlugin: [string, { iosUrlScheme: string }] = [
    GOOGLE_PLUGIN,
    { iosUrlScheme: scheme },
  ];
  if (pluginIndex >= 0) plugins[pluginIndex] = configuredPlugin;
  else plugins.push(configuredPlugin);

  return {
    ...config,
    plugins,
    ios: {
      ...config.ios,
      infoPlist: {
        ...infoPlist,
        CFBundleURLTypes: alreadyPresent
          ? current
          : [...current, { CFBundleURLSchemes: [scheme] }],
      },
    },
  };
}
