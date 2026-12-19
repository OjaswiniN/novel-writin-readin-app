import { useEffect, useRef, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { Button, row } from '../../shared/design/Controls';
import { useAppTheme } from '../../shared/design/AppTheme';

export function LocalPdf() {
  const picker = useRef<HTMLInputElement>(null);
  const [pdf, setPdf] = useState('');
  const [error, setError] = useState('');
  const { colors } = useAppTheme();
  useEffect(
    () => () => {
      if (pdf) URL.revokeObjectURL(pdf);
    },
    [pdf],
  );
  return (
    <View style={{ gap: 6 }}>
      <input
        type="file"
        accept="application/pdf,.pdf"
        hidden
        ref={picker}
        onChange={async (e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (!file) return;
          if ((await file.slice(0, 5).text()) !== '%PDF-') {
            setError('Select a PDF document.');
            return;
          }
          setError('');
          setPdf(URL.createObjectURL(file.slice(0, file.size, 'application/pdf')));
        }}
      />
      <View style={row}>
        <Button secondary label="Open local PDF" onPress={() => picker.current?.click()} />
        <Text style={{ color: colors.muted }}>{error || 'Private · stays on this device'}</Text>
      </View>
      {!!pdf && (
        <Modal onRequestClose={() => setPdf('')}>
          <View style={{ flex: 1, padding: 12, backgroundColor: colors.surface, gap: 12 }}>
            <View style={row}>
              <Button label="Close PDF" onPress={() => setPdf('')} />
              <a href={pdf} target="_blank" rel="noopener noreferrer" style={{ color: colors.accent }}>
                Open in browser
              </a>
            </View>
            <iframe title="Personal PDF" src={pdf} style={{ width: '100%', flex: 1, border: 0 }} />
          </View>
        </Modal>
      )}
    </View>
  );
}
