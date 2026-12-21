import type { CapacitorConfig } from '@capacitor/cli';

const serverUrl =
  process.env.CAPACITOR_SERVER_URL || 'https://delivery-application-omega.vercel.app';
const isHttp = serverUrl.startsWith('http://');

const config: CapacitorConfig = {
  appId: 'com.noirdelivery.app',
  appName: 'Millet Delivary',
  webDir: 'capacitor-www',
  backgroundColor: '#FAF8F3',
  appendUserAgent: 'MilletDelivaryApp/2',
  server: {
    url: serverUrl,
    cleartext: isHttp,
  },
  android: {
    allowMixedContent: isHttp,
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      style: 'LIGHT',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
