# TableBook: restaurant table reservations

One codebase for **iOS (App Store)**, **Android (Google Play)** and the **web**. It's built with Expo / React Native, and Supabase is the backend.

## What it does

**Guests (mobile app)**
- Browse restaurants and search by name, cuisine or street.
- Open a restaurant and pick the number of guests, the day and the time.
- See the **floor plan** and **tap the table** they want. Free tables are green, taken tables are grey, and tables that are the wrong size are faded.
- See the **menu** with prices and tags (vegetarian, vegan, spicy, gluten-free).
- Send a booking request with their name, phone, an optional email and a note.
- Get a **push notification**, and a live update in "My bookings", when the restaurant answers.
- Accept or decline a new time the restaurant proposes, or cancel their booking.

**Restaurants (email, no app needed)**
- They get an email in Gmail with the booking details and **three buttons: ✓ Confirm, ↻ Propose another time, ✕ Cancel**.
- Confirm and Cancel each take **one click**. "Propose another time" opens a small page where they pick a new time.
- They get an email when a guest cancels, or accepts/declines a proposed time.

**Safety built in**
- Double-booking is impossible: Postgres itself rejects overlapping bookings on the same table (`no_double_booking` constraint).
- Guests can only read their own bookings (Row Level Security). The restaurant's email address is never exposed to the app.
- Email buttons carry a random secret. Only its hash is stored. The action runs from JavaScript on the page, so email virus scanners that "pre-click" links can't confirm or cancel anything.
- A guest can have at most 3 open bookings, and all times are validated against opening hours in the restaurant's own time zone.

```
 Guest app ──(create-reservation)──► Supabase Edge Function ──► Postgres (reservations)
     ▲                                     │
     │ realtime + push                     └──► Email to restaurant (Gmail SMTP or Resend)
     │                                                │ buttons
     └──── Edge Function (restaurant-action) ◄── /r/<secret> page (web build of this app)
```

## Project layout

```
src/app/                      screens (Expo Router)
  (tabs)/index.tsx            restaurant list
  (tabs)/bookings.tsx         my bookings (live status, accept/decline new time, cancel)
  restaurant/[id].tsx         book a table (guests, day, time, floor map) + menu
  book.tsx                    guest details form
  r/[token].tsx               restaurant's one-click page (opened from the email)
src/components/FloorMap.tsx   interactive SVG floor plan
src/lib/api.ts                backend calls; includes a full in-memory DEMO backend
src/lib/time.ts               opening hours, slots and time zones (copied in supabase/functions/_shared)
supabase/migrations/          database schema, security rules, double-booking constraint
supabase/seed.sql             3 sample restaurants with floor plans and menus
supabase/functions/           create-reservation, restaurant-action, guest-action
scripts/build-demo-data.mjs   edit sample restaurants here → regenerates seed.sql + demo data
```

---

## 1. Try it now (demo mode, no backend)

```bash
npm install
npx expo start          # scan the QR code with the Expo Go app, or press w for web
```

Without a `.env` file the app runs on built-in sample data. In **My bookings**, each demo booking has "Demo: be the restaurant" buttons. These open the exact page the restaurant reaches from its email, so you can test confirming, proposing a new time and cancelling.

## 2. Go live

### 2.1 Supabase (free tier is enough to start)
1. Create a project at supabase.com.
2. **Authentication → Sign In / Providers → turn on "Allow anonymous sign-ins".** Guests book without registering, and their bookings stay linked to the phone.
3. Install the CLI and push the database:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push                       # creates the tables
   ```
4. Load the sample restaurants (optional): paste `supabase/seed.sql` into **SQL Editor**, but first replace `restaurant.owner@gmail.com` with the real Gmail address.

### 2.2 Email to the restaurant
Pick **one** option:

- **A. Gmail** (simplest). Use a Gmail account for the app, e.g. `tablebook.notifications@gmail.com`. Turn on 2-Step Verification, then create an **App password** under Google Account → Security → App passwords.
  ```bash
  npx supabase secrets set GMAIL_USER=tablebook.notifications@gmail.com GMAIL_APP_PASSWORD="abcd efgh ijkl mnop"
  ```
  Gmail sends via port 465 (Supabase blocks ports 25 and 587). Gmail caps sending at about 500 emails a day, which is fine for a start.
- **B. Resend** (better deliverability, own domain). Create an API key at resend.com and verify your domain.
  ```bash
  npx supabase secrets set RESEND_API_KEY=re_xxx MAIL_FROM="TableBook <bookings@yourdomain.com>"
  ```

The *receiver* is always each restaurant's `notify_email`, which can be any Gmail address.

### 2.3 Host the restaurant's one-click page
The email buttons link to `https://<your-site>/r/<secret>`. That page is the web build of this same app:
```bash
cp .env.example .env      # fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (Project Settings → API)
npx expo export -p web    # outputs dist/
npx eas-cli@latest deploy --prod      # EAS Hosting (or upload dist/ to Netlify/Vercel with an SPA fallback to index.html)
npx supabase secrets set PUBLIC_APP_URL=https://<your-site>
```

