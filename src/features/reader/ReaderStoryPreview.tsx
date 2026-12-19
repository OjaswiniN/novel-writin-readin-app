import { useState, useEffect } from 'react';
import { useApp } from '../../app/AppProvider';
import { CloudAccount } from '../profile/CloudAccount';
import { Button, row } from '../../shared/design/Controls';
import { ReadingRoom } from './ReadingRoom';
import { Ionicons } from '@expo/vector-icons';
import { artwork } from './samples';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { displayFont, platformFont, spacing, typography } from '../../shared/design/theme';
import type { Book } from '../../shared/types/domain';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

export function StoryRow({ book, progress, onOpen }: { book: Book; progress?: number; onOpen: () => void }) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        book.title,
        `by ${book.author}`,
        book.category,
        progress === undefined ? null : `${Math.floor(progress)}% read`,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint="Opens story details"
      onPress={onOpen}
      style={({ pressed }) => [styles.story, pressed && styles.pressed]}
    >
      {artwork[book.id] ? (
        <Image source={artwork[book.id]} style={{ width: 48, height: 70, borderRadius: 6 }} />
      ) : (
        <View style={styles.storyIcon}>
          <Ionicons name="book-outline" size={21} color={palette.green} />
        </View>
      )}
      <View style={styles.storyCopy}>
        <Text numberOfLines={2} style={styles.storyTitle}>
          {book.title}
        </Text>
        <Text numberOfLines={1} style={styles.mutedText}>
          {book.author}
        </Text>
        {progress === undefined ? (
          !!book.category.trim() && (
            <Text numberOfLines={1} style={styles.storyGenre}>
              {book.category.trim()}
            </Text>
          )
        ) : (
          <View style={styles.progressRow}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progress}%` }]} />
            </View>
            <Text style={styles.storyGenre}>{Math.floor(progress)}% read</Text>
          </View>
        )}
      </View>
      <Ionicons name="chevron-forward" size={17} color={palette.green} />
    </Pressable>
  );
}

export function StoryDetails({ book, onClose }: { book: Book; onClose: () => void }) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const { cloud } = useApp();
  const [reading, setReading] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const saved = cloud.shelf[book.id]?.saved;
  const managed = /^(story|sample|public)-/.test(book.id);
  useEffect(() => {
    if (!pending || !cloud.session) return;
    setPending(false);
    if (!saved)
      void cloud
        .record(book, { saved: true, savedAt: Date.now() })
        .catch(() => setError('Could not save. Sign in again or retry.'));
  }, [pending, cloud.session, saved, book, cloud]);
  if (reading) return <ReadingRoom book={book} close={onClose} />;
  const category = book.category.trim();
  const description = book.description.trim();

  return (
    <Modal animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable accessible={false} onPress={onClose} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={styles.details}>
          <View style={styles.detailsHeader}>
            <View style={styles.brandMark}>
              <Ionicons name="book-outline" size={20} color={palette.gold} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close story details"
              onPress={onClose}
              style={({ pressed }) => [styles.detailsClose, pressed && styles.pressed]}
            >
              <Ionicons name="close" size={22} color={palette.green} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.detailsBody}>
            {artwork[book.id] && (
              <Image source={artwork[book.id]} style={{ width: 112, height: 163, borderRadius: 10 }} />
            )}
            {category.length > 0 && <Text style={styles.storyGenre}>{category}</Text>}
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {book.title}
            </Text>
            <Text style={styles.mutedText}>by {book.author}</Text>
            {description.length > 0 && <Text style={styles.description}>{description}</Text>}
            {book.tags.length > 0 && (
              <View style={styles.tags}>
                {Array.from(new Set(book.tags)).map((tag) => (
                  <Text key={tag} style={styles.tag}>
                    {tag}
                  </Text>
                ))}
              </View>
            )}
            <View style={row}>
              {book.chapters?.length || description ? (
                <Button
                  label={book.progress && book.progress < 100 ? 'Resume reading' : 'Read now'}
                  onPress={() => setReading(true)}
                />
              ) : (
                <Text style={styles.chapterStatus}>No published text yet.</Text>
              )}
              {managed && (
                <Button
                  secondary
                  disabled={!!saved}
                  label={saved ? 'In your library' : 'Save to library'}
                  onPress={() => {
                    setError('');
                    setPending(true);
                  }}
                />
              )}
            </View>
            {pending && !cloud.session && <CloudAccount open />}
            {!!error && <Text style={styles.mutedText}>{error}</Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ palette, colors }) => ({
  pressed: { opacity: 0.72 },
  story: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.panel,
  },
  storyIcon: {
    width: 44,
    height: 58,
    borderRadius: 9,
    backgroundColor: palette.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyCopy: { flex: 1, minWidth: 0, gap: 2 },
  storyTitle: { fontFamily: displayFont, fontSize: 19, lineHeight: 25, color: palette.forest },
  storyGenre: { ...typography.caption, color: palette.green, fontSize: 12 },
  mutedText: { fontFamily: platformFont, color: palette.muted, fontSize: 14, lineHeight: 20 },
  progressRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 5,
  },
  progressTrack: {
    flex: 1,
    minWidth: 48,
    maxWidth: 180,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.sage,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: palette.greenFill, borderRadius: 2 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: '#101F19AA',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  details: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    borderRadius: 22,
    padding: spacing.lg,
    backgroundColor: palette.panel,
  },
  detailsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  detailsClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.sage,
  },
  detailsBody: { gap: spacing.sm },
  brandMark: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: palette.forestFill,
  },
  sectionTitle: {
    fontFamily: displayFont,
    fontSize: 24,
    lineHeight: 30,
    color: palette.forest,
    letterSpacing: -0.35,
    flexShrink: 1,
  },
  description: { ...typography.body, color: colors.ink, marginVertical: spacing.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: {
    ...typography.caption,
    color: palette.green,
    borderRadius: 12,
    backgroundColor: palette.sage,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chapterStatus: {
    ...typography.caption,
    color: palette.muted,
    marginTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: palette.line,
    paddingTop: spacing.md,
  },
}));
