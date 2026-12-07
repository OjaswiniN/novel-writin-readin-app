import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export async function pickProfileImage(source: 'gallery' | 'camera', maxEdge: number, frontCamera: boolean) {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'] };
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      const error = new Error('Camera permission denied.');
      error.name = 'NotAllowedError';
      throw error;
    }
  }

  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync({
      ...options, cameraType: frontCamera ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
    })
    : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.assets?.[0];
  if (!asset) return null;

  try {
    const context = ImageManipulator.manipulate(asset.uri, { maxWidth: maxEdge, maxHeight: maxEdge });
    try {
      const image = await context.renderAsync();
      try {
        const { base64, uri } = await image.saveAsync({ base64: true, compress: 0.8, format: SaveFormat.JPEG });
        if (Platform.OS === 'web') URL.revokeObjectURL(uri);
        if (!base64) throw new Error('Image data is missing.');
        return `data:image/jpeg;base64,${base64}`;
      } finally {
        image.release();
      }
    } finally {
      context.release();
    }
  } finally {
    if (Platform.OS === 'web' && asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri);
  }
}
