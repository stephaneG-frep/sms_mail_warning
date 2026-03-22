import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, FlatList,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator,
  PermissionsAndroid, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SmsAndroid from 'react-native-get-sms-android';
import { analyzeText } from '../utils/fraudDetector';
import { analyzeWithAI } from '../utils/aiAnalyzer';
import { saveToHistory } from '../utils/history';
import { useTheme } from '../theme/ThemeContext';
import RiskGauge from '../components/RiskGauge';
import FindingCard from '../components/FindingCard';
import AiAnalysisCard from '../components/AiAnalysisCard';

// ── helpers ───────────────────────────────────────────────────────────────────
function formatDate(ms) {
  if (!ms) return '';
  return new Date(parseInt(ms)).toLocaleDateString('fr-FR', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

function riskDot(score) {
  if (score >= 60) return { color: '#C75B5B', label: '🔴' };
  if (score >= 30) return { color: '#D4956A', label: '🟠' };
  if (score >= 10) return { color: '#D4C06A', label: '🟡' };
  return { color: '#6BAF92', label: '🟢' };
}

// ── SMS Inbox tab ─────────────────────────────────────────────────────────────
function InboxTab({ onSelectSms }) {
  const { colors } = useTheme();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);
  const [scanned, setScanned] = useState([]);   // quick pre-scan scores
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');

  const requestAndLoad = async () => {
    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.READ_SMS,
        {
          title: 'Permission de lire les SMS',
          message: 'GuardMsg a besoin d\'accéder à vos SMS pour les analyser.',
          buttonPositive: 'Autoriser',
          buttonNegative: 'Refuser',
        }
      );
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert('Permission refusée', 'Impossible de lire les SMS sans autorisation.');
        return;
      }
      setHasPermission(true);
      loadSms();
    } catch (e) {
      Alert.alert('Erreur', e.message);
    }
  };

  const loadSms = () => {
    setLoading(true);
    SmsAndroid.list(
      JSON.stringify({ box: 'inbox', maxCount: 60 }),
      (err) => { setLoading(false); Alert.alert('Erreur SMS', err); },
      (count, smsList) => {
        const msgs = JSON.parse(smsList);
        setMessages(msgs);
        // Pre-scan each SMS
        const scores = {};
        msgs.forEach(m => {
          const r = analyzeText(`${m.address} ${m.body}`);
          scores[m._id] = r.score;
        });
        setScanned(scores);
        setLoading(false);
      }
    );
  };

  const filtered = query
    ? messages.filter(m =>
        (m.address || '').toLowerCase().includes(query.toLowerCase()) ||
        (m.body || '').toLowerCase().includes(query.toLowerCase())
      )
    : messages;

  const styles = makeStyles(colors);

  if (!hasPermission) {
    return (
      <View style={styles.permBox}>
        <Ionicons name="lock-closed" size={56} color={colors.primaryLight} />
        <Text style={styles.permTitle}>Accès aux SMS</Text>
        <Text style={styles.permSub}>Autorisez l'accès à votre boîte de réception pour analyser vos SMS directement.</Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestAndLoad}>
          <Ionicons name="shield-checkmark" size={18} color={colors.textWhite} />
          <Text style={styles.permBtnText}>Autoriser l'accès</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Chargement de la boîte de réception…</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {/* Search bar */}
      <View style={styles.searchRow}>
        <Ionicons name="search-outline" size={18} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Rechercher un expéditeur ou message…"
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
        />
        {query ? (
          <TouchableOpacity onPress={() => setQuery('')}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.inboxHeader}>
        <Text style={styles.inboxCount}>{filtered.length} SMS</Text>
        <TouchableOpacity onPress={loadSms} style={styles.refreshBtn}>
          <Ionicons name="refresh-outline" size={16} color={colors.primary} />
          <Text style={styles.refreshText}>Actualiser</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={item => item._id?.toString()}
        renderItem={({ item }) => {
          const score = scanned[item._id] || 0;
          const dot = riskDot(score);
          const isUnread = item.read === '0';
          return (
            <TouchableOpacity
              style={[styles.smsCard, isUnread && styles.smsCardUnread]}
              onPress={() => onSelectSms(item)}
              activeOpacity={0.8}
            >
              <View style={styles.smsAvatarWrap}>
                <View style={[styles.smsAvatar, { backgroundColor: colors.primaryLight + '55' }]}>
                  <Text style={styles.smsAvatarText}>
                    {(item.address || '?').charAt(0).toUpperCase()}
                  </Text>
                </View>
                {score > 0 && (
                  <Text style={styles.scoreEmoji}>{dot.label}</Text>
                )}
              </View>
              <View style={styles.smsMeta}>
                <View style={styles.smsTopRow}>
                  <Text style={[styles.smsSender, isUnread && { fontWeight: '800' }]} numberOfLines={1}>
                    {item.address || 'Inconnu'}
                  </Text>
                  <Text style={styles.smsDate}>{formatDate(item.date)}</Text>
                </View>
                <Text style={[styles.smsBody, isUnread && { color: colors.textPrimary }]} numberOfLines={2}>
                  {item.body}
                </Text>
              </View>
            </TouchableOpacity>
          );
        }}
        contentContainerStyle={{ paddingBottom: 30 }}
        ListEmptyComponent={
          <View style={styles.centerBox}>
            <Ionicons name="chatbubble-outline" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucun SMS trouvé</Text>
          </View>
        }
      />
    </View>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────
export default function SmsCheckerScreen() {
  const { colors } = useTheme();
  const [tab, setTab] = useState('inbox');   // 'inbox' | 'manual'
  const [text, setText] = useState('');
  const [sender, setSender] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);

  const analyze = async (customText, customSender) => {
    const t = customText ?? text;
    const s = customSender ?? sender;
    if (!t.trim()) return;
    setLoading(true);
    await new Promise(r => setTimeout(r, 350));
    const combined = s.trim() ? `${s} ${t}` : t;
    const res = analyzeText(combined);
    setResult(res);
    await saveToHistory({ type: 'sms', sender: s, preview: t.slice(0, 80), ...res });
    setLoading(false);
  };

  const handleSelectSms = (sms) => {
    setSender(sms.address || '');
    setText(sms.body || '');
    setResult(null);
    setTab('manual');
    // auto-analyze
    setTimeout(() => analyze(sms.body || '', sms.address || ''), 100);
  };

  const analyzeAI = async () => {
    const t = text.trim();
    if (!t) return;
    setAiLoading(true);
    setAiError(null);
    setAiResult(null);
    try {
      const res = await analyzeWithAI(t, 'sms', { sender: sender.trim() });
      setAiResult(res);
    } catch (e) {
      setAiError(e.message);
    } finally {
      setAiLoading(false);
    }
  };

  const reset = () => { setText(''); setSender(''); setResult(null); setAiResult(null); setAiError(null); };

  const styles = makeStyles(colors);

  return (
    <View style={styles.root}>
      {/* Tab switcher */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'inbox' && styles.tabBtnActive]}
          onPress={() => setTab('inbox')}
        >
          <Ionicons name="mail-open-outline" size={16} color={tab === 'inbox' ? colors.primary : colors.tabInactive} />
          <Text style={[styles.tabLabel, tab === 'inbox' && styles.tabLabelActive]}>Boîte de réception</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'manual' && styles.tabBtnActive]}
          onPress={() => setTab('manual')}
        >
          <Ionicons name="create-outline" size={16} color={tab === 'manual' ? colors.primary : colors.tabInactive} />
          <Text style={[styles.tabLabel, tab === 'manual' && styles.tabLabelActive]}>Saisie manuelle</Text>
        </TouchableOpacity>
      </View>

      {/* Inbox tab */}
      {tab === 'inbox' && (
        <InboxTab onSelectSms={handleSelectSms} />
      )}

      {/* Manual tab */}
      {tab === 'manual' && (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

            <View style={styles.inputCard}>
              <Text style={styles.inputLabel}>Expéditeur</Text>
              <View style={styles.inputRow}>
                <Ionicons name="person-outline" size={18} color={colors.textMuted} />
                <TextInput style={styles.inputSmall} placeholder="+33 6 …" placeholderTextColor={colors.textMuted}
                  value={sender} onChangeText={setSender} />
              </View>
              <Text style={[styles.inputLabel, { marginTop: 14 }]}>Contenu du SMS *</Text>
              <View style={styles.textAreaWrap}>
                <TextInput style={styles.textArea} placeholder="Collez ou tapez le SMS ici…"
                  placeholderTextColor={colors.textMuted} value={text} onChangeText={setText}
                  multiline numberOfLines={6} textAlignVertical="top" />
              </View>
              <Text style={styles.charCount}>{text.length} caractères</Text>
            </View>

            <View style={styles.btnRow}>
              <TouchableOpacity style={styles.btnReset} onPress={reset}>
                <Ionicons name="refresh-outline" size={18} color={colors.primary} />
                <Text style={styles.btnResetText}>Effacer</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnAnalyze, !text.trim() && styles.btnDisabled]}
                onPress={() => analyze()} disabled={!text.trim() || loading}
              >
                {loading ? <ActivityIndicator color={colors.textWhite} /> : (
                  <>
                    <Ionicons name="scan-outline" size={18} color={colors.textWhite} />
                    <Text style={styles.btnAnalyzeText}>Analyser</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {result && (
              <View>
                <Text style={styles.sectionTitle}>Résultats</Text>
                <RiskGauge score={result.score} riskLevel={result.riskLevel} riskLabel={result.riskLabel} riskColor={result.riskColor} />
                {result.findings.length > 0 ? (
                  <>
                    <Text style={styles.sectionTitle}>{result.findings.length} signal{result.findings.length > 1 ? 'aux' : ''} détecté{result.findings.length > 1 ? 's' : ''}</Text>
                    {result.findings.map((f, i) => <FindingCard key={i} finding={f} />)}
                  </>
                ) : (
                  <View style={styles.safeBox}>
                    <Ionicons name="shield-checkmark" size={32} color={colors.safe} />
                    <Text style={styles.safeText}>Aucun signal suspect</Text>
                    <Text style={styles.safeSub}>Ce SMS semble sûr.</Text>
                  </View>
                )}

                {/* AI Analysis */}
                <TouchableOpacity
                  style={[styles.btnAi, (aiLoading) && styles.btnDisabled]}
                  onPress={analyzeAI}
                  disabled={aiLoading}
                >
                  {aiLoading
                    ? <ActivityIndicator color={colors.textWhite} size="small" />
                    : <>
                        <Ionicons name="sparkles" size={17} color={colors.textWhite} />
                        <Text style={styles.btnAiText}>Approfondir avec l'IA</Text>
                      </>
                  }
                </TouchableOpacity>
                <AiAnalysisCard loading={aiLoading} result={aiResult} error={aiError} />
              </View>
            )}

            <View style={styles.tipsCard}>
              <Text style={styles.tipsTitle}>Conseils</Text>
              {[
                'Ne jamais communiquer vos codes ou données bancaires par SMS.',
                'Méfiez-vous des SMS urgents demandant d\'agir immédiatement.',
                'Les organismes officiels n\'utilisent pas de numéros mobiles.',
              ].map((tip, i) => (
                <View key={i} style={styles.tipRow}>
                  <Ionicons name="bulb-outline" size={15} color={colors.secondary} />
                  <Text style={styles.tipText}>{tip}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

// ── styles ────────────────────────────────────────────────────────────────────
const makeStyles = (colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },

  tabBar: {
    flexDirection: 'row', backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.divider,
  },
  tabBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 12,
  },
  tabBtnActive: { borderBottomWidth: 2, borderBottomColor: colors.primary },
  tabLabel: { fontSize: 13, fontWeight: '600', color: colors.tabInactive },
  tabLabelActive: { color: colors.primary },

  // Permission
  permBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 },
  permTitle: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  permSub: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', lineHeight: 21 },
  permBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 24, marginTop: 8,
  },
  permBtnText: { fontSize: 15, fontWeight: '700', color: colors.textWhite },

  // Inbox
  searchRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.surface, paddingHorizontal: 16, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: colors.divider,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.textPrimary },
  inboxHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 8,
  },
  inboxCount: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
  refreshBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  refreshText: { fontSize: 13, color: colors.primary, fontWeight: '600' },

  smsCard: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    backgroundColor: colors.surface, marginHorizontal: 12, marginTop: 8,
    borderRadius: 14, padding: 14,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 3, elevation: 2,
  },
  smsCardUnread: { borderLeftWidth: 3, borderLeftColor: colors.primary },
  smsAvatarWrap: { position: 'relative' },
  smsAvatar: {
    width: 42, height: 42, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
  },
  smsAvatarText: { fontSize: 17, fontWeight: '700', color: colors.primary },
  scoreEmoji: { position: 'absolute', bottom: -4, right: -4, fontSize: 14 },
  smsMeta: { flex: 1 },
  smsTopRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  smsSender: { fontSize: 14, fontWeight: '600', color: colors.textPrimary, flex: 1 },
  smsDate: { fontSize: 11, color: colors.textMuted, marginLeft: 8 },
  smsBody: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },

  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  loadingText: { fontSize: 14, color: colors.textSecondary },
  emptyText: { fontSize: 15, color: colors.textMuted },

  // Manual tab
  scroll: { padding: 16, paddingBottom: 40 },
  inputCard: {
    backgroundColor: colors.surface, borderRadius: 18, padding: 18, marginBottom: 14,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 5, elevation: 2,
  },
  inputLabel: { fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 8 },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.background, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10,
    borderWidth: 1.5, borderColor: colors.border,
  },
  inputSmall: { flex: 1, fontSize: 14, color: colors.textPrimary },
  textAreaWrap: {
    backgroundColor: colors.background, borderRadius: 12,
    borderWidth: 1.5, borderColor: colors.border, padding: 12,
  },
  textArea: { fontSize: 14, color: colors.textPrimary, minHeight: 120 },
  charCount: { fontSize: 11, color: colors.textMuted, textAlign: 'right', marginTop: 6 },

  btnRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  btnReset: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.surface, borderRadius: 14, paddingVertical: 14,
    borderWidth: 2, borderColor: colors.primaryLight,
  },
  btnResetText: { fontSize: 15, fontWeight: '600', color: colors.primary },
  btnAnalyze: {
    flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 14,
    shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 6, elevation: 5,
  },
  btnDisabled: { backgroundColor: colors.primaryLight, elevation: 0, shadowOpacity: 0 },
  btnAnalyzeText: { fontSize: 15, fontWeight: '700', color: colors.textWhite },

  btnAi: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primaryDark, borderRadius: 14, paddingVertical: 13, marginBottom: 14,
    shadowColor: colors.primaryDark, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 4,
  },
  btnAiText: { fontSize: 14, fontWeight: '700', color: colors.textWhite },

  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 12 },
  safeBox: {
    backgroundColor: colors.safeBg, borderRadius: 16, padding: 24,
    alignItems: 'center', borderWidth: 1.5, borderColor: colors.safeLight, gap: 8, marginBottom: 16,
  },
  safeText: { fontSize: 16, fontWeight: '700', color: colors.safe },
  safeSub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center' },

  tipsCard: {
    backgroundColor: colors.secondaryLight + '55', borderRadius: 16, padding: 16,
    borderWidth: 1.5, borderColor: colors.secondaryLight,
  },
  tipsTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginBottom: 10 },
  tipRow: { flexDirection: 'row', gap: 8, marginBottom: 8, alignItems: 'flex-start' },
  tipText: { flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
});
