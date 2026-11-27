import { BeehiivProvider } from '@post0/nestjs-libraries/newsletter/providers/beehiiv.provider';
import { EmailEmptyProvider } from '@post0/nestjs-libraries/newsletter/providers/email-empty.provider';
import { ListmonkProvider } from '@post0/nestjs-libraries/newsletter/providers/listmonk.provider';

export const newsletterProviders = [
  new BeehiivProvider(),
  new ListmonkProvider(),
  new EmailEmptyProvider(),
];
