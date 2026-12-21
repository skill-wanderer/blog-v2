import type { APIRoute } from 'astro';
import { NEWSLETTER_API_URL, NEWSLETTER_SITE_KEY, TURNSTILE_SECRET_KEY } from 'astro:env/server';
import { addSubscriber } from '../../lib/newsletter';
import { verifyTurnstile } from '../../lib/turnstile';

export const prerender = false;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export const POST: APIRoute = async ({ request }) => {
  if (!NEWSLETTER_SITE_KEY) {
    console.error('Subscribe: NEWSLETTER_SITE_KEY is not set.');
    return json({ error: 'Subscriptions are temporarily unavailable. Please try again later.' }, 503);
  }

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';

  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return json({ error: 'Please enter a valid email address.' }, 400);
  }

  try {
    if (TURNSTILE_SECRET_KEY) {
      const { passed, errors } = await verifyTurnstile(TURNSTILE_SECRET_KEY, body.turnstileToken);

      if (!passed) {
        console.warn('Subscribe: Turnstile refused the token:', errors.join(', '));
        return json({ error: 'The security check failed. Please try again.' }, 403);
      }
    }

    // The subscriber goes on the list right away. No confirmation email.
    const outcome = await addSubscriber(NEWSLETTER_API_URL, NEWSLETTER_SITE_KEY, email);

    if (outcome === 'invalid_email') {
      return json({ error: 'Please enter a valid email address.' }, 400);
    }

    return outcome === 'already_subscribed'
      ? json({ message: 'You are already subscribed.', alreadySubscribed: true }, 200)
      : json({ message: 'Subscribed.', alreadySubscribed: false }, 201);
  } catch (error) {
    console.error('Subscribe: could not add the subscriber:', String(error));
    return json({ error: 'Something went wrong. Please try again later.' }, 502);
  }
};