### 2.4 Deploy the server functions
```bash
npx supabase functions deploy create-reservation
npx supabase functions deploy guest-action
npx supabase functions deploy restaurant-action --no-verify-jwt
```

Now make a booking in the app and check the restaurant's Gmail.

## 3. Publish to Google Play and the App Store

You need:
- **Apple Developer Program**: $99/year. Needs a Mac only if you build locally; EAS builds in the cloud.
- **Google Play Console**: $25 one-time. **New personal accounts must run a closed test with at least 12 testers for 14 days in a row** before they can publish to production. Organization accounts (with a D-U-N-S number) are exempt.
- A **privacy policy URL** (both stores require one, because the app collects a name and phone number).

Steps:
1. In `app.json`, change `com.yourcompany.tablebook` (iOS `bundleIdentifier` and Android `package`) to your own ID, e.g. `com.mihailo.tablebook`. This can't be changed after the first store upload.
2. Replace the icons in `assets/` (1024×1024 icon, Android adaptive icon layers).
3. Link the project to Expo. This also sets the `projectId` that push notifications need:
   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest init
   ```
4. Add the Supabase URL and anon key as EAS environment variables (production):
   ```bash
   npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value https://xxx.supabase.co --visibility plaintext
   npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value eyJ... --visibility plaintext
   ```
5. Build both apps in the cloud. EAS creates the signing keys and certificates for you:
   ```bash
   npx eas-cli@latest build --platform all --profile production
   ```
6. Submit:
   ```bash
   npx eas-cli@latest submit --platform ios       # goes to TestFlight / App Store Connect
   npx eas-cli@latest submit --platform android   # goes to the Play "internal" track (see eas.json)
   ```
7. Fill in the store listings (screenshots, description, privacy questions), then submit for review.

**Push notifications on Android** also need Firebase credentials. Create a Firebase project, add the Android app and upload the FCM V1 service-account key with `npx eas-cli@latest credentials`. iOS push keys are created automatically by EAS. Test push on a real device with a development or production build; Expo Go is not enough.

Later updates that only change JavaScript can be shipped without store review: `npx eas-cli@latest update`.

## 4. Adding a real restaurant

Use the Supabase Table Editor, or add it to `scripts/build-demo-data.mjs` and run `node scripts/build-demo-data.mjs`.
- `restaurants`: name, address, phone, **notify_email** (their Gmail), opening hours, closed weekdays (0 = Sunday), `booking_minutes` (how long a table is held).
- `restaurant_tables`: one row per table. The floor is a **1000 × 700 grid**: `x, y` is the top-left corner and `w, h` the size. `shape` is `rect` or `round`.
- `floor_decor` (JSON on the restaurant): bar, kitchen, windows, entrance, terrace and so on, drawn under the tables.
- `menu_categories` and `menu_items`: name, description, price and tags.

## 5. Known limits and next steps
- Restaurants set up their floor plan and menu in the database. A drag-and-drop **floor editor / restaurant dashboard** is the natural next feature.
- Guests are anonymous per device. If they reinstall the app, they lose their booking list (the bookings themselves stay valid). Adding sign-in with Apple/Google would fix this.
- A proposed new time is not reserved until the guest accepts it. If someone else takes it first, the guest is told to book again.
- Ideas: SMS confirmations, reminder push 2 hours before, a no-show flag, photos on the restaurant cards and a map view of restaurants.
