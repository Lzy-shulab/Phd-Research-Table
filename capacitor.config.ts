import type { CapacitorConfig } from '@capacitor/cli'
const config: CapacitorConfig = {
  appId: 'local.phd.researchnotes', appName: '科研便签', webDir: 'out-mobile',
  android: { path: 'mobile/android', backgroundColor: '#ffffff', allowMixedContent: false },
  server: { androidScheme: 'https' }
}
export default config
