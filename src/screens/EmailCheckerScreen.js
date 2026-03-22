import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, FlatList,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { analyzeEmail } from '../utils/fraudDetector';
import { analyzeWithAI } from '../utils/aiAnalyzer';
import { saveToHistory } from '../utils/history';
import { IMAPClient, GmailAtomClient, IMAP_PRESETS } from '../utils/imapClient';
import {
  getOutlookClientId, saveOutlookClientId,
  getOutlookTokens, saveOutlookTokens, clearOutlookTokens,
  fetchOutlookInbox, fetchOutlookBody, doRefreshToken,
} from '../utils/outlookClient';
import { useTheme } from '../theme/ThemeContext';
import RiskGauge from '../components/RiskGauge';
import FindingCard from '../components/FindingCard';
import AiAnalysisCard from '../components/AiAnalysisCard';

WebBrowser.maybeCompleteAuthSession();

// ── helpers ───────────────────────────────────────────────────────────────────
function formatDate(str) {
  if (!str) return '';
  const d = new Date(str);
  if (isNaN(d)) return str;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function riskDot(score) {
  if (score >= 60) return '🔴';
  if (score >= 30) return '🟠';
  if (score >= 10) return '🟡';
  return '🟢';
}

// ── IMAP Connection & inbox tab ───────────────────────────────────────────────
const MS_DISCOVERY = {
  authorizationEndpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
  tokenEndpoint:         'https://login.microsoftonline.com/common/oauth2/v2.0/token',
};

function InboxTab({ onSelectEmail }) {
  const { colors } = useTheme();
  const [step, setStep]           = useState('presets');
  const [preset, setPreset]       = useState(null);
  const [host, setHost]           = useState('');
  const [port, setPort]           = useState('993');
  const [user, setUser]           = useState('');
  const [pass, setPass]           = useState('');
  const [showPass, setShowPass]   = useState(false);
  const [emails, setEmails]       = useState([]);
  const [loading, setLoading]     = useState(false);
  const [connStatus, setConnStatus] = useState('');
  const [scores, setScores]       = useState({});
  const [query, setQuery]         = useState('');
  const [loadingBody, setLoadingBody] = useState(null);
  const [msClientId, setMsClientId]   = useState('');
  const [msClientIdInput, setMsClientIdInput] = useState('');
  const [msConnected, setMsConnected] = useState(false);
  const clientRef    = useRef(null);
  const msTokenRef   = useRef(null);

  // Load saved Outlook client ID + check existing tokens
  useEffect(() => {
    (async () => {
      const id = await getOutlookClientId();
      if (id) setMsClientId(id);
      const { accessToken } = await getOutlookTokens();
      if (accessToken) { msTokenRef.current = accessToken; setMsConnected(true); }
    })();
  }, []);

  // Microsoft OAuth2
  const msRedirectUri = AuthSession.makeRedirectUri({ scheme: 'guardmsg' });
  const [msRequest, msResponse, msPromptAsync] = AuthSession.useAuthRequest(
    {
      clientId:    msClientId || 'placeholder',
      scopes:      ['https://graph.microsoft.com/Mail.Read', 'offline_access', 'openid'],
      redirectUri: msRedirectUri,
      usePKCE:     true,
    },
    MS_DISCOVERY
  );

  useEffect(() => {
    if (msResponse?.type === 'success' && msRequest) {
      (async () => {
        setLoading(true);
        setConnStatus('Échange du code OAuth2…');
        try {
          const body = `client_id=${msClientId}&grant_type=authorization_code`
            + `&code=${encodeURIComponent(msResponse.params.code)}`
            + `&redirect_uri=${encodeURIComponent(msRedirectUri)}`
            + `&code_verifier=${encodeURIComponent(msRequest.codeVerifier)}`;
          const res = await fetch(MS_DISCOVERY.tokenEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body,
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error_description || 'Erreur token');
          await saveOutlookTokens({ accessToken: data.access_token, refreshToken: data.refresh_token });
          msTokenRef.current = data.access_token;
          setMsConnected(true);
          await loadOutlookEmails(data.access_token);
        } catch (e) {
          Alert.alert('Erreur Outlook', e.message);
        } finally {
          setLoading(false); setConnStatus('');
        }
      })();
    } else if (msResponse?.type === 'error') {
      Alert.alert('Erreur OAuth2', msResponse.error?.message || 'Connexion annulée');
    }
  }, [msResponse]);

  const loadOutlookEmails = async (token) => {
    setLoading(true); setConnStatus('Chargement des emails…');
    try {
      let accessToken = token || msTokenRef.current;
      let msgs;
      try {
        msgs = await fetchOutlookInbox(accessToken);
      } catch (e) {
        if (e.message === 'TOKEN_EXPIRED') {
          const { refreshToken } = await getOutlookTokens();
          const refreshed = await doRefreshToken(msClientId, refreshToken);
          await saveOutlookTokens(refreshed);
          msTokenRef.current = refreshed.accessToken;
          msgs = await fetchOutlookInbox(refreshed.accessToken);
        } else throw e;
      }
      setEmails(msgs);
      const sc = {};
      msgs.forEach(m => { sc[m.uid] = analyzeEmail({ subject: m.subject, sender: m.from }).score; });
      setScores(sc);
      setStep('emails');
    } catch (e) {
      Alert.alert('Erreur Outlook', e.message);
    } finally {
      setLoading(false); setConnStatus('');
    }
  };

  const disconnectOutlook = async () => {
    await clearOutlookTokens();
    msTokenRef.current = null;
    setMsConnected(false);
    setEmails([]); setScores({});
    setStep('presets');
  };

  const selectPreset = (key) => {
    const p = IMAP_PRESETS[key];
    setPreset(key);
    if (p.unsupported) { setStep('unsupported'); return; }
    if (p.useOAuth)    { setStep('outlook');     return; }
    setHost(p.host);
    setPort(String(p.port));
    setStep('form');
  };

  const connect = async () => {
    if (!host || !user || !pass) {
      Alert.alert('Champs requis', 'Veuillez remplir le serveur, l\'identifiant et le mot de passe.');
      return;
    }
    setLoading(true);
    setConnStatus('Initialisation…');
    try {
      const useAtom = IMAP_PRESETS[preset]?.useAtom || false;
      const client = useAtom
        ? new GmailAtomClient({ user, pass })
        : new IMAPClient({ host, port: parseInt(port), user, pass, starttls: IMAP_PRESETS[preset]?.starttls || false, tlsNoCheck: IMAP_PRESETS[preset]?.tlsNoCheck || false });
      client.setStatusCallback(setConnStatus);
      clientRef.current = client;
      await client.connect();
      await client.login();
      const total = await client.select('INBOX');
      const from = Math.max(1, total - 29);
      const msgs = await client.fetchHeaders(from, total);
      setEmails(msgs);

      // quick pre-scan
      const sc = {};
      msgs.forEach(m => {
        const r = analyzeEmail({ subject: m.subject, sender: m.from });
        sc[m.uid] = r.score;
      });
      setScores(sc);
      setStep('emails');
    } catch (e) {
      Alert.alert('Échec de connexion', e.message || 'Vérifiez vos identifiants et paramètres IMAP.');
    } finally {
      setLoading(false);
      setConnStatus('');
    }
  };

  const openEmail = async (email) => {
    setLoadingBody(email.uid);
    try {
      let body = email.body || '';
      if (preset === 'outlook' && email.msgId && msTokenRef.current) {
        body = await fetchOutlookBody(msTokenRef.current, email.msgId).catch(() => body);
      } else if (clientRef.current) {
        body = await clientRef.current.fetchBody(email.uid).catch(() => body);
      }
      onSelectEmail({ ...email, body });
    } catch (_) {
      onSelectEmail({ ...email, body: '' });
    } finally {
      setLoadingBody(null);
    }
  };

  const disconnect = async () => {
    await clientRef.current?.logout();
    clientRef.current = null;
    setStep('presets');
    setEmails([]);
    setScores({});
    setUser('');
    setPass('');
  };

  const filtered = query
    ? emails.filter(e =>
        (e.from || '').toLowerCase().includes(query.toLowerCase()) ||
        (e.subject || '').toLowerCase().includes(query.toLowerCase())
      )
    : emails;

  const styles = makeStyles(colors);

  // ── Yahoo unsupported ──
  if (step === 'unsupported') {
    return (
      <ScrollView contentContainerStyle={styles.scrollCenter}>
        <TouchableOpacity style={styles.backBtn} onPress={() => setStep('presets')}>
          <Ionicons name="arrow-back" size={18} color={colors.primary} />
          <Text style={styles.backText}>Changer de fournisseur</Text>
        </TouchableOpacity>
        <View style={[styles.formCard, { alignItems: 'center', gap: 14 }]}>
          <Ionicons name="close-circle" size={48} color={colors.danger} />
          <Text style={[styles.formTitle, { textAlign: 'center' }]}>Yahoo Mail non supporté</Text>
          <Text style={{ fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 20 }}>
            Yahoo ne fournit aucune API HTTPS pour lire les emails. La connexion IMAP directe est bloquée sur Android.
          </Text>
          <View style={{ backgroundColor: colors.primaryLight + '33', borderRadius: 12, padding: 14, width: '100%' }}>
            <Text style={{ fontSize: 13, color: colors.textPrimary, fontWeight: '700', marginBottom: 6 }}>Alternative :</Text>
            <Text style={{ fontSize: 13, color: colors.textSecondary, lineHeight: 20 }}>
              Copiez le contenu de votre email Yahoo et collez-le dans l'onglet <Text style={{ fontWeight: '700', color: colors.primary }}>Saisie manuelle</Text>.
            </Text>
          </View>
        </View>
      </ScrollView>
    );
  }

  // ── Outlook OAuth2 ──
  if (step === 'outlook') {
    return (
      <ScrollView contentContainerStyle={styles.scrollCenter}>
        <TouchableOpacity style={styles.backBtn} onPress={() => setStep('presets')}>
          <Ionicons name="arrow-back" size={18} color={colors.primary} />
          <Text style={styles.backText}>Changer de fournisseur</Text>
        </TouchableOpacity>
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>Outlook / Hotmail</Text>

          {/* Client ID */}
          <Text style={styles.fieldLabel}>Azure Application (Client) ID</Text>
          <Text style={[styles.fieldLabel, { fontWeight: '400', marginBottom: 8, fontSize: 11 }]}>
            portal.azure.com → App registrations → Nouvelle app → copiez l'Application ID
          </Text>
          <View style={styles.fieldRow}>
            <Ionicons name="key-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={styles.fieldInput}
              value={msClientIdInput || msClientId}
              onChangeText={setMsClientIdInput}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none" autoCorrect={false}
            />
          </View>

          {loading && connStatus ? (
            <View style={[styles.statusBar, { marginTop: 12 }]}>
              <ActivityIndicator size="small" color={colors.secondary} />
              <Text style={styles.statusText}>{connStatus}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.connectBtn, { marginTop: 16 }, loading && { opacity: 0.7 }]}
            disabled={loading}
            onPress={async () => {
              const id = (msClientIdInput || msClientId).trim();
              if (!id) { Alert.alert('Client ID requis', 'Entrez votre Azure Application Client ID.'); return; }
              await saveOutlookClientId(id);
              setMsClientId(id);
              if (msConnected) {
                await loadOutlookEmails();
              } else {
                msPromptAsync();
              }
            }}
          >
            {loading
              ? <ActivityIndicator color={colors.textWhite} />
              : <>
                  <Ionicons name="logo-microsoft" size={20} color={colors.textWhite} />
                  <Text style={styles.connectBtnText}>
                    {msConnected ? 'Charger les emails' : 'Se connecter avec Microsoft'}
                  </Text>
                </>
            }
          </TouchableOpacity>

          {msConnected && (
            <TouchableOpacity style={styles.btnDelete} onPress={disconnectOutlook}>
              <Ionicons name="log-out-outline" size={15} color={colors.danger} />
              <Text style={styles.btnDeleteText}>Déconnecter Outlook</Text>
            </TouchableOpacity>
          )}

          <View style={[styles.imapNote, { marginTop: 16 }]}>
            <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
            <Text style={styles.imapNoteText}>
              Dans Azure AD → App registrations :{'\n'}
              • Type : "Comptes dans tout annuaire + comptes Microsoft personnels"{'\n'}
              • Redirection : Mobile/Desktop → <Text style={{ fontFamily: 'monospace' }}>guardmsg://</Text>{'\n'}
              • Permissions API : Microsoft Graph → Mail.Read (délégué)
            </Text>
          </View>
        </View>
      </ScrollView>
    );
  }

  // ── Presets screen ──
  if (step === 'presets') {
    return (
      <ScrollView contentContainerStyle={styles.scrollCenter}>
        <View style={styles.connectHero}>
          <Ionicons name="mail-open" size={52} color={colors.secondary} />
          <Text style={styles.connectTitle}>Connectez votre boîte mail</Text>
          <Text style={styles.connectSub}>Choisissez votre fournisseur pour analyser vos emails directement.</Text>
        </View>
        <View style={styles.presetGrid}>
          {Object.entries(IMAP_PRESETS).map(([key, p]) => (
            <TouchableOpacity key={key} style={styles.presetCard} onPress={() => selectPreset(key)} activeOpacity={0.8}>
              <Ionicons name="mail" size={22} color={colors.secondary} />
              <Text style={styles.presetLabel}>{p.label}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.imapNote}>
          <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
          <Text style={styles.imapNoteText}>
            Pour Gmail : activez l'accès IMAP dans les paramètres et utilisez un mot de passe d'application (2FA requis).
          </Text>
        </View>
      </ScrollView>
    );
  }

  // ── Form screen ──
  if (step === 'form') {
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollCenter} keyboardShouldPersistTaps="handled">
          <TouchableOpacity style={styles.backBtn} onPress={() => setStep('presets')}>
            <Ionicons name="arrow-back" size={18} color={colors.primary} />
            <Text style={styles.backText}>Changer de fournisseur</Text>
          </TouchableOpacity>

          {/* Gmail-specific guide */}
          {preset === 'gmail' && (
            <View style={styles.gmailGuide}>
              <Text style={styles.gmailGuideTitle}>⚠️ Gmail — 2 étapes obligatoires</Text>
              {[
                '① Activer l\'accès IMAP dans Gmail :',
                '   Gmail (navigateur) → Paramètres ⚙️ → Voir tous les paramètres → onglet "Transfert et POP/IMAP" → Activer IMAP → Enregistrer',
                '② Créer un Mot de passe d\'application :',
                '   myaccount.google.com → Sécurité → Mots de passe des applications → Créer (nom : GuardMsg)',
                '   → Saisissez le mot de passe à 16 caractères ci-dessous (les espaces sont ignorés automatiquement)',
              ].map((s, i) => (
                <Text key={i} style={[styles.gmailStep, s.startsWith('①') || s.startsWith('②') ? { fontWeight: '800', marginTop: i > 0 ? 6 : 0 } : {}]}>{s}</Text>
              ))}
            </View>
          )}

          <View style={styles.formCard}>
            <Text style={styles.formTitle}>{IMAP_PRESETS[preset || 'custom']?.label}</Text>

            {/* Host */}
            <Text style={styles.fieldLabel}>Serveur IMAP</Text>
            <View style={styles.fieldRow}>
              <Ionicons name="server-outline" size={18} color={colors.textMuted} />
              <TextInput style={styles.fieldInput} value={host} onChangeText={setHost}
                placeholder="imap.exemple.com" placeholderTextColor={colors.textMuted}
                autoCapitalize="none" autoCorrect={false} />
            </View>

            {/* Port */}
            <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Port</Text>
            <View style={styles.fieldRow}>
              <Ionicons name="git-branch-outline" size={18} color={colors.textMuted} />
              <TextInput style={styles.fieldInput} value={port} onChangeText={setPort}
                placeholder="993" placeholderTextColor={colors.textMuted} keyboardType="numeric" />
            </View>

            {/* User */}
            <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Adresse email</Text>
            <View style={styles.fieldRow}>
              <Ionicons name="at-circle-outline" size={18} color={colors.textMuted} />
              <TextInput style={styles.fieldInput} value={user} onChangeText={setUser}
                placeholder="vous@exemple.com" placeholderTextColor={colors.textMuted}
                keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
            </View>

            {/* Password */}
            <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Mot de passe</Text>
            <View style={styles.fieldRow}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
              <TextInput style={[styles.fieldInput, { flex: 1 }]} value={pass} onChangeText={setPass}
                placeholder="••••••••" placeholderTextColor={colors.textMuted}
                secureTextEntry={!showPass} autoCapitalize="none" autoCorrect={false} />
              <TouchableOpacity onPress={() => setShowPass(v => !v)}>
                <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.sslRow}>
              <Ionicons name="shield-checkmark-outline" size={16} color={colors.safe} />
              <Text style={styles.sslText}>Connexion chiffrée TLS/SSL</Text>
            </View>
          </View>

          {loading && connStatus ? (
            <View style={styles.statusBar}>
              <ActivityIndicator size="small" color={colors.secondary} />
              <Text style={styles.statusText}>{connStatus}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.connectBtn, loading && { opacity: 0.7 }]}
            onPress={connect} disabled={loading}
          >
            {loading
              ? <ActivityIndicator color={colors.textWhite} />
              : <>
                  <Ionicons name="cloud-download-outline" size={20} color={colors.textWhite} />
                  <Text style={styles.connectBtnText}>Se connecter et charger</Text>
                </>
            }
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ── Emails list ──
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.inboxTopBar}>
        <View style={styles.searchRow}>
          <Ionicons name="search-outline" size={16} color={colors.textMuted} />
          <TextInput style={styles.searchInput} value={query} onChangeText={setQuery}
            placeholder="Rechercher…" placeholderTextColor={colors.textMuted} />
          {query ? <TouchableOpacity onPress={() => setQuery('')}>
            <Ionicons name="close-circle" size={16} color={colors.textMuted} />
          </TouchableOpacity> : null}
        </View>
        <TouchableOpacity style={styles.disconnectBtn} onPress={disconnect}>
          <Ionicons name="log-out-outline" size={16} color={colors.danger} />
        </TouchableOpacity>
      </View>

      <View style={styles.inboxMeta}>
        <Text style={styles.inboxMetaText}>{filtered.length} email{filtered.length > 1 ? 's' : ''} — {user}</Text>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={item => item.uid?.toString()}
        renderItem={({ item }) => {
          const sc = scores[item.uid] || 0;
          const isLoading = loadingBody === item.uid;
          return (
            <TouchableOpacity style={styles.emailCard} onPress={() => openEmail(item)} activeOpacity={0.8}>
              <View style={styles.emailAvatarWrap}>
                <View style={[styles.emailAvatar, { backgroundColor: colors.secondaryLight + '55' }]}>
                  <Text style={styles.emailAvatarText}>
                    {(item.from || '?').charAt(0).toUpperCase()}
                  </Text>
                </View>
                {sc > 0 && <Text style={styles.emailScoreDot}>{riskDot(sc)}</Text>}
              </View>
              <View style={styles.emailMeta}>
                <View style={styles.emailTopRow}>
                  <Text style={styles.emailFrom} numberOfLines={1}>{item.from || 'Inconnu'}</Text>
                  <Text style={styles.emailDate}>{formatDate(item.date)}</Text>
                </View>
                <Text style={styles.emailSubject} numberOfLines={1}>{item.subject || '(sans objet)'}</Text>
              </View>
              {isLoading
                ? <ActivityIndicator size="small" color={colors.secondary} />
                : <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              }
            </TouchableOpacity>
          );
        }}
        contentContainerStyle={{ paddingBottom: 30 }}
        ListEmptyComponent={
          <View style={styles.centerBox}>
            <Ionicons name="mail-outline" size={48} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucun email trouvé</Text>
          </View>
        }
      />
    </View>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────
export default function EmailCheckerScreen() {
  const { colors } = useTheme();
  const [tab, setTab]     = useState('inbox');
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody]   = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);

  const analyze = async (s, subj, b) => {
    const _s = s ?? sender; const _subj = subj ?? subject; const _b = b ?? body;
    if (!_b.trim() && !_subj.trim()) return;
    setLoading(true);
    await new Promise(r => setTimeout(r, 350));
    const res = analyzeEmail({ sender: _s, subject: _subj, body: _b });
    setResult(res);
    await saveToHistory({ type: 'email', sender: _s, subject: _subj, preview: _b.slice(0, 80), ...res });
    setLoading(false);
  };

  const handleSelectEmail = (email) => {
    setSender(email.from || '');
    setSubject(email.subject || '');
    setBody(email.body || '');
    setResult(null);
    setTab('manual');
    setTimeout(() => analyze(email.from || '', email.subject || '', email.body || ''), 100);
  };

  const analyzeAI = async () => {
    const content = `${subject}\n\n${body}`.trim();
    if (!content) return;
    setAiLoading(true);
    setAiError(null);
    setAiResult(null);
    try {
      const res = await analyzeWithAI(content, 'email', { sender: sender.trim(), subject: subject.trim() });
      setAiResult(res);
    } catch (e) {
      setAiError(e.message);
    } finally {
      setAiLoading(false);
    }
  };

  const reset = () => { setSender(''); setSubject(''); setBody(''); setResult(null); setAiResult(null); setAiError(null); };

  const styles = makeStyles(colors);

  return (
    <View style={styles.root}>
      {/* Tab switcher */}
      <View style={styles.tabBar}>
        <TouchableOpacity style={[styles.tabBtn, tab === 'inbox' && styles.tabBtnActive]} onPress={() => setTab('inbox')}>
          <Ionicons name="mail-open-outline" size={16} color={tab === 'inbox' ? colors.secondary : colors.tabInactive} />
          <Text style={[styles.tabLabel, tab === 'inbox' && { color: colors.secondary }]}>Boîte mail</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabBtn, tab === 'manual' && styles.tabBtnActive]} onPress={() => setTab('manual')}>
          <Ionicons name="create-outline" size={16} color={tab === 'manual' ? colors.secondary : colors.tabInactive} />
          <Text style={[styles.tabLabel, tab === 'manual' && { color: colors.secondary }]}>Saisie manuelle</Text>
        </TouchableOpacity>
      </View>

      {/* Inbox tab */}
      {tab === 'inbox' && <InboxTab onSelectEmail={handleSelectEmail} />}

      {/* Manual tab */}
      {tab === 'manual' && (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.scrollPadded} keyboardShouldPersistTaps="handled">
            <View style={styles.formCard}>
              <Text style={styles.fieldLabel}>Expéditeur</Text>
              <View style={styles.fieldRow}>
                <Ionicons name="at-circle-outline" size={18} color={colors.textMuted} />
                <TextInput style={styles.fieldInput} value={sender} onChangeText={setSender}
                  placeholder="nom@domaine.com" placeholderTextColor={colors.textMuted}
                  keyboardType="email-address" autoCapitalize="none" />
              </View>

              <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Objet</Text>
              <View style={styles.fieldRow}>
                <Ionicons name="text-outline" size={18} color={colors.textMuted} />
                <TextInput style={styles.fieldInput} value={subject} onChangeText={setSubject}
                  placeholder="Sujet de l'email" placeholderTextColor={colors.textMuted} />
              </View>

              <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Corps *</Text>
              <View style={styles.textAreaWrap}>
                <TextInput style={styles.textArea} value={body} onChangeText={setBody}
                  placeholder="Contenu de l'email…" placeholderTextColor={colors.textMuted}
                  multiline numberOfLines={8} textAlignVertical="top" />
              </View>
              <Text style={styles.charCount}>{body.length} caractères</Text>
            </View>

            <View style={styles.btnRow}>
              <TouchableOpacity style={[styles.btnReset, { borderColor: colors.secondaryLight }]} onPress={reset}>
                <Ionicons name="refresh-outline" size={18} color={colors.secondary} />
                <Text style={[styles.btnResetText, { color: colors.secondary }]}>Effacer</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnAnalyze, { backgroundColor: colors.secondary }, !(body.trim() || subject.trim()) && styles.btnDisabled]}
                onPress={() => analyze()} disabled={!(body.trim() || subject.trim()) || loading}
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
                  </View>
                )}

                {/* AI Analysis */}
                <TouchableOpacity
                  style={[styles.btnAi, aiLoading && { opacity: 0.7 }]}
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
  tabBtnActive: { borderBottomWidth: 2, borderBottomColor: colors.secondary },
  tabLabel: { fontSize: 13, fontWeight: '600', color: colors.tabInactive },

  // Presets / connect
  scrollCenter: { padding: 20, paddingBottom: 40 },
  connectHero: { alignItems: 'center', paddingVertical: 24, gap: 10 },
  connectTitle: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  connectSub: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  presetGrid: { gap: 10 },
  presetCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: colors.surface, borderRadius: 14, padding: 16,
    borderWidth: 1.5, borderColor: colors.border,
  },
  presetLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  imapNote: {
    flexDirection: 'row', gap: 8, marginTop: 20,
    backgroundColor: colors.primaryLight + '33', borderRadius: 12, padding: 14,
    borderWidth: 1.5, borderColor: colors.primaryLight,
  },
  imapNoteText: { flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 18 },

  // Form
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16 },
  backText: { fontSize: 14, color: colors.primary, fontWeight: '600' },
  formCard: {
    backgroundColor: colors.surface, borderRadius: 18, padding: 18, marginBottom: 16,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 5, elevation: 2,
  },
  formTitle: { fontSize: 17, fontWeight: '800', color: colors.textPrimary, marginBottom: 16 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 8 },
  fieldRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.background, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10,
    borderWidth: 1.5, borderColor: colors.border,
  },
  fieldInput: { flex: 1, fontSize: 14, color: colors.textPrimary },
  sslRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 },
  sslText: { fontSize: 12, color: colors.safe, fontWeight: '600' },
  connectBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: colors.secondary, borderRadius: 16, paddingVertical: 16,
    shadowColor: colors.secondary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 6, elevation: 5,
  },
  connectBtnText: { fontSize: 16, fontWeight: '700', color: colors.textWhite },
  gmailGuide: {
    backgroundColor: '#FFF8E1', borderRadius: 14, padding: 14, marginBottom: 14,
    borderWidth: 1.5, borderColor: '#F0D98A', gap: 6,
  },
  gmailGuideTitle: { fontSize: 13, fontWeight: '800', color: '#8A6A00', marginBottom: 4 },
  gmailStep: { fontSize: 12, color: '#6A5200', lineHeight: 19 },
  statusBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.secondaryLight + '44', borderRadius: 12, padding: 12, marginBottom: 12,
  },
  statusText: { fontSize: 13, color: colors.secondary, fontWeight: '600', flex: 1 },

  // Inbox list
  inboxTopBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.divider },
  searchRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.background, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, fontSize: 13, color: colors.textPrimary },
  disconnectBtn: { padding: 8 },
  inboxMeta: { paddingHorizontal: 16, paddingVertical: 6 },
  inboxMetaText: { fontSize: 12, color: colors.textMuted },

  emailCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: colors.surface, marginHorizontal: 12, marginTop: 8,
    borderRadius: 14, padding: 14,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 3, elevation: 2,
  },
  emailAvatarWrap: { position: 'relative' },
  emailAvatar: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  emailAvatarText: { fontSize: 17, fontWeight: '700', color: colors.secondary },
  emailScoreDot: { position: 'absolute', bottom: -4, right: -4, fontSize: 14 },
  emailMeta: { flex: 1 },
  emailTopRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
  emailFrom: { fontSize: 13, fontWeight: '700', color: colors.textPrimary, flex: 1 },
  emailDate: { fontSize: 11, color: colors.textMuted, marginLeft: 8 },
  emailSubject: { fontSize: 13, color: colors.textSecondary },

  centerBox: { alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  emptyText: { fontSize: 15, color: colors.textMuted },

  // Manual tab
  scrollPadded: { padding: 16, paddingBottom: 40 },
  textAreaWrap: { backgroundColor: colors.background, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, padding: 12 },
  textArea: { fontSize: 14, color: colors.textPrimary, minHeight: 150 },
  charCount: { fontSize: 11, color: colors.textMuted, textAlign: 'right', marginTop: 6 },
  btnRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  btnReset: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.surface, borderRadius: 14, paddingVertical: 14,
    borderWidth: 2,
  },
  btnResetText: { fontSize: 15, fontWeight: '600' },
  btnAnalyze: {
    flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderRadius: 14, paddingVertical: 14,
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 6, elevation: 5,
  },
  btnDisabled: { opacity: 0.5, elevation: 0, shadowOpacity: 0 },
  btnAnalyzeText: { fontSize: 15, fontWeight: '700', color: colors.textWhite },
  btnDelete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, marginTop: 4 },
  btnDeleteText: { fontSize: 13, color: colors.danger, fontWeight: '600' },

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
});
