# Nexora site (Astro)

## Run it
    npm install
    npm run dev        # http://localhost:4321
    npm run build      # outputs /dist

## Add a roundup
Copy any file in `src/pages/roundups/`, rename it, edit the frontmatter. It appears on the home page automatically.

## Amazon India link format
    https://www.amazon.in/dp/<ASIN>?tag=<your-tag>-21
Put it in the product's `url:`. Products with an empty `url` show a greyed-out button.

## Deploy (free)
1. Push this folder to a GitHub repo.
2. vercel.com > Add New Project > import the repo. Defaults work.
3. Copy your `*.vercel.app` address into `site:` in `astro.config.mjs` and redeploy.

## Pinterest
Claim the site under Settings > Claimed accounts > HTML tag, paste the value into `PINTEREST_VERIFY` in `src/layouts/Base.astro`.

## Before you publish
- Replace every TODO (products, email on /about).
- Add Amazon's required line on /disclosure once you're approved.
