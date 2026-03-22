import AsyncStorage from '@react-native-async-storage/async-storage';

const HISTORY_KEY = 'fraud_check_history';
const MAX_HISTORY = 50;

export async function saveToHistory(entry) {
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    const history = raw ? JSON.parse(raw) : [];
    history.unshift({ ...entry, id: Date.now().toString() });
    if (history.length > MAX_HISTORY) history.splice(MAX_HISTORY);
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch (_) {}
}

export async function getHistory() {
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (_) {
    return [];
  }
}

export async function clearHistory() {
  try {
    await AsyncStorage.removeItem(HISTORY_KEY);
  } catch (_) {}
}
