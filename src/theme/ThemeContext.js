import React, { createContext, useContext, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { pastelTheme, dangerTheme } from './themes';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [themeName, setThemeName] = useState('pastel');

  const toggleTheme = async () => {
    const next = themeName === 'pastel' ? 'danger' : 'pastel';
    setThemeName(next);
    await AsyncStorage.setItem('theme', next);
  };

  const colors = themeName === 'danger' ? dangerTheme : pastelTheme;

  return (
    <ThemeContext.Provider value={{ colors, themeName, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
