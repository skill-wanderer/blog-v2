// @ts-check
import { defineConfig, envField } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import rehypeExternalLinks from 'rehype-external-links';
import cloudflare from '@astrojs/cloudflare';

// https://astro.build/config
export default defineConfig({
  site: 'https://wanderings.skill-wanderer.com',
  output: 'server',
  adapter: cloudflare({
    imageService: 'compile',
    platformProxy: { enabled: true },
  }),
  env: {
    // Newsletter. The two keys are Worker secrets: `access: 'secret'` makes the
    // worker read them when it runs, so they are never part of the build.
    // Optional: without the site key, /api/subscribe answers 503; without
    // TURNSTILE_SECRET_KEY, the form's bot check is off.
    // See docs/newsletter-subscription.md.
    schema: {
      NEWSLETTER_API_URL: envField.string({ context: 'server', access: 'public', default: 'https://newsletter.skill-wanderer.com' }),
      NEWSLETTER_SITE_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      TURNSTILE_SECRET_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
  markdown: {
    rehypePlugins: [
      [rehypeExternalLinks, { target: '_blank', rel: ['noopener', 'noreferrer'] }]
    ]
  },
  integrations: [
    tailwind(), 
    mdx(),
    sitemap({
      changefreq: 'weekly',
      priority: 0.7,
      lastmod: new Date(),
      filter: (page) => !page.includes('/draft/')
    })
  ],
  image: {
    // Enable additional image optimizations
    service: {
      entrypoint: 'astro/assets/services/sharp'
    }
  }
});
