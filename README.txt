WHYAPP SETUP
GitHub Pages sirf website host karta hai. Database, login aur push ke liye Supabase (free plan) use hota hai.

1. supabase.com par project banayein. SQL Editor mein supabase/setup.sql poora paste karke Run karein.
2. Kisi computer par:  npx web-push generate-vapid-keys   (public aur private key milegi)
3. Edge Functions > nayi function, naam "push", supabase/push-function.ts paste karke Deploy.
   Secrets add karein: VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT (mailto:aap@email.com)
4. config.js mein Project URL, publishable/anon key aur VAPID PUBLIC key dalein.
5. GitHub par repo banayein, is folder ki files upload karein. Settings > Pages > branch main > Save.
6. Supabase > Authentication > URL Configuration: Site URL aur Redirect URLs mein apna GitHub Pages link dalein.
7. Website kholein, account banayein, bell button dabayein. Doosre phone par doosra account bana kar test karein.

Google login: Authentication > Providers > Google on karein (Google Cloud OAuth client chahiye).
Email: Supabase ki built-in email bohat limited hai; zyada users ke liye apna SMTP lagayein.
Calls: kuch mobile networks par TURN server lazmi hai (metered.ca ya Cloudflare), config.js mein ice list mein dalein.
TURN password website mein sab ko nazar aata hai, is liye free/limited wala use karein.
