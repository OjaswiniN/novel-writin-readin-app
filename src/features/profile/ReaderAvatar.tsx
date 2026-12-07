import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

export function ReaderAvatar({ photoUrl, size = 38 }: { photoUrl: string; size?: number }) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Ionicons name="person" size={Math.round(size * 0.47)} color={palette.green} />
      {!!photoUrl && photoUrl !== failedUrl && (
        <Image accessible={false} source={{ uri: photoUrl }} style={styles.photo} onError={() => setFailedUrl(photoUrl)} />
      )}
    </View>
  );
}

const useStyles = createThemedStyles(({ palette }) => ({
  avatar: {
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    borderWidth: 1, borderColor: palette.line, backgroundColor: palette.sage,
  },
  photo: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: palette.sage },
}));
