/**
 * Native clients authenticate this route with the shared first-party cookie
 * store. Tokens must not be placed in the URL. Inject __PROVIDER_INIT__ before
 * document load, then call __getProviderPreviewValues__,
 * __validateProviderPreview__, or __getProviderMaxCharacters__ after the
 * bridge mounts.
 */
import { InBridge } from '@gitroom/frontend/app/(provider)/provider/[p]/in-bridge';

export default async function Page({
  params,
}: {
  params: Promise<{ p: string }>;
}) {
  const { p } = await params;
  return <InBridge provider={p} />;
}
