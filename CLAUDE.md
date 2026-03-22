# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**GuardMsg** — React Native (Expo) app for detecting phishing/scam in SMS and emails, with AI-powered analysis. Android-first (SMS reading requires Android permissions). UI language is French.

## Commands

```bash
# Start Expo dev server
npm start

# Run on Android (requires connected device or emulator)
npm run android

# Run on iOS
npm run ios

# Run in browser
npm run web
```

No test suite is configured. No linter config file is present.

## Architecture

### Analysis pipeline (two-stage)

Every SMS/email goes through two independent analysis layers:

1. **Heuristic engine** (`src/utils/fraudDetector.js`) — regex-based pattern matching, runs instantly and offline. Returns `{ score, riskLevel, riskLabel, riskColor, findings[] }`.

2. **AI engine** (`src/utils/aiAnalyzer.js`) — optional second pass, calls an external LLM API. Returns `{ verdict, score_risque, résumé, signaux_rouges[], recommandations[] }`. Triggered manually by the user after heuristic results are shown.

### AI provider system

`aiAnalyzer.js` supports 6 providers: OpenAI, Mistral, Claude, Perplexity, Gemini, Grok. The selected provider and all API keys are stored exclusively in `AsyncStorage` (never in code or env files). Keys are stored under `@guardmsg_apikey_<providerId>`. Adding a new provider requires: adding it to `PROVIDERS`, writing a `call<Provider>` fetch function, and wiring it into the `callers` dispatch map.

### Email clients

Two separate clients handle email:
- `src/utils/imapClient.js` — `IMAPClient` class (raw TCP/TLS via `react-native-tcp-socket`) for most providers, plus `GmailAtomClient` (HTTPS Atom feed) for Gmail.
- `src/utils/outlookClient.js` — Microsoft Graph API via OAuth2/PKCE (`expo-auth-session`). Tokens stored in AsyncStorage under `@guardmsg_outlook_*` keys.

### Theme system

`src/theme/ThemeContext.js` provides a `ThemeProvider` and `useTheme()` hook. Two themes: `pastelTheme` and `dangerTheme` (defined in `src/theme/themes.js`). All screens consume `colors` from `useTheme()` and call `makeStyles(colors)` locally — there are no global stylesheets.

### Data persistence

All persistence uses `AsyncStorage`. Key namespaces:
- `@guardmsg_ai_provider` — selected AI provider
- `@guardmsg_apikey_<id>` — per-provider API keys
- `@guardmsg_outlook_*` — Outlook OAuth tokens + client ID
- `fraud_check_history` — analysis history (max 50 entries, in `src/utils/history.js`)
- `theme` — current theme name

### Navigation

Drawer navigator (`@react-navigation/drawer`) defined in `App.js`. All screens are listed in the `screens` array — adding a screen means adding an entry there.

### Android-specific

SMS reading uses `react-native-get-sms-android` and requires `READ_SMS` permission granted at runtime. This feature is Android-only; the app gracefully shows a permission gate on that screen.
