import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

export default function RiskGauge({ score, riskLevel, riskLabel, riskColor }) {
  const { colors } = useTheme();
  const animWidth = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(animWidth, {
      toValue: score,
      duration: 800,
      useNativeDriver: false,
    }).start();
  }, [score]);

  const widthInterpolated = animWidth.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  const emoji = riskLevel === 'safe' ? '✅' : riskLevel === 'low' ? '⚠️' : riskLevel === 'medium' ? '🚨' : '🛑';
  const styles = makeStyles(colors);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.emoji}>{emoji}</Text>
        <View>
          <Text style={[styles.riskLabel, { color: riskColor }]}>{riskLabel}</Text>
          <Text style={styles.scoreText}>Score de risque : <Text style={{ fontWeight: '700', color: riskColor }}>{score}/100</Text></Text>
        </View>
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { width: widthInterpolated, backgroundColor: riskColor }]} />
        <View style={[styles.marker, { left: '30%', backgroundColor: '#D4C06A' }]} />
        <View style={[styles.marker, { left: '60%', backgroundColor: '#D4956A' }]} />
      </View>
      <View style={styles.labels}>
        <Text style={styles.labelText}>Sûr</Text>
        <Text style={styles.labelText}>Modéré</Text>
        <Text style={styles.labelText}>Danger</Text>
      </View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    backgroundColor: colors.surface, borderRadius: 18, padding: 20, marginBottom: 16,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 8, elevation: 4,
  },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, gap: 14 },
  emoji: { fontSize: 38 },
  riskLabel: { fontSize: 18, fontWeight: '700', marginBottom: 2 },
  scoreText: { fontSize: 13, color: colors.textSecondary },
  track: { height: 14, backgroundColor: colors.border, borderRadius: 7, overflow: 'hidden', position: 'relative' },
  fill: { height: '100%', borderRadius: 7 },
  marker: { position: 'absolute', top: 0, bottom: 0, width: 2, opacity: 0.5 },
  labels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  labelText: { fontSize: 11, color: colors.textMuted },
});
