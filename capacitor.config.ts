import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'in.priyaagency.courierdesk',
  appName: 'Priya Agency',
  webDir: 'dist/frontend/browser',
  android: { allowMixedContent: true },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;

