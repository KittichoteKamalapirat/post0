import { test } from '@e2e-dev/mobile';
import { expect } from 'e2e';

type NativeProvider = {
  id: 'apple' | 'google';
  buttonTestId: string;
  instruction: string;
};

const providers: NativeProvider[] = [
  {
    id: 'google',
    buttonTestId: 'googleSignInButton',
    instruction:
      'Complete Google sign-in using an account already available in the presented Google flow. Approve the requested sign-in consent. Once the provider UI closes and Post0 is foreground, finish without judging the result; the test will verify the final screen.',
  },
  {
    id: 'apple',
    buttonTestId: 'appleSignInButton',
    instruction:
      'Complete Sign in with Apple using the Apple ID already configured on this simulator. Approve the requested sign-in consent. Once the provider UI closes and Post0 is foreground, finish without judging the result; the test will verify the final screen.',
  },
];

const liveAuthEnabled = process.env.POST0_E2E_LIVE_AUTH === '1';
const selectedProvider = (process.env.POST0_E2E_PROVIDER ?? 'google').toLowerCase();

for (const provider of providers) {
  test(
    `${provider.id} signs in and restores the Post0 session`,
    {
      platforms: ['ios'],
      requires: ['native-app'],
      tags: ['ios', 'live-auth', provider.id],
      video: 'retain-on-failure',
    },
    async ({ agent, app, device, screen }) => {
      test.skip(
        !liveAuthEnabled,
        'Set POST0_E2E_LIVE_AUTH=1 to run real provider authentication.'
      );
      test.skip(
        selectedProvider !== provider.id,
        `POST0_E2E_PROVIDER selected ${selectedProvider}.`
      );

      await device.installApp(undefined, { reinstall: true });
      await app.open();

      await agent.act(
        'Dismiss the Post0 connection error if it appears. Finish when the Publish your video sign-in screen is visible.',
        { timeout: 60_000, maxSteps: 4, maxModelCalls: 4 }
      );

      await expect(screen.getByTestId('signedOutTitle')).toBeVisible();
      await screen.getByTestId(provider.buttonTestId).tap();

      await agent.act(provider.instruction, {
        timeout: 240_000,
        maxSteps: 25,
        maxModelCalls: 25,
      });

      await expect(screen.getByTestId('connectAccountButton')).toBeVisible({
        timeout: 60_000,
      });
      await expect(screen.getByRole('button', 'Sign out')).toBeVisible();

      await app.restart();

      await expect(screen.getByTestId('connectAccountButton')).toBeVisible({
        timeout: 60_000,
      });
      await expect(screen.getByRole('button', 'Sign out')).toBeVisible();
    }
  );
}
