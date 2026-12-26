import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react-native';
import { Text } from '@/components/primitives';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';

export type ToastType = 'info' | 'success' | 'error';

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

let externalToastHandler: ((message: string, type?: ToastType) => void) | null = null;

export function triggerToast(message: string, type: ToastType = 'info') {
  externalToastHandler?.(message, type);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));

  const hideToast = useCallback(() => {
    Animated.timing(opacity, {
      toValue: 0,
      duration: 180,
      useNativeDriver: true,
    }).start(() => setToast(null));
  }, [opacity]);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info') => {
      if (timerRef.current) clearTimeout(timerRef.current);
      setToast({ id: Date.now(), message, type });
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();
      timerRef.current = setTimeout(hideToast, 3500);
    },
    [hideToast, opacity]
  );

  useEffect(() => {
    externalToastHandler = showToast;
    return () => {
      externalToastHandler = null;
    };
  }, [showToast]);

  const palette = (() => {
    switch (toast?.type) {
      case 'success':
        return {
          bg: theme.colors.emerald[50],
          border: theme.colors.emerald[200],
          text: theme.colors.emerald[700],
          Icon: CheckCircle2,
        };
      case 'error':
        return {
          bg: theme.colors.red[50],
          border: theme.colors.red[200],
          text: theme.colors.red[700],
          Icon: AlertCircle,
        };
      case 'info':
      default:
        return {
          bg: theme.blue[50],
          border: theme.blue[200],
          text: theme.blue[800],
          Icon: Info,
        };
    }
  })();

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast ? (
        <View
          pointerEvents="box-none"
          style={[styles.overlay, { top: Math.max(insets.top + spacing[2], spacing[4]) }]}
        >
          <Animated.View
            style={[
              styles.banner,
              {
                opacity,
                backgroundColor: palette.bg,
                borderColor: palette.border,
                borderRadius: theme.radii.lg,
                paddingHorizontal: theme.spacing[4],
                paddingVertical: theme.spacing[3],
                ...theme.shadows.md,
              },
            ]}
          >
            <palette.Icon size={18} color={palette.text} />
            <Text
              variant="bodySmall"
              weight="medium"
              color={palette.text}
              style={{ flex: 1, marginHorizontal: theme.spacing[2.5] }}
            >
              {toast.message}
            </Text>
            <Pressable onPress={hideToast} hitSlop={8}>
              <X size={16} color={palette.text} />
            </Pressable>
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: spacing[4],
    right: spacing[4],
    zIndex: 999,
    alignItems: 'center',
  },
  banner: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
});
