import { createElement, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { spacing, typography } from '../../shared/design/theme';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

export function ProfileWebCamera({ maxEdge, frontCamera, onCapture }: {
  maxEdge: number;
  frontCamera: boolean;
  onCapture: (image: string) => void;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const preview = video.current;
    if (!preview) return;
    let cancelled = false;

    async function startCamera(element: HTMLVideoElement) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: frontCamera ? 'user' : 'environment' }, audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        element.srcObject = stream;
        await element.play();
        if (!cancelled) setReady(true);
      } catch {
        if (!cancelled) setError('Camera unavailable. Check your browser permissions or choose Gallery.');
      }
    }

    void startCamera(preview);
    return () => {
      cancelled = true;
      const stream = preview.srcObject as MediaStream | null;
      stream?.getTracks().forEach((track) => track.stop());
      preview.srcObject = null;
    };
  }, [frontCamera]);

  function capture() {
    const frame = video.current;
    if (!frame?.videoWidth || !frame.videoHeight) return;
    const scale = Math.min(1, maxEdge / Math.max(frame.videoWidth, frame.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(frame.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(frame.videoHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      setError('Couldn’t capture the photo. Choose Gallery to select an image.');
      return;
    }
    context.drawImage(frame, 0, 0, canvas.width, canvas.height);
    onCapture(canvas.toDataURL('image/jpeg', 0.8));
  }

  return (
    <View style={styles.content}>
      {createElement('video', {
        ref: video, muted: true, playsInline: true, 'aria-label': 'Camera preview',
        style: { display: ready ? 'block' : 'none', width: '100%', maxHeight: '45vh', background: palette.forestFill, borderRadius: 12 },
      })}
      {error ? <Text accessibilityRole="alert" style={styles.status}>{error}</Text> : !ready && (
        <Text accessibilityLiveRegion="polite" style={styles.status}>Starting camera…</Text>
      )}
      {ready && (
        <Pressable accessibilityRole="button" onPress={capture} style={styles.capture}>
          <Text style={styles.captureLabel}>Take photo</Text>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = createThemedStyles(({ palette }) => ({
  content: { gap: spacing.md },
  status: { ...typography.body, color: palette.muted },
  capture: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: palette.greenFill },
  captureLabel: { ...typography.caption, color: palette.cream },
}));
