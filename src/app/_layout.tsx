import Ionicons from '@expo/vector-icons/Ionicons';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Platform, Pressable, Text, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { setLang, t } from '../i18n';
import { installErrorReporting, reportError } from '../lib/report';
import { registerServiceWorker } from '../lib/sw';
import { useHydrated } from '../lib/useHydrated';
import { useApp } from '../store/useApp';
import { C, Scheme, setScheme } from '../theme';

installErrorReporting();

export default function RootLayout() {
  useEffect(registerServiceWorker, []);
  // Load the icon font here so the static render registers it too: otherwise icons are
  // empty in the HTML but drawn on the client's first render, a hydration mismatch.
  useFonts(Ionicons.font);
  const hydrated = useHydrated();
  const system = useColorScheme();
  const pref = useApp((s) => s.settings.theme);
  const lang = useApp((s) => s.settings.lang);
  const scheme: Scheme = pref === 'system' ? (hydrated && system === 'dark' ? 'dark' : 'light') : pref;
  // Swap palette and language before anything below renders; the key re-renders the tree.
  setScheme(scheme);
  setLang(lang);
  // Screen readers pick their voice from this.
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = lang;
  }, [lang]);
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, primary: C.primary, background: C.bg, card: C.card, text: C.text, border: C.line } };

  return (
    <SafeAreaProvider>
      <ThemeProvider value={navTheme}>
        <View key={`${scheme}-${lang}`} style={{ flex: 1, backgroundColor: C.bg }}>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />
        </View>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** Shown instead of the app when a screen throws while rendering. Uses the palette and
 *  language the layout last set, since the providers above it are gone at this point. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => reportError(error), [error]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: C.bg }}>
      <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '700', color: C.text, textAlign: 'center' }}>
        {t('Something went wrong')}
      </Text>
      <Text style={{ marginTop: 8, fontSize: 15, color: C.muted, textAlign: 'center', maxWidth: 360 }}>
        {t('This screen hit an error. Try again, and if it keeps happening, restart the app.')}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void retry()}
        style={({ pressed }) => ({ marginTop: 20, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999, backgroundColor: C.primary, opacity: pressed ? 0.85 : 1 })}
      >
        <Text style={{ color: C.onPrimary, fontSize: 16, fontWeight: '600' }}>{t('Retry')}</Text>
      </Pressable>
    </View>
  );
}
