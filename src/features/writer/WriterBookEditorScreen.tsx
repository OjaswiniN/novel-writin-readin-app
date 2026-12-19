import { CloudAccount } from '../profile/CloudAccount';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useApp } from '../../app/AppProvider';
import { Screen } from '../../shared/design/Screen';
import { displayFont, platformFont, spacing, typography } from '../../shared/design/theme';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';

export function WriterBookEditorScreen() {
  const { cloud } = useApp();
  if (!cloud.session)
    return (
      <Screen>
        <CloudAccount open />
      </Screen>
    );
  return <LocalEditor key={cloud.session.id} />;
}
function LocalEditor() {
  const styles = useStyles();
  const { cloud, saveBook } = useApp();
  const [title, setTitle] = useState('');
  const [cover, setCover] = useState('');
  const [description, setDescription] = useState('');
  const [characters, setCharacters] = useState('');
  const [plot, setPlot] = useState('');
  const [tags, setTags] = useState('');
  const [genre, setGenre] = useState('Fiction');
  const [language, setLanguage] = useState('');
  const [rating, setRating] = useState('Everyone');
  const [license, setLicense] = useState('All rights reserved');
  const [image, setImage] = useState('');
  const [status, setStatus] = useState('');
  const [body, setBody] = useState('');

  const [currentId, setCurrentId] = useState('');
  const { books } = useApp();
  const drafts = books.filter(
    (b) => b.id.startsWith('draft-') && (!b.deviceOwner || b.deviceOwner === cloud.session?.id),
  );
  const saveDraft = async () => {
    if (!title.trim()) {
      setStatus('Enter a book name.');
      return;
    }
    const id = currentId || 'draft-' + Date.now();
    try {
      await saveBook({
        planning: { cover, characters, plot, rating, license, image },
        deviceOwner: cloud.session?.id,
        chapters: [{ title: 'Chapter 1', body }],
        id,
        title: title.trim(),
        author: 'Writer',
        description,
        category: genre,
        language: language.trim() || undefined,
        tags: tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      });
      setCurrentId(id);
      setStatus('Draft saved locally');
    } catch {
      setStatus('Save failed. Keep this screen open and retry.');
    }
  };
  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>BOOK EDITOR</Text>
        <Text style={styles.title}>Build your story</Text>
        <Text style={styles.intro}>On this device only. Copy your draft into Studio to publish.</Text>
        <ScrollView horizontal>
          {drafts.map((b) => (
            <Pressable
              key={b.id}
              style={{ padding: 14 }}
              onPress={() => {
                setCurrentId(b.id);
                setTitle(b.title);
                setBody(b.chapters?.[0]?.body || '');
                setDescription(b.description);
                setLanguage(b.language || '');
                setGenre(b.category);
                setTags(b.tags.join(', '));
                setCover(b.planning?.cover || '');
                setPlot(b.planning?.plot || '');
                setCharacters(b.planning?.characters || '');
                setRating(b.planning?.rating || '');
                setImage(b.planning?.image || '');
                setLicense(b.planning?.license || '');
                setStatus('');
              }}
            >
              <Text style={styles.eyebrow}>{b.title}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Text style={styles.section}>Draft details</Text>
        <Field label="Book name" value={title} onChangeText={setTitle} placeholder="Your story title" />
        <Field label="Chapter text" value={body} onChangeText={setBody} placeholder="Write here…" multiline />
        <Field
          label="Book cover URL"
          value={cover}
          onChangeText={setCover}
          placeholder="Paste cover image URL"
        />
        <Field
          label="Story description"
          value={description}
          onChangeText={setDescription}
          placeholder="What is this story about?"
          multiline
        />
        <Field
          label="Characters"
          value={characters}
          onChangeText={setCharacters}
          placeholder="Main characters and notes"
          multiline
        />
        <Field
          label="Plot notes"
          value={plot}
          onChangeText={setPlot}
          placeholder="Plot, themes, and story plan"
          multiline
        />
        <Text style={styles.section}>Publish metadata</Text>
        <Field
          label="Tags"
          value={tags}
          onChangeText={setTags}
          placeholder="dark romance, age-gap, slow-burn"
        />
        <Field
          label="Genre"
          value={genre}
          onChangeText={setGenre}
          placeholder="Romance, Fantasy, Fiction..."
        />
        <Field
          label="Story language"
          value={language}
          onChangeText={setLanguage}
          placeholder="Story language (optional)"
        />
        <Field
          label="Mature/content rating"
          value={rating}
          onChangeText={setRating}
          placeholder="Everyone, 13+, 18+"
        />
        <Field label="License" value={license} onChangeText={setLicense} placeholder="All rights reserved" />
        <Field
          label="Chapter image URL"
          value={image}
          onChangeText={setImage}
          placeholder="Image to place inside a chapter"
        />
        <Text style={styles.hint}>
          Images can be inserted between chapter paragraphs with a caption and alt text in the chapter editor.
        </Text>
        <Pressable style={styles.button} onPress={() => void saveDraft()}>
          <Text style={styles.buttonText}>Save draft</Text>
        </Pressable>
        {status ? <Text style={styles.status}>{status}</Text> : null}
      </ScrollView>
    </Screen>
  );
}
function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        multiline={multiline}
        style={[styles.input, multiline && styles.multiline]}
      />
    </View>
  );
}
const useStyles = createThemedStyles(({ colors }) => ({
  eyebrow: { ...typography.caption, fontFamily: platformFont, color: colors.accent, letterSpacing: 1.2 },
  title: { ...typography.title, fontFamily: displayFont, color: colors.ink, marginTop: spacing.sm },
  intro: { fontFamily: platformFont, color: colors.muted, marginTop: spacing.sm, marginBottom: spacing.lg },
  section: {
    fontFamily: platformFont,
    fontWeight: '700',
    fontSize: 16,
    color: colors.ink,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  field: { marginBottom: spacing.md },
  label: { fontFamily: platformFont, color: colors.ink, fontSize: 12, fontWeight: '700', marginBottom: 5 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontFamily: platformFont,
    color: colors.ink,
    fontSize: 14,
  },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  hint: {
    fontFamily: platformFont,
    color: colors.muted,
    fontSize: 11,
    lineHeight: 17,
    marginBottom: spacing.md,
  },
  button: { backgroundColor: colors.accentFill, borderRadius: 22, padding: spacing.md, alignItems: 'center' },
  buttonText: { color: colors.white, fontFamily: 'Manrope_700Bold' },
  status: { color: colors.accent, fontFamily: platformFont, textAlign: 'center', marginTop: spacing.sm },
}));
