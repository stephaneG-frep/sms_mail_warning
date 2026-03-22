// ============================================================
//  Fraud / Spam Detector  —  pattern-based heuristic engine
// ============================================================

const FRAUD_PATTERNS = [
  // ── Phishing & credential theft ──────────────────────────
  { pattern: /vérif(ie|ication|iez)\s+(votre\s+)?(compte|identité|coordonnées)/i, score: 30, category: 'phishing', label: 'Vérification de compte suspecte' },
  { pattern: /cliqu(ez|er)\s+(ici|sur\s+ce\s+lien)/i, score: 20, category: 'phishing', label: 'Incitation à cliquer sur un lien' },
  { pattern: /votre\s+compte\s+(a\s+été\s+)?(suspendu|bloqué|désactivé|compromis)/i, score: 35, category: 'phishing', label: 'Menace de suspension de compte' },
  { pattern: /confirm(ez|er)\s+(votre\s+)?(mot\s+de\s+passe|identité|informations)/i, score: 30, category: 'phishing', label: 'Confirmation de données personnelles' },
  { pattern: /connect(ez|er)\s+-vous\s+(immédiatement|maintenant|urgent)/i, score: 25, category: 'phishing', label: 'Connexion urgente demandée' },

  // ── Financial scams ──────────────────────────────────────
  { pattern: /gagn(é|ez|er)\s+\d+[\s]*(€|EUR|dollars?|\$)/i, score: 35, category: 'scam', label: 'Gain d\'argent suspect' },
  { pattern: /prim(e|es?)\s+(de\s+)?\d+[\s]*(€|EUR|\$)/i, score: 30, category: 'scam', label: 'Prime en argent' },
  { pattern: /(héritage|succession|fortune)\s+(de\s+)?\d+/i, score: 40, category: 'scam', label: 'Arnaque à l\'héritage' },
  { pattern: /vir(ement|er)\s+(urgent|immédiat|rapide)/i, score: 30, category: 'fraud', label: 'Virement urgent suspect' },
  { pattern: /invest(issez|ir|issement)\s+(et\s+)?multipli(ez|er)/i, score: 35, category: 'scam', label: 'Investissement miraculeux' },
  { pattern: /crédit\s+(instantané|immédiat|sans\s+vérification)/i, score: 30, category: 'scam', label: 'Crédit sans vérification' },
  { pattern: /(bitcoin|crypto|nft)\s+(gratuit|offert|cadeau)/i, score: 35, category: 'scam', label: 'Crypto gratuite suspecte' },

  // ── Lottery / prize scams ────────────────────────────────
  { pattern: /lot(erie|o)\s+(international|mondial|africain|espagnol)/i, score: 45, category: 'lottery', label: 'Loterie frauduleuse' },
  { pattern: /vous\s+(avez\s+)?(été\s+)?(sélectionné|choisi|désigné)\s+(gagnant|comme)/i, score: 40, category: 'lottery', label: 'Sélection de gagnant fictive' },
  { pattern: /récupér(ez|er)\s+votre\s+(lot|gain|prix|récompense)/i, score: 35, category: 'lottery', label: 'Récupération de lot suspect' },
  { pattern: /num(éro)?\s+gagnant/i, score: 30, category: 'lottery', label: 'Numéro gagnant' },

  // ── Urgency & pressure tactics ───────────────────────────
  { pattern: /offre\s+(expire|valable|limitée)\s+(dans\s+)?\d+\s*(h|heures?|minutes?)/i, score: 20, category: 'pressure', label: 'Offre à durée limitée' },
  { pattern: /act(ion|ez)\s+(immédiatement|maintenant|de\s+suite|rapidement)/i, score: 15, category: 'pressure', label: 'Pression à agir vite' },
  { pattern: /derni(ère|er)\s+(chance|avertissement|rappel)/i, score: 20, category: 'pressure', label: 'Dernière chance suspecte' },
  { pattern: /urgent[e]?\s*[!:]/i, score: 15, category: 'pressure', label: 'Message urgent' },
  { pattern: /ne\s+(pas\s+)?ignor(ez|er)\s+ce/i, score: 20, category: 'pressure', label: 'Injonction de ne pas ignorer' },

  // ── Suspicious requests ──────────────────────────────────
  { pattern: /envoy(ez|er)\s+(votre\s+)?(carte\s+d'identité|passeport|CNI|RIB|IBAN)/i, score: 45, category: 'identity', label: 'Demande de document d\'identité' },
  { pattern: /communiqu(ez|er)\s+(votre\s+)?(code|pin|mot\s+de\s+passe)/i, score: 50, category: 'identity', label: 'Demande de code / mot de passe' },
  { pattern: /num(éro)?\s+(de\s+)?(carte|bancaire|crédit|débit)\s*:/i, score: 45, category: 'identity', label: 'Demande de numéro de carte' },
  { pattern: /num(éro)?\s+de\s+sécurité\s+sociale/i, score: 45, category: 'identity', label: 'Demande de numéro de SS' },
  { pattern: /frais\s+(de\s+)?(dossier|livraison|traitement|déblocage)/i, score: 30, category: 'fraud', label: 'Frais suspects à payer' },

  // ── Suspicious links ─────────────────────────────────────
  { pattern: /https?:\/\/[^\s]{0,15}\.(tk|ml|ga|cf|gq|xyz|top|click|link)/i, score: 35, category: 'link', label: 'Domaine suspect' },
  { pattern: /bit\.ly|tinyurl|t\.co|goo\.gl|short\.link/i, score: 15, category: 'link', label: 'Lien raccourci' },
  { pattern: /http:\/\//i, score: 10, category: 'link', label: 'Lien non sécurisé (HTTP)' },

  // ── Impersonation ────────────────────────────────────────
  { pattern: /(ameli|caf|impôts?|dgfip|urssaf|cpam)\s*(\.fr)?/i, score: 20, category: 'impersonation', label: 'Possible usurpation d\'organisme officiel' },
  { pattern: /(microsoft|apple|google|amazon|netflix|paypal)\s*(support|sécurité|service)/i, score: 25, category: 'impersonation', label: 'Possible usurpation d\'entreprise connue' },
  { pattern: /polic(e|ier)|gendarmerie|tribunal|justice/i, score: 25, category: 'impersonation', label: 'Possible usurpation des forces de l\'ordre' },

  // ── Spam indicators ──────────────────────────────────────
  { pattern: /désabonn(ez|er)-vous/i, score: 5, category: 'spam', label: 'Lien de désabonnement' },
  { pattern: /promotio(n|nnel)?\s+(exclusive|spéciale)/i, score: 10, category: 'spam', label: 'Promotion agressive' },
  { pattern: /\b(gratuit|free)\b.{0,20}\b(maintenant|now|cliqu)/i, score: 15, category: 'spam', label: 'Offre gratuite suspecte' },
];

const CATEGORY_LABELS = {
  phishing: 'Phishing',
  scam: 'Arnaque',
  fraud: 'Fraude',
  lottery: 'Loterie frauduleuse',
  pressure: 'Pression psychologique',
  identity: 'Vol d\'identité',
  link: 'Lien suspect',
  impersonation: 'Usurpation d\'identité',
  spam: 'Spam',
};

const CATEGORY_ICONS = {
  phishing: 'fish',
  scam: 'alert-circle',
  fraud: 'shield-alert',
  lottery: 'ticket',
  pressure: 'clock-alert',
  identity: 'account-lock',
  link: 'link-variant-off',
  impersonation: 'incognito',
  spam: 'email-remove',
};

// ── Main analysis function ────────────────────────────────
export function analyzeText(text) {
  if (!text || text.trim().length === 0) {
    return { error: 'Texte vide' };
  }

  const findings = [];
  let totalScore = 0;

  for (const rule of FRAUD_PATTERNS) {
    if (rule.pattern.test(text)) {
      totalScore += rule.score;
      findings.push({
        label: rule.label,
        category: rule.category,
        categoryLabel: CATEGORY_LABELS[rule.category] || rule.category,
        icon: CATEGORY_ICONS[rule.category] || 'alert',
        score: rule.score,
      });
    }
  }

  // Bonus: many exclamation marks / caps
  const capsRatio = (text.match(/[A-ZÀÂÉÈÊËÎÏÔÙÛÜÇ]/g) || []).length / text.length;
  if (capsRatio > 0.3) { totalScore += 10; }

  const exclamCount = (text.match(/!/g) || []).length;
  if (exclamCount >= 3) { totalScore += 10; }

  // Clamp score
  totalScore = Math.min(totalScore, 100);

  // Risk level
  let riskLevel, riskLabel, riskColor;
  if (totalScore >= 60) {
    riskLevel = 'high';
    riskLabel = 'Danger élevé';
    riskColor = '#C75B5B';
  } else if (totalScore >= 30) {
    riskLevel = 'medium';
    riskLabel = 'Risque modéré';
    riskColor = '#D4956A';
  } else if (totalScore >= 10) {
    riskLevel = 'low';
    riskLabel = 'Risque faible';
    riskColor = '#D4C06A';
  } else {
    riskLevel = 'safe';
    riskLabel = 'Probablement sûr';
    riskColor = '#6BAF92';
  }

  // Category breakdown (deduplicated)
  const categories = [...new Set(findings.map(f => f.category))].map(cat => ({
    key: cat,
    label: CATEGORY_LABELS[cat] || cat,
    icon: CATEGORY_ICONS[cat] || 'alert',
    count: findings.filter(f => f.category === cat).length,
  }));

  return {
    score: totalScore,
    riskLevel,
    riskLabel,
    riskColor,
    findings,
    categories,
    totalFindings: findings.length,
    analyzedAt: new Date().toISOString(),
  };
}

// ── Email-specific wrapper ────────────────────────────────
export function analyzeEmail({ subject = '', body = '', sender = '' }) {
  const combined = `${sender} ${subject} ${body}`;
  const result = analyzeText(combined);

  // Extra sender checks
  const extraFindings = [];
  if (sender) {
    if (/noreply.*@(?![\w-]+\.(com|fr|org|net|gov))/i.test(sender)) {
      extraFindings.push({ label: 'Expéditeur no-reply suspect', category: 'phishing', categoryLabel: 'Phishing', icon: 'email-alert', score: 15 });
      result.score = Math.min(result.score + 15, 100);
    }
    if (/@\d{3,}/.test(sender)) {
      extraFindings.push({ label: 'Adresse email avec chiffres suspects', category: 'phishing', categoryLabel: 'Phishing', icon: 'email-alert', score: 10 });
      result.score = Math.min(result.score + 10, 100);
    }
  }

  result.findings = [...result.findings, ...extraFindings];
  return result;
}
