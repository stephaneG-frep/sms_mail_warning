import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';

function ScoreBar({ score, color, colors }) {
  return (
    <View style={{ height: 6, backgroundColor: colors.divider, borderRadius: 3, marginBottom: 14, overflow: 'hidden' }}>
      <View style={{ height: '100%', borderRadius: 3, width: `${score}%`, backgroundColor: color }} />
    </View>
  );
}

export default function AiAnalysisCard({ loading, result, error }) {
  const { colors } = useTheme();

  const VERDICT_CONFIG = {
    'sûr':      { color: colors.safe,    bg: colors.safeBg,    border: colors.safeLight,   icon: 'shield-checkmark' },
    'suspect':  { color: colors.warning, bg: colors.warningBg, border: colors.warningLight, icon: 'warning' },
    'dangereux':{ color: colors.danger,  bg: colors.dangerBg,  border: colors.dangerLight,  icon: 'skull' },
  };

  const styles = makeStyles(colors);

  if (loading) {
    return (
      <View style={styles.card}>
        <View style={styles.header}>
          <Ionicons name="sparkles" size={18} color={colors.primary} />
          <Text style={styles.headerTitle}>Analyse IA en cours…</Text>
        </View>
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.loadingText}>Claude analyse le message…</Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.card, styles.errorCard]}>
        <View style={styles.header}>
          <Ionicons name="sparkles" size={18} color={colors.primary} />
          <Text style={styles.headerTitle}>Analyse IA</Text>
        </View>
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={22} color={colors.danger} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      </View>
    );
  }

  if (!result) return null;

  const cfg = VERDICT_CONFIG[result.verdict] || VERDICT_CONFIG['suspect'];
  const score = Math.min(100, Math.max(0, result.score_risque || 0));

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Ionicons name="sparkles" size={18} color={colors.primary} />
        <Text style={styles.headerTitle}>Analyse IA — Claude</Text>
      </View>

      <View style={[styles.verdictBadge, { backgroundColor: cfg.bg, borderColor: cfg.border }]}>
        <Ionicons name={cfg.icon} size={22} color={cfg.color} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.verdictLabel, { color: cfg.color }]}>
            {result.verdict.charAt(0).toUpperCase() + result.verdict.slice(1)}
          </Text>
          <Text style={styles.verdictSub}>{result.résumé}</Text>
        </View>
        <Text style={[styles.scoreText, { color: cfg.color }]}>{score}</Text>
      </View>

      <ScoreBar score={score} color={cfg.color} colors={colors} />

      {result.signaux_rouges?.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Signaux détectés par l'IA</Text>
          {result.signaux_rouges.map((flag, i) => (
            <View key={i} style={styles.flagRow}>
              <Ionicons name="alert-circle" size={14} color={cfg.color} />
              <Text style={styles.flagText}>{flag}</Text>
            </View>
          ))}
        </View>
      )}

      {result.recommandations?.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recommandations</Text>
          {result.recommandations.map((rec, i) => (
            <View key={i} style={styles.recRow}>
              <Ionicons name="checkmark-circle" size={14} color={colors.safe} />
              <Text style={styles.recText}>{rec}</Text>
            </View>
          ))}
        </View>
      )}

      <Text style={styles.poweredBy}>Propulsé par Claude Opus (Anthropic)</Text>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  card: {
    backgroundColor: colors.surface, borderRadius: 18, padding: 16, marginBottom: 16,
    borderWidth: 1.5, borderColor: colors.primaryLight,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 5, elevation: 3,
  },
  errorCard: { borderColor: colors.dangerLight },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  headerTitle: { fontSize: 14, fontWeight: '800', color: colors.primary },
  loadingBox: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  loadingText: { fontSize: 13, color: colors.textSecondary },
  errorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  errorText: { flex: 1, fontSize: 13, color: colors.danger, lineHeight: 19 },
  verdictBadge: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    borderRadius: 14, padding: 14, borderWidth: 1.5, marginBottom: 10,
  },
  verdictLabel: { fontSize: 15, fontWeight: '800' },
  verdictSub: { fontSize: 12, color: colors.textSecondary, lineHeight: 17, marginTop: 2 },
  scoreText: { fontSize: 22, fontWeight: '900', minWidth: 32, textAlign: 'right' },
  section: { marginTop: 4, marginBottom: 8 },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: colors.textMuted, marginBottom: 7, textTransform: 'uppercase', letterSpacing: 0.5 },
  flagRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 5 },
  flagText: { flex: 1, fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  recRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 5 },
  recText: { flex: 1, fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  poweredBy: { fontSize: 10, color: colors.textMuted, textAlign: 'right', marginTop: 8 },
});
