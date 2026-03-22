import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { getApiKey, getSelectedProvider, PROVIDERS } from '../utils/aiAnalyzer';

// ── System prompt ──────────────────────────────────────────────────────────────
const SYSTEM_PROMPT = `Tu es GuardBot, un assistant bienveillant et expert en cybersécurité de l'application GuardMsg.
Ton rôle est d'aider et rassurer les utilisateurs qui s'inquiètent d'avoir reçu un SMS ou email suspect.

Tes missions :
- Expliquer simplement si un message est dangereux ou non
- Rassurer quand c'est sans danger
- Donner des conseils concrets si l'utilisateur a cliqué sur un lien suspect ou donné des informations
- Expliquer les arnaques courantes (phishing, smishing, vishing, fraude au président, etc.)
- Indiquer les démarches à suivre en cas de fraude (signalement, blocage carte, etc.)
- Rester simple, clair et humain — pas de jargon technique inutile

Réponds toujours en français, de façon concise et rassurante.
Si l'utilisateur partage un message suspect, analyse-le et explique ce qui est dangereux.`;

// ── Quick suggestions ─────────────────────────────────────────────────────────
const SUGGESTIONS = [
  "J'ai cliqué sur un lien suspect",
  "J'ai reçu un SMS de ma banque",
  "On me demande mon mot de passe",
  "J'ai donné mon numéro de carte",
  "C'est quoi le phishing ?",
  "Que faire en cas d'arnaque ?",
];

