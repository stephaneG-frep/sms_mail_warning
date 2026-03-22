import 'react-native-gesture-handler';
import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { Ionicons } from '@expo/vector-icons';
import { TouchableOpacity } from 'react-native';

import HomeScreen         from './src/screens/HomeScreen';
import SmsCheckerScreen   from './src/screens/SmsCheckerScreen';
import EmailCheckerScreen from './src/screens/EmailCheckerScreen';
import HistoryScreen      from './src/screens/HistoryScreen';
import AiSettingsScreen   from './src/screens/AiSettingsScreen';
import ChatbotScreen      from './src/screens/ChatbotScreen';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';

const Drawer = createDrawerNavigator();

const screens = [
  { name: 'Accueil',    component: HomeScreen,         title: 'GuardMsg',        icon: 'home' },
  { name: 'SMS',        component: SmsCheckerScreen,   title: 'Analyser SMS',    icon: 'chatbubble-ellipses' },
  { name: 'Email',      component: EmailCheckerScreen, title: 'Analyser Email',  icon: 'mail' },
  { name: 'Chatbot',    component: ChatbotScreen,      title: 'Assistant GuardBot', icon: 'shield-checkmark' },
  { name: 'Historique', component: HistoryScreen,      title: 'Historique',      icon: 'time' },
  { name: 'Paramètres', component: AiSettingsScreen,   title: 'IA & Paramètres', icon: 'sparkles' },
];

function AppNavigator() {
  const { colors, themeName, toggleTheme } = useTheme();

  return (
    <>
      <StatusBar style={themeName === 'danger' ? 'light' : 'dark'} backgroundColor={colors.surface} />
      <Drawer.Navigator
        screenOptions={({ route, navigation }) => ({
          headerStyle: {
            backgroundColor: colors.surface,
            elevation: 0,
            shadowOpacity: 0,
            borderBottomWidth: 1,
            borderBottomColor: colors.divider,
          },
          headerTitleStyle: {
            fontWeight: '700',
            fontSize: 17,
            color: colors.textPrimary,
          },
          headerLeft: () => (
            <TouchableOpacity onPress={() => navigation.toggleDrawer()} style={{ marginLeft: 16 }}>
              <Ionicons name="menu" size={26} color={colors.primary} />
            </TouchableOpacity>
          ),
          headerRight: () => (
            <TouchableOpacity onPress={toggleTheme} style={{ marginRight: 16 }}>
              <Ionicons
                name={themeName === 'danger' ? 'sunny' : 'moon'}
                size={22}
                color={colors.primary}
              />
            </TouchableOpacity>
          ),
          drawerStyle: {
            backgroundColor: colors.surface,
            width: 260,
          },
          drawerActiveTintColor: colors.primary,
          drawerInactiveTintColor: colors.textSecondary,
          drawerActiveBackgroundColor: colors.background,
          drawerLabelStyle: {
            fontWeight: '600',
            fontSize: 15,
          },
          drawerIcon: ({ focused, color, size }) => {
            const screen = screens.find(s => s.name === route.name);
            const iconName = screen ? (focused ? screen.icon : `${screen.icon}-outline`) : 'ellipse';
            return <Ionicons name={iconName} size={size} color={color} />;
          },
        })}
      >
        {screens.map(({ name, component, title }) => (
          <Drawer.Screen key={name} name={name} component={component} options={{ title }} />
        ))}
      </Drawer.Navigator>
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <NavigationContainer>
        <AppNavigator />
      </NavigationContainer>
    </ThemeProvider>
  );
}
