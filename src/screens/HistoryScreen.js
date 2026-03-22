import React, { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { getHistory, clearHistory } from '../utils/history';
import { useTheme } from '../theme/ThemeContext';

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function RiskBadge({ riskLevel, riskLabel, riskColor }) {
  return (
    <View style={[{ borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: riskColor + '22', borderColor: riskColor + '55' }]}>
      <Text style={[{ fontSize: 11, fontWeight: '700', color: riskColor }]}>{riskLabel}</Text>
    </View>
  );
}

export default function HistoryScreen() {
  const { colors } = useTheme();
  const [history, setHistory] = useState([]);

  useFocusEffect(
    useCallback(() => {
      getHistory().then(setHistory);
    }, [])
  );

  const handleClear = () => {
    Alert.alert('Effacer l\'historique', 'Supprimer toutes les analyses ? Cette action est irréversible.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer', style: 'destructive',
        onPress: async () => { await clearHistory(); setHistory([]); },
      },
    ]);
  };

  const styles = makeStyles(colors);

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <Text style={styles.topTitle}>Historique</Text>
        {history.length > 0 && (
          <TouchableOpacity onPress={handleClear} style={styles.clearBtn}>
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
            <Text style={styles.clearText}>Tout supprimer</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {history.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="time-outline" size={64} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Aucune analyse</Text>
            <Text style={styles.emptySub}>Les résultats de vos analyses SMS et email apparaîtront ici.</Text>
          </View>
        ) : (
          history.map((entry) => (
            <View key={entry.id} style={styles.entryCard}>
              <View style={styles.entryHeader}>
                <View style={[styles.typeIcon, { backgroundColor: entry.type === 'sms' ? colors.primaryLight + '55' : colors.secondaryLight + '55' }]}>
                  <Ionicons
                    name={entry.type === 'sms' ? 'chatbubble-ellipses' : 'mail'}
                    size={18}
                    color={entry.type === 'sms' ? colors.primary : colors.secondary}
                  />
                </View>
                <View style={styles.entryMeta}>
                  <Text style={styles.entryType}>{entry.type === 'sms' ? 'SMS' : 'Email'}</Text>
                  {(entry.sender || entry.subject) && (
                    <Text style={styles.entrySender} numberOfLines={1}>
                      {entry.sender || entry.subject}
                    </Text>
                  )}
                </View>
                <RiskBadge riskLevel={entry.riskLevel} riskLabel={entry.riskLabel} riskColor={entry.riskColor} />
              </View>

              {entry.preview && (
                <Text style={styles.entryPreview} numberOfLines={2}>{entry.preview}</Text>
              )}

              <View style={styles.entryFooter}>
                <View style={styles.scoreRow}>
                  <Ionicons name="analytics-outline" size={13} color={colors.textMuted} />
                  <Text style={styles.entryScore}>Score : {entry.score}/100</Text>
                  {entry.totalFindings > 0 && (
                    <Text style={styles.entryFindings}>• {entry.totalFindings} signal{entry.totalFindings > 1 ? 'aux' : ''}</Text>
                  )}
                </View>
                <Text style={styles.entryDate}>{formatDate(entry.analyzedAt)}</Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8,
    backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.divider,
  },
  topTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  clearBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4 },
  clearText: { fontSize: 13, color: colors.danger, fontWeight: '600' },
  scroll: { padding: 16, paddingBottom: 40 },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingTop: 80, gap: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.textSecondary },
  emptySub: { fontSize: 14, color: colors.textMuted, textAlign: 'center', maxWidth: 260 },
  entryCard: {
    backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 12,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 5, elevation: 2,
  },
  entryHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  typeIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  entryMeta: { flex: 1 },
  entryType: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  entrySender: { fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  entryPreview: { fontSize: 13, color: colors.textSecondary, lineHeight: 19, marginBottom: 8 },
  entryFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  entryScore: { fontSize: 12, color: colors.textMuted },
  entryFindings: { fontSize: 12, color: colors.textMuted },
  entryDate: { fontSize: 11, color: colors.textMuted },
});
