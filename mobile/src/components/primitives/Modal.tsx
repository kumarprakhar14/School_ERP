import React from 'react';
import {
  KeyboardAvoidingView,
  Modal as RNModal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from './Text';

export interface ModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  maxWidth?: number;
  scrollable?: boolean;
}

export function Modal({
  visible,
  onClose,
  title,
  children,
  maxWidth = 460,
  scrollable = true,
}: ModalProps) {
  const theme = useTheme();

  return (
    <RNModal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdropContainer}
      >
        <Pressable
          accessibilityLabel="Close modal backdrop"
          style={[StyleSheet.absoluteFill, styles.backdrop]}
          onPress={onClose}
        />

        <View
          style={[
            styles.dialog,
            {
              maxWidth,
              backgroundColor: theme.colors.white,
              borderRadius: theme.radii.xl,
              borderColor: theme.colors.gray[100],
              ...theme.shadows.modal,
            },
          ]}
        >
          {title ? (
            <View
              style={[
                styles.header,
                {
                  borderBottomColor: theme.colors.gray[100],
                  paddingHorizontal: theme.spacing[5],
                  paddingVertical: theme.spacing[4],
                },
              ]}
            >
              <Text variant="h3" style={{ flex: 1 }}>
                {title}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={onClose}
                hitSlop={10}
                style={({ pressed }) => [
                  styles.closeBtn,
                  { borderRadius: theme.radii.md },
                  pressed && { backgroundColor: theme.colors.gray[100] },
                ]}
              >
                <X size={20} color={theme.colors.gray[500]} />
              </Pressable>
            </View>
          ) : null}

          {scrollable ? (
            <ScrollView
              contentContainerStyle={{ padding: theme.spacing[5] }}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : (
            <View style={{ padding: theme.spacing[5] }}>{children}</View>
          )}
        </View>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  backdropContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdrop: {
    backgroundColor: 'rgba(17, 24, 39, 0.5)',
  },
  dialog: {
    width: '100%',
    maxHeight: '85%',
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  closeBtn: {
    padding: 4,
  },
});
