import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Button } from './Button';
import { Modal } from './Modal';
import { Text } from './Text';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'primary';
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
  isLoading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const theme = useTheme();

  return (
    <Modal visible={isOpen} onClose={onCancel} title={title} maxWidth={400} scrollable={false}>
      <Text variant="bodySmall" color={theme.semantic.textSecondary} style={{ marginBottom: theme.spacing[5] }}>
        {message}
      </Text>

      <View style={[styles.actions, { gap: theme.spacing[3] }]}>
        <Button
          title={cancelText}
          variant="secondary"
          onPress={onCancel}
          disabled={isLoading}
          style={{ flex: 1 }}
        />
        <Button
          title={confirmText}
          variant={variant === 'danger' ? 'danger' : 'primary'}
          onPress={onConfirm}
          loading={isLoading}
          style={{ flex: 1 }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
});
