// ============================================================
//  AI Analyzer — Multi-provider (OpenAI, Mistral, Claude, Perplexity, Gemini, Grok)
// ============================================================
import AsyncStorage from '@react-native-async-storage/async-storage';

export const PROVIDER_STORAGE = '@guardmsg_ai_provider';
const KEY_PREFIX = '@guardmsg_apikey_';

// ── Provider definitions ───────────────────────────────────────────────────────
export const PROVIDERS = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    model: 'gpt-4o',
    modelLabel: 'GPT-4o',
    placeholder: 'sk-…',
    color: '#10A37F',
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral',
    model: 'mistral-large-latest',
    modelLabel: 'Mistral Large',
    placeholder: 'Clé Mistral…',
    color: '#FF7000',
  },
  claude: {
    id: 'claude',
    name: 'Claude',
    model: 'claude-sonnet-4-6',
    modelLabel: 'Claude Sonnet 4.6',
    placeholder: 'sk-ant-…',
    color: '#CC785C',
  },
  perplexity: {
    id: 'perplexity',
    name: 'Perplexity',
    model: 'llama-3.1-sonar-large-128k-online',
    modelLabel: 'Sonar Large (online)',
    placeholder: 'pplx-…',
    color: '#22B4FD',
  },
  gemini: {
    id: 'gemini',
    name: 'Gemini',
    model: 'gemini-2.0-flash',
    modelLabel: 'Gemini 2.0 Flash',
    placeholder: 'AIza…',
    color: '#4285F4',
  },
  grok: {
    id: 'grok',
    name: 'Grok',
    model: 'grok-3',
    modelLabel: 'Grok 3',
    placeholder: 'xai-…',
    color: '#1DA1F2',
  },
};

// ── Storage helpers ────────────────────────────────────────────────────────────
export async function getSelectedProvider() {
  return (await AsyncStorage.getItem(PROVIDER_STORAGE)) || 'openai';
}

export async function saveSelectedProvider(providerId) {
  await AsyncStorage.setItem(PROVIDER_STORAGE, providerId);
}

export async function getApiKey(providerId) {
  const id = providerId || (await getSelectedProvider());
  return await AsyncStorage.getItem(KEY_PREFIX + id);
}

export async function saveApiKey(key, providerId) {
  const id = providerId || (await getSelectedProvider());
  await AsyncStorage.setItem(KEY_PREFIX + id, key.trim());
}

export async function removeApiKey(providerId) {
  const id = providerId || (await getSelectedProvider());
  await AsyncStorage.removeItem(KEY_PREFIX + id);
}

// ── API call helpers ───────────────────────────────────────────────────────────
async function callOpenAI(apiKey, model, systemPrompt, userContent) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userContent }],
    }),
  });
  return { res, getText: async (data) => data.choices?.[0]?.message?.content };
}

async function callMistral(apiKey, model, systemPrompt, userContent) {
  const res = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userContent }],
    }),
  });
  return { res, getText: async (data) => data.choices?.[0]?.message?.content };
}

async function callClaude(apiKey, model, systemPrompt, userContent) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: 'user', content: userContent }],
    }),
  });
  return { res, getText: async (data) => data.content?.[0]?.text };
}

async function callPerplexity(apiKey, model, systemPrompt, userContent) {
  const res = await fetch('https://api.perplexity.ai/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userContent }],
    }),
  });
  return { res, getText: async (data) => data.choices?.[0]?.message?.content };
}

async function callGemini(apiKey, model, systemPrompt, userContent) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userContent }] }],
        generationConfig: { maxOutputTokens: 1024 },
      }),
    }
  );
  return { res, getText: async (data) => data.candidates?.[0]?.content?.parts?.[0]?.text };
}

async function callGrok(apiKey, model, systemPrompt, userContent) {
  const res = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userContent }],
    }),
  });
  return { res, getText: async (data) => data.choices?.[0]?.message?.content };
}

function getErrorTitle(status) {
  if (status === 401) return 'Clé invalide';
  if (status === 429) return 'Quota dépassé';
  if (status === 403) return 'Accès refusé';
  return 'Erreur API';
}

// ── Main AI analysis ───────────────────────────────────────────────────────────
export async function analyzeWithAI(text, type = 'sms', ctx = {}) {
  const providerId = await getSelectedProvider();
  const provider = PROVIDERS[providerId];
  const apiKey = await getApiKey(providerId);

  if (!apiKey) {
    throw new Error(`Clé API ${provider.name} non configurée. Allez dans Paramètres IA pour ajouter votre clé.`);
  }

  const systemPrompt = `Tu es un expert en cybersécurité spécialisé dans la détection de phishing, arnaques et fraudes.
Analyse le message fourni et réponds UNIQUEMENT avec un objet JSON valide (sans bloc markdown) respectant exactement cette structure :
{
  "verdict": "sûr" | "suspect" | "dangereux",
  "score_risque": <entier 0-100>,
  "résumé": "<explication concise en français>",
  "signaux_rouges": ["<signal1>", "<signal2>"],
  "recommandations": ["<conseil1>", "<conseil2>"]
}
Si le message semble légitime, "signaux_rouges" peut être un tableau vide [].`;

  const userContent = type === 'email'
    ? `Analyse cet email :\n\nExpéditeur : ${ctx.sender || 'inconnu'}\nObjet : ${ctx.subject || '(sans objet)'}\n\nCorps :\n${text}`
    : `Analyse ce SMS :\n\nExpéditeur : ${ctx.sender || 'inconnu'}\n\nMessage :\n${text}`;

  let res, getText;
  try {
    const callers = { openai: callOpenAI, mistral: callMistral, claude: callClaude, perplexity: callPerplexity, gemini: callGemini, grok: callGrok };
    ({ res, getText } = await callers[providerId](apiKey, provider.model, systemPrompt, userContent));
  } catch (_) {
    throw new Error(`Impossible de contacter l'API ${provider.name}. Vérifiez votre connexion internet.`);
  }

  if (!res.ok) {
    let msg = `Erreur API (${res.status})`;
    try { const err = await res.json(); msg = err.error?.message || err.message || msg; } catch (_) {}
    throw new Error(msg);
  }

  const data = await res.json();
  const rawText = await getText(data);
  if (!rawText) throw new Error('Réponse invalide reçue de l\'IA.');

  try {
    const cleaned = rawText.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
    return JSON.parse(cleaned);
  } catch (_) {
    throw new Error('La réponse de l\'IA n\'est pas au format attendu.');
  }
}

// ── Test a provider key ────────────────────────────────────────────────────────
export async function testApiKey(providerId, apiKey) {
  const provider = PROVIDERS[providerId];
  const testPrompt = 'Réponds uniquement avec le mot "OK".';

  let res;
  try {
    const callers = { openai: callOpenAI, mistral: callMistral, claude: callClaude, perplexity: callPerplexity, gemini: callGemini, grok: callGrok };
    ({ res } = await callers[providerId](apiKey.trim(), provider.model, testPrompt, 'OK'));
  } catch (_) {
    throw { title: 'Erreur réseau', message: `Impossible de contacter l'API ${provider.name}.` };
  }

  if (!res.ok) {
    let msg = `Erreur ${res.status}`;
    try { const err = await res.json(); msg = err.error?.message || err.message || msg; } catch (_) {}
    throw { title: getErrorTitle(res.status), message: msg };
  }
}
