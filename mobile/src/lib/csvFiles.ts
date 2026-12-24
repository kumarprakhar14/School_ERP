import { Share } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function shareCsvText(filename: string, csvText: string): Promise<void> {
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    const file = new File(Paths.cache, filename);
    file.create({ overwrite: true });
    await file.write(csvText);
    await Sharing.shareAsync(file.uri, {
      mimeType: 'text/csv',
      dialogTitle: filename,
      UTI: 'public.comma-separated-values-text',
    });
    return;
  }

  await Share.share({
    title: filename,
    message: csvText,
  });
}
