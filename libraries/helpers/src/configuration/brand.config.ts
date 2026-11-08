export const CUSTOMER_BRAND_NAME = 'Post0';
export const CUSTOMER_BRAND_DOMAIN = 'post0.ai';
export const CUSTOMER_BRAND_URL = `https://${CUSTOMER_BRAND_DOMAIN}`;
// Legal name of the operator of this service. Must match the name on the
// business-verification document submitted to Meta / Google / Stripe exactly
// (character-for-character, including capitalization).
export const CUSTOMER_LEGAL_NAME =
  'กิตติโชติ กมลาภิรัตน์ (Kittichote Kamalapirat)';
export const CUSTOMER_CONTACT_EMAIL = 'hello@post0.ai';
export const CUSTOMER_LEGAL_LOCATION = 'Thailand';

export const brandedTitle = (title: string) =>
  `${CUSTOMER_BRAND_NAME} ${title}`;
