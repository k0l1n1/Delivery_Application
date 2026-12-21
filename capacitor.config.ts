import type { CapacitorConfig } from '@capacitor/cli';

const serverUrl =
  process.env.CAPACITOR_SERVER_URL || 'https://delivery-application-omega.vercel.app';
const isHttp = serverUrl.startsWith('http://');

const config: CapacitorConfig = {
  appId: 'com.noirdelivery.app',
  appName: 'Millet Delivary',
  webDir: 'capacitor-www',
  server: {
    url: serverUrl,
    cleartext: isHttp,
  },
  android: {
    allowMixedContent: isHttp,
  },
};

export default config;
