# MatchGPT — Déploiement rapide (sans Lovable)

Aucune ligne de commande nécessaire. Tout se fait dans le navigateur. ~15 minutes au total.

## 1. GitHub (3 min) — héberger le code
1. Va sur github.com, crée un compte si besoin, clique **New repository**
2. Nomme-le `matchgpt`, laisse "Public" ou "Private", clique **Create repository**
3. Clique **uploading an existing file**, glisse-dépose TOUS les fichiers de ce dossier
   (`index.html`, `package.json`, le dossier `api/`)
4. Clique **Commit changes**

## 2. Supabase (5 min) — base de données + auth
1. Va sur supabase.com → **Start your project** → connecte-toi avec GitHub
2. Crée un nouveau projet (choisis un mot de passe DB, garde-le de côté)
3. Une fois le projet prêt, va dans **SQL Editor** → **New query**
4. Colle tout le contenu de `supabase-schema.sql` → clique **Run**
5. Va dans **Project Settings → API**, note ces 3 valeurs (tu en auras besoin à l'étape 3) :
   - `Project URL` → ce sera `SUPABASE_URL`
   - `anon public key` → pour le frontend plus tard si besoin
   - `service_role key` → ce sera `SUPABASE_SERVICE_ROLE_KEY` (⚠️ secrète, ne jamais l'exposer côté client)

## 3. Vercel (5 min) — mise en ligne + fonction webhook
1. Va sur vercel.com → **Sign up** → connecte-toi avec GitHub
2. Clique **Add New → Project**, sélectionne ton repo `matchgpt`, clique **Import**
3. Avant de cliquer "Deploy", ouvre **Environment Variables** et ajoute :
   - `SUPABASE_URL` = ton Project URL Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` = ta service_role key Supabase
   - `WHOP_API_KEY` = depuis ton dashboard Whop → Developer → Company API Keys
   - `WHOP_WEBHOOK_SECRET` = depuis ton dashboard Whop → Developer → Webhooks (tu le récupères à l'étape 4)
4. Clique **Deploy**

Ton site est maintenant en ligne sur une URL `matchgpt-xxxx.vercel.app`.

## 4. Whop — connecter le webhook
1. Dans ton dashboard Whop → **Developer** → **Create Webhook**
2. URL à entrer : `https://TON-DOMAINE.vercel.app/api/whop-webhook`
3. Sélectionne les évènements : `membership.went_valid`, `membership.went_invalid`, `payment.succeeded`
4. Sauvegarde, copie le secret affiché
5. Retourne dans Vercel → Settings → Environment Variables → mets à jour `WHOP_WEBHOOK_SECRET` avec cette valeur
6. Redéploie (Vercel → Deployments → ⋯ → Redeploy) pour que la nouvelle variable soit prise en compte

## 5. Tester
1. Va sur ton lien Whop checkout, fais un paiement test
2. Vérifie dans Whop → Developer → Webhooks → logs que l'évènement est bien parti en 200
3. Vérifie dans Supabase → Table Editor → `profiles` que `is_premium` est passé à `true`

## Domaine personnalisé (optionnel)
Dans Vercel → Settings → Domains, ajoute ton propre nom de domaine si tu en as un — gratuit, juste à pointer ton DNS.

---
**Si une étape bloque** (erreur de signature, webhook qui n'arrive pas, etc.), copie le message d'erreur exact et montre-le à Claude — il pourra debugger précisément le fichier `api/whop-webhook.js`.
