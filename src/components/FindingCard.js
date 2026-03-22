import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';

const CATEGORY_COLORS = {
  phishing:      { bg: '#F0E8FF', border: '#C4B0E0', text: '#6A4494' },
  scam:          { bg: '#FAECEC', border: '#EAA5A5', text: '#A03A3A' },
  fraud:         { bg: '#FAECEC', border: '#EAA5A5', text: '#A03A3A' },
  lottery:       { bg: '#FFF3E0', border: '#F2C9A8', text: '#9A5B1A' },
  pressure:      { bg: '#FFF8E1', border: '#F0D98A', text: '#8A6A00' },
  identity:      { bg: '#FAECEC', border: '#EAA5A5', text: '#A03A3A' },
  link:          { bg: '#E8F4FD', border: '#A8CFE8', text: '#1A5F8A' },
  impersonation: { bg: '#F3E8FD', border: '#CBA8E8', text: '#6A2A94' },
  spam:          { bg: '#F0F0F0', border: '#C8C8C8', text: '#555555' },
};

const IONICON_MAP = {
  phishing:      'fish-outline',
  scam:          'alert-circle-outline',
  fraud:         'shield-outline',
  lottery:       'ticket-outline',
  pressure:      'time-outline',
  identity:      'lock-closed-outline',
  link:          'link-outline',
  impersonation: 'person-outline',
  spam:          'mail-unread-outline',
};

export default function FindingCard({ finding }) {
  const palette = CATEGORY_COLORS[finding.category] || CATEGORY_COLORS.spam;
  const iconName = IONICON_MAP[finding.category] || 'warning-outline';

  return (
    <View style={[styles.card, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <View style={[styles.iconWrap, { backgroundColor: palette.border }]}>
        <Ionicons name={iconName} size={18} color={palette.text} />
      </View>
      <View style={styles.content}>
        <Text style={[styles.label, { color: palette.text }]}>{finding.label}</Text>
        <Text style={[styles.category, { color: palette.text + 'AA' }]}>{finding.categoryLabel}</Text>
      </View>
      <View style={[styles.scoreBadge, { backgroundColor: palette.border }]}>
        <Text style={[styles.scoreText, { color: palette.text }]}>+{finding.score}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { flex: 1 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 2 },
  category: { fontSize: 11, fontWeight: '400' },
  scoreBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  scoreText: { fontSize: 12, fontWeight: '700' },
});
