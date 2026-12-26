// Customer.io decides which onboarding email a person gets and when (for
// example "connect a channel" or "schedule your first post"); the emails go out
// through Resend, set up as Customer.io's custom SMTP server. Off unless
// CUSTOMERIO_SITE_ID and CUSTOMERIO_API_KEY are set.
//
// Like the newsletter and pixel calls, it never throws and never rejects: a
// Customer.io outage must not break a sign-up or a post, so callers fire it
// without awaiting.
export type CustomerIoSource = 'web' | 'ios';

type CustomerIoUser = {
  id: string;
  email?: string | null;
  createdAt?: Date;
  post0Guest?: boolean;
};

export class CustomerIoService {
  private static enabled() {
    return !!process.env.CUSTOMERIO_SITE_ID && !!process.env.CUSTOMERIO_API_KEY;
  }

  private static async send(
    path: string,
    method: 'PUT' | 'POST',
    body: object
  ) {
    if (!CustomerIoService.enabled()) {
      return;
    }

    const host =
      process.env.CUSTOMERIO_REGION === 'eu'
        ? 'https://track-eu.customer.io'
        : 'https://track.customer.io';
    const auth = Buffer.from(
      `${process.env.CUSTOMERIO_SITE_ID}:${process.env.CUSTOMERIO_API_KEY}`
    ).toString('base64');

    try {
      const response = await fetch(`${host}/api/v1/customers/${path}`, {
        method,
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        console.error(
          `Customer.io rejected ${method} ${path.split('/')[1] || 'identify'}:`,
          response.status,
          await response.text()
        );
      }
    } catch (err) {
      console.error('Customer.io request failed:', err);
    }
  }

  // Only people with a real email are sent, since Customer.io is here to email
  // them. iOS guests carry a placeholder address on the reserved .invalid
  // domain until they sign in.
  private static emailable(user?: CustomerIoUser): user is CustomerIoUser & {
    email: string;
  } {
    return (
      !!user?.id &&
      !user.post0Guest &&
      !!user.email?.includes('@') &&
      !user.email.toLowerCase().endsWith('.invalid')
    );
  }

  private static async identify(
    user: CustomerIoUser & { email: string },
    attributes: Record<string, unknown>
  ) {
    await CustomerIoService.send(encodeURIComponent(user.id), 'PUT', {
      email: user.email,
      ...(user.createdAt
        ? { created_at: Math.floor(new Date(user.createdAt).getTime() / 1000) }
        : {}),
      ...attributes,
    });
  }

  // Identifies the person first, so an account made before Customer.io was
  // set up gets a profile with its email instead of an empty one.
  static async track(
    user: CustomerIoUser | undefined,
    name: string,
    data: Record<string, unknown> = {},
    attributes: Record<string, unknown> = {}
  ) {
    if (!CustomerIoService.emailable(user)) {
      return;
    }
    await CustomerIoService.identify(user, attributes);
    await CustomerIoService.send(
      `${encodeURIComponent(user.id)}/events`,
      'POST',
      { name, data }
    );
  }
}