// ── API callers (same logic as aiAnalyzer but for chat) ───────────────────────
async function callChatAPI(providerId, apiKey, messages) {
  const provider = PROVIDERS[providerId];

  if (providerId === 'claude') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: provider.model, max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages: messages.filter(m => m.role !== 'system'),
      }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.error?.message || `Erreur ${res.status}`); }
    const data = await res.json();
    return data.content?.[0]?.text || '';
  }

  if (providerId === 'gemini') {
    const history = messages.filter(m => m.role !== 'system').map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${provider.model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: history,
          generationConfig: { maxOutputTokens: 1024 },
        }),
      }
    );
    if (!res.ok) { const e = await res.json(); throw new Error(e.error?.message || `Erreur ${res.status}`); }
    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  }

  // OpenAI-compatible (openai, mistral, perplexity, grok)
  const endpoints = {
    openai:     'https://api.openai.com/v1/chat/completions',
    mistral:    'https://api.mistral.ai/v1/chat/completions',
    perplexity: 'https://api.perplexity.ai/chat/completions',
    grok:       'https://api.x.ai/v1/chat/completions',
  };
  const res = await fetch(endpoints[providerId], {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: provider.model, max_tokens: 1024, messages }),
  });
  if (!res.ok) { const e = await res.json(); throw new Error(e.error?.message || `Erreur ${res.status}`); }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function ChatbotScreen() {
  const { colors } = useTheme();
  const [messages, setMessages] = useState([
    {
      id: '0', role: 'assistant',
      content: 'Bonjour ! Je suis GuardBot 🛡️\n\nVous avez reçu un message suspect ? Vous avez cliqué sur un lien douteux ? Je suis là pour vous aider et vous rassurer.\n\nQue puis-je faire pour vous ?',
    },
  ]);
  const [input, setInput]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [noKey, setNoKey]       = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    (async () => {
      const providerId = await getSelectedProvider();
      const key = await getApiKey(providerId);
      setNoKey(!key);
    })();
  }, []);

  const sendMessage = async (text) => {
    const userText = (text || input).trim();
    if (!userText || loading) return;
    setInput('');

    const userMsg = { id: Date.now().toString(), role: 'user', content: userText };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setLoading(true);

    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);

    try {
      const providerId = await getSelectedProvider();
      const apiKey = await getApiKey(providerId);
      if (!apiKey) throw new Error('Aucune clé API configurée. Allez dans IA & Paramètres pour ajouter votre clé.');

      // Build API messages (exclude welcome message id='0')
      const apiMessages = [
        { role: 'system', content: SYSTEM_PROMPT },
        ...newMessages
          .filter(m => m.id !== '0')
          .map(m => ({ role: m.role, content: m.content })),
      ];

      const reply = await callChatAPI(providerId, apiKey, apiMessages);
      setMessages(prev => [...prev, { id: Date.now().toString(), role: 'assistant', content: reply }]);
    } catch (e) {
      setMessages(prev => [...prev, {
        id: Date.now().toString(), role: 'assistant', isError: true,
        content: `⚠️ ${e.message}`,
      }]);
    } finally {
      setLoading(false);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const styles = makeStyles(colors);

  const renderMessage = ({ item }) => {
    const isUser = item.role === 'user';
    return (
      <View style={[styles.msgRow, isUser ? styles.msgRowUser : styles.msgRowBot]}>
        {!isUser && (
          <View style={styles.avatar}>
            <Ionicons name="shield-checkmark" size={16} color={colors.textWhite} />
          </View>
        )}
        <View style={[
          styles.bubble,
          isUser ? styles.bubbleUser : styles.bubbleBot,
          item.isError && styles.bubbleError,
        ]}>
          <Text style={[styles.bubbleText, isUser ? styles.bubbleTextUser : styles.bubbleTextBot]}>
            {item.content}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>

      {noKey && (
        <View style={styles.noKeyBanner}>
          <Ionicons name="warning-outline" size={16} color={colors.warning || '#F59E0B'} />
          <Text style={styles.noKeyText}>Clé API manquante — allez dans IA & Paramètres</Text>
        </View>
      )}

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={item => item.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.list}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
      />

      {loading && (
        <View style={styles.typingRow}>
          <View style={styles.avatar}>
            <Ionicons name="shield-checkmark" size={16} color={colors.textWhite} />
          </View>
          <View style={styles.typingBubble}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.typingText}>GuardBot répond…</Text>
          </View>
        </View>
      )}

      {/* Suggestions */}
      {messages.length <= 1 && !loading && (
        <View style={styles.suggestions}>
          {SUGGESTIONS.map(s => (
            <TouchableOpacity key={s} style={styles.suggBtn} onPress={() => sendMessage(s)}>
              <Text style={styles.suggText}>{s}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Input */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="Posez votre question…"
          placeholderTextColor={colors.textMuted}
          multiline
          maxLength={1000}
          onSubmitEditing={() => sendMessage()}
          blurOnSubmit={false}
        />
        <TouchableOpacity
          style={[styles.sendBtn, (!input.trim() || loading) && styles.sendBtnDisabled]}
          onPress={() => sendMessage()}
          disabled={!input.trim() || loading}
        >
          <Ionicons name="send" size={20} color={colors.textWhite} />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  noKeyBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#FEF3C7', paddingHorizontal: 16, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: '#FDE68A',
  },
  noKeyText: { fontSize: 12, color: '#92400E', fontWeight: '600', flex: 1 },

  list: { padding: 16, paddingBottom: 8 },

  msgRow: { flexDirection: 'row', marginBottom: 12, alignItems: 'flex-end', gap: 8 },
  msgRowUser: { justifyContent: 'flex-end' },
  msgRowBot:  { justifyContent: 'flex-start' },

  avatar: {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  bubble: {
    maxWidth: '78%', borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14,
  },
  bubbleUser: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },
  bubbleBot: {
    backgroundColor: colors.surface,
    borderBottomLeftRadius: 4,
    borderWidth: 1, borderColor: colors.border,
  },
  bubbleError: {
    backgroundColor: colors.dangerBg || '#FEE2E2',
    borderColor: colors.danger,
  },
  bubbleText: { fontSize: 14, lineHeight: 20 },
  bubbleTextUser: { color: colors.textWhite },
  bubbleTextBot:  { color: colors.textPrimary },

  typingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  typingBubble: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.surface, borderRadius: 18, borderBottomLeftRadius: 4,
    paddingVertical: 10, paddingHorizontal: 14,
    borderWidth: 1, borderColor: colors.border,
  },
  typingText: { fontSize: 13, color: colors.textMuted, fontStyle: 'italic' },

  suggestions: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 8,
    paddingHorizontal: 16, paddingBottom: 8,
  },
  suggBtn: {
    backgroundColor: colors.surface, borderRadius: 20,
    paddingVertical: 7, paddingHorizontal: 12,
    borderWidth: 1.5, borderColor: colors.primaryLight,
  },
  suggText: { fontSize: 12, color: colors.primary, fontWeight: '600' },

  inputBar: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 10,
    padding: 12, backgroundColor: colors.surface,
    borderTopWidth: 1, borderTopColor: colors.divider,
  },
  input: {
    flex: 1, fontSize: 14, color: colors.textPrimary,
    backgroundColor: colors.background, borderRadius: 22,
    paddingHorizontal: 16, paddingVertical: 10, maxHeight: 120,
    borderWidth: 1.5, borderColor: colors.border,
  },
  sendBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 4,
  },
  sendBtnDisabled: { opacity: 0.4, elevation: 0, shadowOpacity: 0 },
});
