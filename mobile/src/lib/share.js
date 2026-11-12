// Download a picture from the server (poster, Advertiser Card) and open Android's share sheet with it —
// the user picks Facebook, WhatsApp, Messenger… or saves it.
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { url } from './api';

export async function sharePicture(path, name, dialogTitle = 'Share') {
  const dir = new Directory(Paths.cache, 'share');
  if (!dir.exists) dir.create();
  const file = new File(dir, name);
  if (file.exists) file.delete();
  const out = await File.downloadFileAsync(url(path), file);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this phone.');
  await Sharing.shareAsync(out.uri, { mimeType: 'image/png', dialogTitle });
}
