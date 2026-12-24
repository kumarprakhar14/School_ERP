import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type TextInputInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { AlertCircle, BookOpen, LogIn, X } from 'lucide-react-native';
import { Wordmark } from '@/components/Wordmark';
import { Button, Card, Input, Text } from '@/components/primitives';
import { useAuthStore } from '@/lib/auth';
import { useTheme } from '@/theme/ThemeProvider';

export default function LoginScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ redirect?: string }>();

  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const login = useAuthStore((s) => s.login);
  const consumePendingRedirect = useAuthStore((s) => s.consumePendingRedirect);

  const [erpId, setErpId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showGratitude, setShowGratitude] = useState(true);

  const passwordRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (!user) return;
    const pending = consumePendingRedirect() || params.redirect;
    const defaultHome = user.role === 'SUPER_ADMIN' ? '/super-admin' : '/';
    const target = pending && pending !== '/login' ? pending : defaultHome;
    router.replace(target as never);
  }, [user, consumePendingRedirect, params.redirect]);

  const handleLogin = async () => {
    setError('');
    if (!erpId.trim() || !password) {
      setError('Please enter both ERP ID and password.');
      return;
    }

    const res = await login(erpId, password);
    if (res.success && res.user) {
      const pending = consumePendingRedirect() || params.redirect;
      const defaultHome = res.user.role === 'SUPER_ADMIN' ? '/super-admin' : '/';
      const target = pending && pending !== '/login' ? pending : defaultHome;
      router.replace(target as never);
    } else {
      setError(res.message || 'Login failed');
    }
  };

  return (
    <LinearGradient
      colors={[theme.colors.gray[50], theme.blue[50]]}
      style={styles.gradientBg}
    >
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.flex}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Header Brand */}
            <View style={styles.header}>
              <Image
                source={require('../assets/images/App_logo_light.png')}
                style={styles.logo}
                resizeMode="contain"
              />
              <View style={styles.welcomeRow}>
                <Text variant="h2" weight="extrabold">
                  Welcome to{' '}
                </Text>
                <Wordmark fontSize={24} />
              </View>
              <Text variant="bodySmall" color={theme.colors.gray[500]} style={{ marginTop: 8 }}>
                Please sign in to your account
              </Text>
            </View>

            {/* Dismissible Gratitude Banner matching frontend/src/pages/Login.jsx */}
            {showGratitude ? (
              <View
                style={[
                  styles.gratitudeBanner,
                  {
                    backgroundColor: theme.blue[50],
                    borderColor: theme.blue[200],
                    borderRadius: theme.radii.xl,
                    padding: theme.spacing[4],
                    ...theme.shadows.sm,
                  },
                ]}
              >
                <AlertCircle
                  size={20}
                  color={theme.blue[600]}
                  style={{ marginRight: 12, marginTop: 2 }}
                />
                <View style={{ flex: 1, paddingRight: 20 }}>
                  <Text
                    variant="bodySmall"
                    weight="semibold"
                    color={theme.blue[800]}
                    style={{ marginBottom: 4 }}
                  >
                    Thank You for using SchoolChakra!
                  </Text>
                  <Text variant="caption" color={theme.blue[800]} style={{ lineHeight: 19 }}>
                    This application is currently in active development. If you encounter any bugs
                    or issues, we highly encourage you to report them using the &ldquo;Report an Issue&rdquo;
                    button in your dashboard navigation tab after logging in.
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss notice"
                  onPress={() => setShowGratitude(false)}
                  hitSlop={8}
                  style={styles.dismissBtn}
                >
                  <X size={16} color={theme.blue[400]} />
                </Pressable>
              </View>
            ) : null}

            {/* Login Form Card */}
            <Card padding={6} style={{ width: '100%', maxWidth: 440, borderRadius: theme.radii['2xl'] }}>
              {error ? (
                <View
                  style={[
                    styles.errorBox,
                    {
                      backgroundColor: theme.colors.red[50],
                      borderColor: theme.colors.red[100],
                      borderRadius: theme.radii.lg,
                      padding: theme.spacing[3],
                      marginBottom: theme.spacing[4],
                    },
                  ]}
                >
                  <Text variant="bodySmall" color={theme.colors.red[600]}>
                    {error}
                  </Text>
                </View>
              ) : null}

              <View style={{ gap: theme.spacing[4] }}>
                <Input
                  label="ERP ID"
                  value={erpId}
                  onChangeText={setErpId}
                  placeholder="e.g. STU001"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />

                <Input
                  inputRef={passwordRef}
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  isPassword
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                />

                <View style={{ gap: theme.spacing[3], paddingTop: theme.spacing[2] }}>
                  <Button
                    title="Sign in"
                    variant="gradient"
                    size="lg"
                    fullWidth
                    loading={isLoading}
                    onPress={handleLogin}
                    leftIcon={<LogIn size={16} color={theme.colors.white} />}
                  />

                  <Button
                    title="View User Guide"
                    variant="secondary"
                    size="lg"
                    fullWidth
                    onPress={() => router.push('/user-guide')}
                    leftIcon={<BookOpen size={16} color={theme.colors.gray[500]} />}
                  />
                </View>
              </View>
            </Card>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradientBg: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 28,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logo: {
    width: 56,
    height: 56,
    marginBottom: 18,
  },
  welcomeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gratitudeBanner: {
    width: '100%',
    maxWidth: 440,
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    marginBottom: 20,
    position: 'relative',
  },
  dismissBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
  },
  errorBox: {
    borderWidth: 1,
  },
});
