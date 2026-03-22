import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';

export default function HomeScreen({ navigation }) {
  const { colors } = useTheme();

  const features = [
    { icon: 'chatbubble-ellipses', color: colors.primary, bg: colors.primaryLight + '44', title: 'Analyser un SMS', sub: 'Détectez fraudes, phishing et spam dans vos messages', screen: 'SMS' },
    { icon: 'mail',               color: colors.secondary, bg: colors.secondaryLight + '44', title: 'Analyser un Email', sub: 'Vérifiez expéditeur, objet et corps d\'un email', screen: 'Email' },
    { icon: 'time',               color: colors.warning,   bg: colors.warningLight + '44',   title: 'Historique',       sub: 'Retrouvez toutes vos analyses passées',           screen: 'Historique' },
  ];

  const stats = [
    { label: 'Patterns détectés', value: '30+', icon: 'shield-checkmark', color: colors.primary },
    { label: 'Catégories', value: '9', icon: 'layers', color: colors.secondary },
    { label: 'Langues', value: 'FR', icon: 'globe', color: colors.safe },
  ];

  const styles = makeStyles(colors);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.scroll}>
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Ionicons name="shield" size={48} color={colors.primary} />
        </View>
        <Text style={styles.heroTitle}>GuardMsg</Text>
        <Text style={styles.heroSub}>
          Analysez vos SMS et emails pour détecter fraudes, phishing et arnaques en quelques secondes.
        </Text>
      </View>

      <View style={styles.statsRow}>
        {stats.map((s, i) => (
          <View key={i} style={styles.statCard}>
            <Ionicons name={s.icon} size={20} color={s.color} />
            <Text style={[styles.statValue, { color: s.color }]}>{s.value}</Text>
            <Text style={styles.statLabel}>{s.label}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.sectionLabel}>Que voulez-vous faire ?</Text>
      {features.map((f, i) => (
        <TouchableOpacity key={i} style={styles.featureCard} onPress={() => navigation.navigate(f.screen)} activeOpacity={0.85}>
          <View style={[styles.featureIconWrap, { backgroundColor: f.bg }]}>
            <Ionicons name={f.icon} size={26} color={f.color} />
          </View>
          <View style={styles.featureText}>
            <Text style={styles.featureTitle}>{f.title}</Text>
            <Text style={styles.featureSub}>{f.sub}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </TouchableOpacity>
      ))}

      <View style={styles.banner}>
        <Ionicons name="information-circle" size={20} color={colors.primary} />
        <Text style={styles.bannerText}>
          GuardMsg utilise une analyse heuristique basée sur des patterns. Il ne remplace pas un antivirus ou un expert en sécurité.
        </Text>
      </View>
    </ScrollView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: 16, paddingBottom: 40 },
  hero: {
    backgroundColor: colors.surface, borderRadius: 20, padding: 28,
    alignItems: 'center', marginBottom: 16,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 8, elevation: 4,
  },
  heroIcon: {
    width: 80, height: 80, borderRadius: 24,
    backgroundColor: colors.primaryLight + '44', alignItems: 'center', justifyContent: 'center', marginBottom: 14,
  },
  heroTitle: { fontSize: 28, fontWeight: '800', color: colors.textPrimary, letterSpacing: 0.5, marginBottom: 8 },
  heroSub: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', lineHeight: 21 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  statCard: {
    flex: 1, backgroundColor: colors.surface, borderRadius: 14, padding: 14,
    alignItems: 'center', gap: 4,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2,
  },
  statValue: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 10, color: colors.textMuted, textAlign: 'center' },
  sectionLabel: { fontSize: 14, fontWeight: '700', color: colors.textSecondary, marginBottom: 12, textTransform: 'uppercase', letterSpacing: 0.8 },
  featureCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: colors.surface, borderRadius: 16, padding: 16, marginBottom: 12,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 5, elevation: 2,
  },
  featureIconWrap: { width: 50, height: 50, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  featureText: { flex: 1 },
  featureTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 3 },
  featureSub: { fontSize: 12, color: colors.textSecondary, lineHeight: 17 },
  banner: {
    flexDirection: 'row', gap: 10, alignItems: 'flex-start',
    backgroundColor: colors.primaryLight + '33', borderRadius: 14, padding: 14,
    borderWidth: 1.5, borderColor: colors.primaryLight,
  },
  bannerText: { flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
});
