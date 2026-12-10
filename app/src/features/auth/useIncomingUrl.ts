import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';

/** Uygulamayı açan / uygulama açıkken gelen derin bağlantı URL'si. */
export function useIncomingUrl(): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Linking.getInitialURL()
      .then((initial) => {
        if (active && initial) setUrl(initial);
      })
      .catch(() => undefined);

    const subscription = Linking.addEventListener('url', (event) => {
      setUrl(event.url);
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return url;
}
