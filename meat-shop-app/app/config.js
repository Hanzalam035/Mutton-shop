/*
 * Build-time cloud configuration.
 *
 * `android/build.sh` overwrites this file inside the APK assets when the
 * SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY build variables are present.
 * Only the *publishable* key is ever placed here — it is public by design and
 * every row is still protected by RLS on the server.
 *
 * Committed value is null: the APK then runs fully offline.
 */
window.GULZAR_SUPABASE = null;
