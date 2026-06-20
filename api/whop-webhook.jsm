// /api/whop-webhook.js
// Route publique appelée par Whop à chaque évènement d'abonnement.
// Déployée automatiquement par Vercel car elle est dans /api.

import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY // clé "service_role", PAS la clé publique
);

// Vercel doit recevoir le corps brut (non parsé) pour vérifier la signature
export const config = { api: { bodyParser: false } };

function getRawBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

// Vérification de signature selon la spec "Standard Webhooks" (utilisée par Whop)
function verifySignature(rawBody, headers, secret) {
  const id = headers["webhook-id"];
  const timestamp = headers["webhook-timestamp"];
  const signatureHeader = headers["webhook-signature"];
  if (!id || !timestamp || !signatureHeader) return false;

  // Le secret Whop est généralement préfixé par "whsec_" — on le retire avant de décoder
  const secretKey = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signedContent = `${id}.${timestamp}.${rawBody}`;
  const expected = crypto.createHmac("sha256", secretKey).update(signedContent).digest("base64");

  // Le header peut contenir plusieurs signatures séparées par des espaces ("v1,xxx v1,yyy")
  return signatureHeader
    .split(" ")
    .some((part) => part.split(",")[1] === expected);
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  const rawBody = await getRawBody(req);

  const isValid = verifySignature(rawBody, req.headers, process.env.WHOP_WEBHOOK_SECRET);
  if (!isValid) {
    console.error("Signature webhook invalide");
    return res.status(400).send("Invalid signature");
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return res.status(400).send("Invalid JSON");
  }

  const { action, data } = event; // ex: action = "membership_activated"
  const whopUserId = data?.metadata?.user_id || data?.user_id;

  if (!whopUserId) {
    console.error("Pas de user_id trouvé dans l'évènement", event);
    return res.status(200).json({ received: true, skipped: "no user_id" });
  }

  // Évènements qui activent l'accès premium (Whop utilise le format underscore,
  // on garde aussi l'ancien format avec point au cas où il varie selon l'API)
  const ACTIVATE_EVENTS = ["membership_activated", "membership.went_valid", "invoice_paid", "payment.succeeded"];
  const DEACTIVATE_EVENTS = ["membership_deactivated", "membership.went_invalid"];

  try {
    if (ACTIVATE_EVENTS.includes(action)) {
      await supabase.from("subscriptions").upsert(
        {
          whop_user_id: whopUserId,
          whop_membership_id: data.id,
          status: "active",
          plan: data.plan_id || data.plan || "unknown",
          current_period_end: data.renewal_period_end
            ? new Date(data.renewal_period_end * 1000).toISOString()
            : null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "whop_membership_id" }
      );

      await supabase.from("profiles").update({ is_premium: true }).eq("whop_user_id", whopUserId);
    }

    if (DEACTIVATE_EVENTS.includes(action)) {
      await supabase
        .from("subscriptions")
        .update({ status: "inactive", updated_at: new Date().toISOString() })
        .eq("whop_membership_id", data.id);

      await supabase.from("profiles").update({ is_premium: false }).eq("whop_user_id", whopUserId);
    }

    return res.status(200).json({ received: true });
  } catch (err) {
    console.error("Erreur traitement webhook", err);
    return res.status(500).send("Internal error");
  }
}
