import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { mobileTools } from '@e2e-dev/mobile/tools';
import { chatgpt } from 'e2e/oauth/chatgpt';

const iphone = mobile({
  platform: 'ios',
  device: process.env.POST0_E2E_DEVICE,
});

export default {
  tests: 'tests/**/*.e2e.ts',
  targets: [
    {
      name: 'ios',
      engine: iphone,
      app: {
        bundleId: 'com.kittishane.post0',
        appPath:
          process.env.POST0_E2E_APP_PATH ??
          'apps/ios/build/e2e/Build/Products/Debug-iphonesimulator/Post0.app',
        environment: 'production',
      },
    },
  ],
  timeout: 300_000,
  assertionTimeout: 30_000,
  workers: 1,
  agents: {
    default: {
      model: chatgpt('gpt-6-luna'),
      tools: mobileTools(iphone),
      context:
        'Post0 is a native iOS app. Successful authentication returns to the Post0 composer, where the Connect account and Sign out buttons are visible.',
      system:
        'Act as a careful mobile authentication tester. Use only an account already available on the simulator. Never change account security settings or recovery information.',
    },
  },
} satisfies E2EConfig;
