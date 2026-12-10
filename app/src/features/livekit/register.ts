import { Platform } from 'react-native';
import { registerGlobals } from '@livekit/react-native';

// LiveKit istemcisi WebRTC global'lerine bağlanmadan önce bir kez çağrılmalı.
if (Platform.OS !== 'web') {
  registerGlobals();
}
