import type { IntegrationContextType } from '@gitroom/frontend/components/launches/helpers/use.integration';

export type ProviderPreviewMedia = {
  path: string;
  thumbnail?: string;
};

export const mapProviderPreviewPosts = (
  posts: Array<Array<ProviderPreviewMedia>> = [],
): IntegrationContextType['value'] =>
  posts.map((media, postIndex) => ({
    content: '',
    image: media.map(({ path }, mediaIndex) => ({
      path,
      id: `provider-preview-${postIndex}-${mediaIndex}`,
    })),
  }));
