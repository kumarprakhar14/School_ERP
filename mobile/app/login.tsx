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
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { AlertCircle, BookOpen, LogIn } from 'lucide-react-native';
import { Wordmark } from '@/components/Wordmark';
import { ForgotPasswordModal } from '@/components/modals/ForgotPasswordModal';
import { Button, Input, Text } from '@/components/primitives';
import { useAuthStore } from '@/lib/auth';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { layout, radii, spacing } from '@/theme/tokens';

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
  const [fieldWarnings, setFieldWarnings] = useState({ erpId: false, password: false });
  const [showForgotModal, setShowForgotModal] = useState(false);

  const erpInputRef = useRef<TextInputInstance>(null);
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
    const missingErpId = !erpId.trim();
    const missingPassword = !password;

    if (missingErpId || missingPassword) {
      setFieldWarnings({ erpId: missingErpId, password: missingPassword });
      if (missingErpId && missingPassword) {
        triggerToast('Please enter your ERP ID and password.', 'error');
        erpInputRef.current?.focus();
      } else if (missingErpId) {
        triggerToast('Please enter your ERP ID.', 'error');
        erpInputRef.current?.focus();
      } else {
        triggerToast('Please enter your password.', 'error');
        passwordRef.current?.focus();
      }
      return;
    }

    setFieldWarnings({ erpId: false, password: false });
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

  const authColors = theme.colors.auth;
  const heroLabelStyle = {
    fontSize: theme.typography.sizes.heroLabel,
    fontWeight: theme.typography.weights.semibold,
    color: authColors.label,
    marginBottom: theme.spacing[1],
  };

  return (
    <LinearGradient
      colors={[authColors.bg1, authColors.bg2, authColors.bg3, authColors.bg4]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0.9, y: 1 }}
      style={styles.gradientBg}
    >
      <StatusBar style="light" />

      {/* Ambient grid, glow layers & orbital arcs matching frontend/src/pages/Login.jsx */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 420 860"
          preserveAspectRatio="xMidYMid slice"
        >
          <Defs>
            <Pattern id="authGrid" width="64" height="64" patternUnits="userSpaceOnUse">
              <Path
                d="M 64 0 L 0 0 0 64"
                fill="none"
                stroke={theme.overlays.authGridLine}
                strokeWidth="1"
              />
            </Pattern>
            <RadialGradient id="authGlowTop" cx="62%" cy="18%" r="55%">
              <Stop offset="0%" stopColor={theme.overlays.authGlowTop} />
              <Stop offset="45%" stopColor={theme.overlays.authGlowTopMid} />
              <Stop offset="100%" stopColor={theme.overlays.authGlowTopEdge} />
            </RadialGradient>
            <RadialGradient id="authGlowBottom" cx="50%" cy="92%" r="48%">
              <Stop offset="0%" stopColor={theme.overlays.authGlowBottom} />
              <Stop offset="100%" stopColor={theme.overlays.authGlowBottomEdge} />
            </RadialGradient>
            <RadialGradient id="scNodeGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={authColors.glowCyanLight} stopOpacity="0.6" />
              <Stop offset="45%" stopColor={authColors.glowCyan} stopOpacity="0.22" />
              <Stop offset="100%" stopColor={authColors.glowCyan} stopOpacity="0" />
            </RadialGradient>
            <SvgLinearGradient id="scArcPrimary" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={authColors.glowSky} stopOpacity="0.06" />
              <Stop offset="50%" stopColor={authColors.glowCyan} stopOpacity="0.22" />
              <Stop offset="100%" stopColor={authColors.arcEnd} stopOpacity="0.05" />
            </SvgLinearGradient>
            <SvgLinearGradient id="scArcSecondary" x1="0%" y1="100%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor={authColors.glowSky} stopOpacity="0.04" />
              <Stop offset="55%" stopColor={authColors.glowCyan} stopOpacity="0.16" />
              <Stop offset="100%" stopColor={authColors.glowSky} stopOpacity="0.04" />
            </SvgLinearGradient>
          </Defs>

          <Rect x="0" y="0" width="420" height="860" fill="url(#authGlowTop)" />
          <Rect x="0" y="0" width="420" height="860" fill="url(#authGlowBottom)" />
          <Rect x="0" y="0" width="420" height="860" fill="url(#authGrid)" />

          {/* Sweeping orbital arcs */}
          <Circle cx="-35" cy="360" r="290" stroke="url(#scArcPrimary)" strokeWidth="1.15" fill="none" />
          <Circle cx="-70" cy="490" r="275" stroke="url(#scArcSecondary)" strokeWidth="0.95" fill="none" />
          <Circle cx="110" cy="680" r="420" stroke="url(#scArcSecondary)" strokeWidth="0.85" strokeOpacity="0.6" fill="none" />

          {/* Glowing node dots along arcs */}
          <Circle cx="198" cy="186" r="9" fill="url(#scNodeGlow)" />
          <Circle cx="198" cy="186" r="2.5" fill={authColors.glowCyanLight} opacity="0.85" />

          <Circle cx="255" cy="356" r="8" fill="url(#scNodeGlow)" />
          <Circle cx="255" cy="356" r="2.2" fill={authColors.glowCyan} opacity="0.8" />

          <Circle cx="166" cy="285" r="7" fill="url(#scNodeGlow)" opacity="0.7" />
          <Circle cx="166" cy="285" r="2" fill={authColors.glowCyanLight} opacity="0.75" />
        </Svg>
      </View>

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
            {/* Brand Lockup + Hero Copy */}
            <View style={styles.heroSection}>
              <View style={styles.brandLockup}>
                <Image
                  source={require('../assets/images/App_logo_light.png')}
                  style={styles.logo}
                  resizeMode="contain"
                />
                <Wordmark
                  variant="dark"
                  fontSize={theme.typography.sizes.heroCta}
                  letterSpacing={theme.typography.trackingNumeric.brandCompact}
                />
              </View>

              <View style={styles.heroTextWrap}>
                <Text
                  align="center"
                  color={theme.colors.white}
                  style={{
                    fontSize: theme.typography.sizes.heroH1,
                    lineHeight: theme.typography.lineHeights.heroH1,
                    fontWeight: theme.typography.weights.bold,
                    letterSpacing: theme.typography.trackingNumeric.heroH1,
                  }}
                >
                  Your School.
                </Text>
                <Text
                  align="center"
                  color={theme.colors.white}
                  style={{
                    fontSize: theme.typography.sizes.heroH1,
                    lineHeight: theme.typography.lineHeights.heroH1,
                    fontWeight: theme.typography.weights.bold,
                    letterSpacing: theme.typography.trackingNumeric.heroH1,
                    marginTop: theme.spacing[0.5],
                  }}
                >
                  Your{' '}
                  <Text
                    style={{
                      color: authColors.accent,
                      fontSize: theme.typography.sizes.heroH1,
                      lineHeight: theme.typography.lineHeights.heroH1,
                      fontWeight: theme.typography.weights.bold,
                      letterSpacing: theme.typography.trackingNumeric.heroH1,
                    }}
                  >
                    Connected
                  </Text>
                  {' '}World.
                </Text>
                <Text
                  align="center"
                  style={{
                    marginTop: theme.spacing[1.5],
                    fontSize: theme.typography.sizes.heroLabel,
                    color: theme.overlays.authSubtitle,
                  }}
                >
                  Where every school day matters.
                </Text>
              </View>
            </View>

            {/* Elevated White Sign-in Card */}
            <View style={styles.cardSection}>
            <View
              style={[
                styles.authCard,
                {
                  backgroundColor: theme.colors.white,
                  borderRadius: theme.radii.authCard,
                  ...theme.shadows.authCard,
                },
              ]}
            >
              <View style={styles.cardHeader}>
                <Text
                  align="center"
                  style={{
                    fontSize: theme.typography.sizes.heroCardSm,
                    fontWeight: theme.typography.weights.bold,
                    color: authColors.heading,
                    letterSpacing: theme.typography.trackingNumeric.heroCard,
                  }}
                >
                  Welcome Back
                </Text>
                <Text
                  align="center"
                  style={{
                    marginTop: theme.spacing[1],
                    fontSize: theme.typography.sizes.heroLabel,
                    color: theme.colors.slate[500],
                  }}
                >
                  Sign in to your account
                </Text>
              </View>

              <View style={{ marginTop: theme.spacing[4], gap: theme.spacing[3] }}>
                {error ? (
                  <View
                    style={[
                      styles.errorBox,
                      {
                        backgroundColor: theme.colors.red[50],
                        borderColor: theme.colors.red[200],
                        borderRadius: theme.radii.md,
                      },
                    ]}
                  >
                    <AlertCircle size={16} color={theme.colors.red[500]} style={{ marginTop: theme.spacing[0.5] }} />
                    <Text variant="bodySmall" color={theme.colors.red[700]} style={{ flex: 1 }}>
                      {error}
                    </Text>
                  </View>
                ) : null}

                <View>
                  <Text style={heroLabelStyle}>ERP ID</Text>
                  <Input
                    inputRef={erpInputRef}
                    value={erpId}
                    onChangeText={(val) => {
                      setErpId(val);
                      if (fieldWarnings.erpId) setFieldWarnings((prev) => ({ ...prev, erpId: false }));
                    }}
                    placeholder="Enter your ERP ID"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    warning={fieldWarnings.erpId}
                    style={{ paddingVertical: theme.spacing[1.5] }}
                    inputWrapperStyle={{
                      minHeight: layout.inputHeight,
                      height: layout.inputHeight,
                      borderRadius: theme.radii.md,
                      ...(fieldWarnings.erpId ? null : { borderColor: theme.colors.slate[300] }),
                    }}
                  />
                </View>

                <View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: theme.spacing[1] }}>
                    <Text style={{ ...heroLabelStyle, marginBottom: 0 }}>Password</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Forgot password"
                      onPress={() => setShowForgotModal(true)}
                      hitSlop={8}
                    >
                      <Text
                        style={{
                          fontSize: theme.typography.sizes.heroLabel,
                          fontWeight: theme.typography.weights.semibold,
                          color: authColors.link,
                        }}
                      >
                        Forgot password?
                      </Text>
                    </Pressable>
                  </View>
                  <Input
                    inputRef={passwordRef}
                    value={password}
                    onChangeText={(val) => {
                      setPassword(val);
                      if (fieldWarnings.password) setFieldWarnings((prev) => ({ ...prev, password: false }));
                    }}
                    placeholder="••••••••"
                    isPassword
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={handleLogin}
                    warning={fieldWarnings.password}
                    style={{ paddingVertical: theme.spacing[1.5] }}
                    inputWrapperStyle={{
                      minHeight: layout.inputHeight,
                      height: layout.inputHeight,
                      borderRadius: theme.radii.md,
                      ...(fieldWarnings.password ? null : { borderColor: theme.colors.slate[300] }),
                    }}
                  />
                </View>

                <View style={{ paddingTop: theme.spacing[0.5], gap: theme.spacing[2.5] }}>
                  <Button
                    title="Sign in"
                    variant="gradient"
                    gradientColors={[authColors.ctaStart, authColors.ctaMid, authColors.ctaEnd]}
                    size="md"
                    fullWidth
                    loading={isLoading}
                    onPress={handleLogin}
                    leftIcon={<LogIn size={16} color={theme.colors.white} />}
                    style={{ borderRadius: theme.radii.md, ...theme.shadows.authCta }}
                  />

                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel="Need Help? View User Guide"
                    onPress={() => router.push('/user-guide')}
                    hitSlop={8}
                    style={({ pressed }) => [styles.guideLink, pressed && { opacity: 0.75 }]}
                  >
                    <BookOpen size={14} color={theme.colors.slate[400]} />
                    <Text style={{ fontSize: theme.typography.sizes.heroLabel, color: theme.colors.slate[500] }}>
                      Need Help?{' '}
                      <Text
                        style={{
                          fontSize: theme.typography.sizes.heroLabel,
                          fontWeight: theme.typography.weights.semibold,
                          color: authColors.link,
                        }}
                      >
                        View User Guide
                      </Text>
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <ForgotPasswordModal
        visible={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        initialErpId={erpId}
      />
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
    alignItems: 'center',
    paddingHorizontal: spacing[5],
    paddingTop: spacing[4],
    paddingBottom: spacing[5],
  },
  heroSection: {
    width: '100%',
    alignItems: 'center',
    marginBottom: spacing[3],
  },
  cardSection: {
    width: '100%',
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: spacing[2],
  },
  brandLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[2.5],
  },
  logo: {
    width: spacing[8],
    height: spacing[8],
  },
  heroTextWrap: {
    marginTop: spacing[4],
    alignItems: 'center',
  },
  authCard: {
    width: '100%',
    maxWidth: layout.authCardMaxWidth,
    borderRadius: radii.authCard,
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[5],
  },
  cardHeader: {
    alignItems: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[2.5],
    borderWidth: 1,
    paddingHorizontal: spacing[3.5],
    paddingVertical: spacing[2.5],
  },
  guideLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[1.5],
    paddingTop: spacing[0.5],
  },
});
