import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { NativeFilePart } from '@schoolchakra/shared';
import { Upload, X } from 'lucide-react-native';
import { Button, Input, Modal, Text } from '@/components/primitives';
import { apis } from '@/lib/api';
import { triggerToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, spacing } from '@/theme/tokens';

const MAX_SCREENSHOTS = 3;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export interface ReportBugModalProps {
  visible: boolean;
  onClose: () => void;
}

export function ReportBugModal({ visible, onClose }: ReportBugModalProps) {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<NativeFilePart[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handlePickScreenshots = async () => {
    if (files.length >= MAX_SCREENSHOTS) {
      triggerToast(`You can only upload up to ${MAX_SCREENSHOTS} screenshots.`, 'error');
      return;
    }

    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: MAX_SCREENSHOTS - files.length,
        quality: 0.85,
      });
      if (res.canceled || !res.assets?.length) return;

      const remainingSlots = MAX_SCREENSHOTS - files.length;
      if (res.assets.length > remainingSlots) {
        triggerToast(`Only ${MAX_SCREENSHOTS} screenshots are allowed in total.`, 'error');
      }

      const accepted: NativeFilePart[] = [];
      for (const asset of res.assets.slice(0, remainingSlots)) {
        if (asset.fileSize && asset.fileSize > MAX_FILE_BYTES) {
          triggerToast(`${asset.fileName || 'Screenshot'} exceeds 5MB limit.`, 'error');
          continue;
        }
        accepted.push({
          uri: asset.uri,
          name: asset.fileName || `bug_${Date.now()}_${accepted.length + 1}.jpg`,
          type: asset.mimeType || 'image/jpeg',
        });
      }

      if (accepted.length > 0) {
        setFiles((prev) => [...prev, ...accepted]);
      }
    } catch {
      triggerToast('Could not open image picker.', 'error');
    }
  };

  const removeFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async () => {
    if (!title.trim() || !description.trim()) {
      triggerToast('Title and description are required.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await apis.bugs.create({
        title: title.trim(),
        description: description.trim(),
        screenshots: files,
      });
      triggerToast('Bug report submitted successfully! Thank you.', 'success');
      setTitle('');
      setDescription('');
      setFiles([]);
      onClose();
    } catch {
      triggerToast('Failed to submit bug report. Please try again later.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} onClose={handleClose} title="Report an Issue" maxWidth={460}>
      <View style={{ gap: theme.spacing[3.5] }}>
        <Input
          label="Issue Title"
          required
          value={title}
          onChangeText={setTitle}
          placeholder="e.g., Cannot view student profile"
          accessibilityLabel="Issue title"
        />

        <Input
          label="Description"
          required
          multiline
          numberOfLines={4}
          value={description}
          onChangeText={setDescription}
          placeholder="Please provide steps to reproduce the issue..."
          accessibilityLabel="Issue description"
          style={{ minHeight: 96, textAlignVertical: 'top' }}
        />

        <View>
          <Text variant="label" style={{ marginBottom: theme.spacing[1.5] }}>
            Screenshots (Optional, max 3)
          </Text>
          <Pressable
            onPress={handlePickScreenshots}
            disabled={files.length >= MAX_SCREENSHOTS || submitting}
            accessibilityRole="button"
            accessibilityLabel="Upload screenshots"
            style={[
              styles.dropzone,
              {
                borderColor: theme.semantic.borderStrong,
                backgroundColor: theme.semantic.surfaceSubtle,
                opacity: files.length >= MAX_SCREENSHOTS ? 0.6 : 1,
              },
            ]}
          >
            <Upload size={24} color={theme.semantic.textSubtle} />
            <Text variant="bodySmall" weight="semibold" color={theme.blue[600]} style={{ marginTop: theme.spacing[2] }}>
              {files.length >= MAX_SCREENSHOTS ? 'Maximum 3 screenshots attached' : 'Tap to choose screenshots'}
            </Text>
            <Text variant="caption" color={theme.semantic.textMuted} style={{ marginTop: theme.spacing[0.5] }}>
              PNG or JPG up to 5MB each ({files.length}/3)
            </Text>
          </Pressable>

          {files.length > 0 ? (
            <View style={styles.thumbsRow}>
              {files.map((file, idx) => (
                <View
                  key={`${file.uri}-${idx}`}
                  style={[
                    styles.thumbChip,
                    { backgroundColor: theme.blue[50], borderColor: theme.blue[100] },
                  ]}
                >
                  <Image source={{ uri: file.uri }} style={styles.thumbImg} />
                  <Text variant="caption" color={theme.blue[700]} numberOfLines={1} style={{ maxWidth: 110 }}>
                    {file.name}
                  </Text>
                  <Pressable
                    onPress={() => removeFile(idx)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${file.name}`}
                  >
                    <X size={15} color={theme.blue[600]} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.actionsRow}>
          <Button
            title="Cancel"
            variant="secondary"
            onPress={handleClose}
            disabled={submitting}
            style={{ flex: 1 }}
          />
          <Button
            title={submitting ? 'Submitting...' : 'Submit Report'}
            loading={submitting}
            disabled={submitting}
            onPress={handleSubmit}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dropzone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: radii.xl,
    paddingVertical: spacing[4.5],
    paddingHorizontal: spacing[3.5],
    alignItems: 'center',
  },
  thumbsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
    marginTop: spacing[2.5],
  },
  thumbChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1.5],
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1.5],
    borderRadius: radii.md,
    borderWidth: 1,
  },
  thumbImg: {
    width: spacing[6],
    height: spacing[6],
    borderRadius: radii.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing[2.5],
    marginTop: spacing[1],
  },
});
