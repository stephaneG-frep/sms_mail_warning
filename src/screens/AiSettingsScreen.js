import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, Alert, ActivityIndicator, Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  PROVIDERS, getApiKey, saveApiKey, removeApiKey,
  getSelectedProvider, saveSelectedProvider, testApiKey,
} from '../utils/aiAnalyzer';
import { useTheme } from '../theme/ThemeContext';

const PROVIDER_LIST = Object.values(PROVIDERS);

export default function AiSettingsScreen() {
  const { colors, themeName, toggleTheme } = useTheme();
  const [selectedProvider, setSelectedProvider] = useState('openai');
  const [keys, setKeys] = useState({});       // { openai: 'sk-...', mistral: '...', ... }
  const [saved, setSaved] = useState({});      // { openai: true, ... }
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    (async () => {
      const provider = await getSelectedProvider();
      setSelectedProvider(provider);
      const loadedKeys = {};
      const loadedSaved = {};
      for (const p of PROVIDER_LIST) {
        const k = await getApiKey(p.id);
        if (k) { loadedKeys[p.id] = k; loadedSaved[p.id] = true; }
      }
      setKeys(loadedKeys);
      setSaved(loadedSaved);
    })();
  }, []);

  const currentKey = keys[selectedProvider] || '';
  const isSaved = !!saved[selectedProvider];
  const provider = PROVIDERS[selectedProvider];

  const handleSelectProvider = async (id) => {
    setSelectedProvider(id);
    setShowKey(false);
    await saveSelectedProvider(id);
  };

  const handleKeyChange = (text) => {
    setKeys(prev => ({ ...prev, [selectedProvider]: text }));
    setSaved(prev => ({ ...prev, [selectedProvider]: false }));
  };

  const handleSave = async () => {
    if (!currentKey.trim()) return;
    await saveApiKey(currentKey, selectedProvider);
    setSaved(prev => ({ ...prev, [selectedProvider]: true }));
    Alert.alert('Clé enregistrée', `Votre clé ${provider.name} a été sauvegardée.`);
  };

  const handleDelete = () => {
    Alert.alert(
      'Supprimer la clé',
      `Supprimer la clé ${provider.name} ? L'analyse IA sera désactivée pour ce fournisseur.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer', style: 'destructive',
          onPress: async () => {
            await removeApiKey(selectedProvider);
            setKeys(prev => { const n = { ...prev }; delete n[selectedProvider]; return n; });
            setSaved(prev => ({ ...prev, [selectedProvider]: false }));
          },
        },
      ]
    );
  };

  const handleTest = async () => {
    if (!currentKey.trim()) return;
    setTesting(true);
    try {
      await testApiKey(selectedProvider, currentKey);
      Alert.alert('Connexion réussie', `La clé ${provider.name} fonctionne correctement.`);
    } catch (err) {
      Alert.alert(err.title || 'Erreur', err.message || 'Erreur inconnue.');
    } finally {
      setTesting(false);
    }
  };

  const styles = makeStyles(colors);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.scroll}>
      {/* Hero */}
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Ionicons name="sparkles" size={36} color={colors.primary} />
        </View>
        <Text style={styles.heroTitle}>Analyse IA</Text>
        <Text style={styles.heroSub}>
          Choisissez votre fournisseur d'IA pour analyser vos messages.
        </Text>
      </View>

      {/* Theme toggle */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Thème</Text>
        <View style={styles.themeRow}>
          <Ionicons name={themeName === 'danger' ? 'moon' : 'sunny'} size={20} color={colors.primary} />
          <Text style={styles.themeLabel}>
            {themeName === 'danger' ? 'Danger (noir / rouge / jaune)' : 'Pastel (violet)'}
          </Text>
          <Switch
            value={themeName === 'danger'}
            onValueChange={toggleTheme}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor={colors.textWhite}
          />
        </View>
      </View>

      {/* Provider selector */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Fournisseur IA</Text>
        <Text style={styles.cardSub}>Sélectionnez l'IA que vous souhaitez utiliser.</Text>
        <View style={styles.providerGrid}>
          {PROVIDER_LIST.map(p => {
            const isActive = selectedProvider === p.id;
            const hasKey = !!saved[p.id];
            return (
              <TouchableOpacity
                key={p.id}
                style={[styles.providerBtn, isActive && { borderColor: p.color, backgroundColor: p.color + '18' }]}
                onPress={() => handleSelectProvider(p.id)}
              >
                {hasKey && (
                  <View style={[styles.providerDot, { backgroundColor: p.color }]} />
                )}
                <Text style={[styles.providerName, isActive && { color: p.color, fontWeight: '800' }]}>
                  {p.name}
                </Text>
                <Text style={styles.providerModel}>{p.modelLabel}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Status badge */}
      <View style={[styles.statusBadge, isSaved ? styles.statusOk : styles.statusOff]}>
        <Ionicons
          name={isSaved ? 'checkmark-circle' : 'ellipse-outline'}
          size={16}
          color={isSaved ? colors.safe : colors.textMuted}
        />
        <Text style={[styles.statusText, { color: isSaved ? colors.safe : colors.textMuted }]}>
          {isSaved ? `${provider.name} activé — Clé configurée` : `${provider.name} — Clé manquante`}
        </Text>
      </View>

      {/* API Key card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Clé API — {provider.name}</Text>
        <Text style={styles.cardSub}>{getKeyHint(selectedProvider)}</Text>

        <View style={styles.keyRow}>
          <Ionicons name="key-outline" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.keyInput}
            value={currentKey}
            onChangeText={handleKeyChange}
            placeholder={provider.placeholder}
            placeholderTextColor={colors.textMuted}
            secureTextEntry={!showKey}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity onPress={() => setShowKey(v => !v)}>
            <Ionicons name={showKey ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={styles.btnGroup}>
          <TouchableOpacity
            style={[styles.btnSave, !currentKey.trim() && styles.btnDisabled]}
            onPress={handleSave}
            disabled={!currentKey.trim()}
          >
            <Ionicons name="save-outline" size={16} color={colors.textWhite} />
            <Text style={styles.btnSaveText}>Enregistrer</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btnTest, (!currentKey.trim() || testing) && styles.btnDisabled]}
            onPress={handleTest}
            disabled={!currentKey.trim() || testing}
          >
            {testing
              ? <ActivityIndicator size="small" color={colors.primary} />
              : <><Ionicons name="flash-outline" size={16} color={colors.primary} /><Text style={styles.btnTestText}>Tester</Text></>
            }
          </TouchableOpacity>
        </View>

        {isSaved && (
          <TouchableOpacity style={styles.btnDelete} onPress={handleDelete}>
            <Ionicons name="trash-outline" size={15} color={colors.danger} />
            <Text style={styles.btnDeleteText}>Supprimer la clé</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Security note */}
      <View style={styles.secNote}>
        <Ionicons name="information-circle-outline" size={15} color={colors.textMuted} />
        <Text style={styles.secNoteText}>
          Vos clés sont stockées localement sur l'appareil. Les messages analysés sont envoyés au fournisseur IA sélectionné.
        </Text>
      </View>
    </ScrollView>
  );
}

function getKeyHint(providerId) {
  const hints = {
    openai: 'Obtenez votre clé sur platform.openai.com → API Keys.',
    mistral: 'Obtenez votre clé sur console.mistral.ai → API Keys.',
    claude: 'Obtenez votre clé sur console.anthropic.com → API Keys.',
    perplexity: 'Obtenez votre clé sur perplexity.ai → Settings → API.',
    gemini: 'Obtenez votre clé sur aistudio.google.com → Get API Key.',
    grok: 'Obtenez votre clé sur console.x.ai → API Keys.',
  };
  return hints[providerId] || '';
}

const makeStyles = (colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: 16, paddingBottom: 40 },
  hero: { alignItems: 'center', paddingVertical: 20, gap: 10 },
  heroIcon: {
    width: 72, height: 72, borderRadius: 22,
    backgroundColor: colors.primaryLight + '44', alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: colors.primaryLight,
  },
  heroTitle: { fontSize: 22, fontWeight: '900', color: colors.textPrimary },
  heroSub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 20, maxWidth: 320 },
  card: {
    backgroundColor: colors.surface, borderRadius: 18, padding: 18, marginBottom: 14,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 5, elevation: 2,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary, marginBottom: 4 },
  cardSub: { fontSize: 12, color: colors.textSecondary, marginBottom: 14 },
  themeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  themeLabel: { flex: 1, fontSize: 14, color: colors.textPrimary, fontWeight: '600' },
  providerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  providerBtn: {
    flex: 1, minWidth: '44%', borderRadius: 14, borderWidth: 1.5,
    borderColor: colors.border, padding: 12, gap: 4, position: 'relative',
  },
  providerDot: {
    position: 'absolute', top: 10, right: 10,
    width: 8, height: 8, borderRadius: 4,
  },
  providerName: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  providerModel: { fontSize: 11, color: colors.textSecondary },
  statusBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 16,
    borderWidth: 1.5,
  },
  statusOk: { backgroundColor: colors.safeBg, borderColor: colors.safeLight },
  statusOff: { backgroundColor: colors.surface, borderColor: colors.border },
  statusText: { fontSize: 13, fontWeight: '600' },
  keyRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.background, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10,
    borderWidth: 1.5, borderColor: colors.border, marginBottom: 14,
  },
  keyInput: { flex: 1, fontSize: 13, color: colors.textPrimary, fontFamily: 'monospace' },
  btnGroup: { flexDirection: 'row', gap: 10, marginBottom: 6 },
  btnSave: {
    flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 12,
    shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 5, elevation: 4,
  },
  btnSaveText: { fontSize: 14, fontWeight: '700', color: colors.textWhite },
  btnTest: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: colors.surface, borderRadius: 12, paddingVertical: 12,
    borderWidth: 1.5, borderColor: colors.primaryLight,
  },
  btnTestText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  btnDisabled: { opacity: 0.4, elevation: 0, shadowOpacity: 0 },
  btnDelete: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 8, marginTop: 4,
  },
  btnDeleteText: { fontSize: 13, color: colors.danger, fontWeight: '600' },
  secNote: {
    flexDirection: 'row', gap: 8,
    backgroundColor: colors.background, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: colors.divider,
  },
  secNoteText: { flex: 1, fontSize: 11, color: colors.textMuted, lineHeight: 17 },
});
