import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, TextInput, View, type TextInputProps } from 'react-native';
import { platformFont, spacing, typography } from '../../shared/design/theme';
import { normalizeProfileLink, type ReaderProfile } from '../../shared/types/domain';
import { ReaderDialog } from '../reader/ReaderDialog';
import { ProfileWebCamera } from './ProfileWebCamera';
import { ReaderAvatar } from './ReaderAvatar';
import { pickProfileImage } from './profileImagePicker';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';
import { ProfileLinkIcon } from './ProfileLinkIcon';
import { platformLabels, separateProfileLinks, socialPlatforms, socialProfileUrl } from './profileLinks';

type ImageField = 'photoUrl' | 'coverUrl';
type ImageSource = 'gallery' | 'camera';

const imageFields = [
  { key: 'photoUrl', label: 'Profile photo', maxEdge: 512 },
  { key: 'coverUrl', label: 'Background image', maxEdge: 1120 },
] as const;

export function ReaderProfileEditor({ profile, onSave, onClose, title = 'Edit profile', section = 'details' }: {
  profile: ReaderProfile;
  onSave: (profile: ReaderProfile) => Promise<void>;
  onClose: () => void;
  title?: string;
  section?: 'details' | 'bio';
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const [draft, setDraft] = useState(profile);
  const [existingLinks] = useState(() => separateProfileLinks(profile.links));
  const [handles, setHandles] = useState(existingLinks.handles);
  const [links, setLinks] = useState(() => existingLinks.additional.map((value, id) => ({ id, value })));
  const nextLinkId = useRef(links.length);
  const [saving, setSaving] = useState(false);
  const [pickingImage, setPickingImage] = useState(false);
  const [camera, setCamera] = useState<ImageField | null>(null);
  const [error, setError] = useState('');
  const cameraField = imageFields.find(({ key }) => key === camera);
  const busy = saving || pickingImage;

  function setField(key: 'name' | 'username' | 'gender' | 'location' | 'bio' | ImageField, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function changeImage(field: (typeof imageFields)[number], source: ImageSource) {
    if (busy) return;
    setError('');
    if (source === 'camera' && Platform.OS === 'web') {
      setCamera(field.key);
      return;
    }

    setPickingImage(true);
    try {
      const image = await pickProfileImage(source, field.maxEdge, field.key === 'photoUrl');
      if (image) setField(field.key, image);
    } catch (failure) {
      setError(failure instanceof Error && failure.name === 'NotAllowedError'
        ? 'Allow camera access in your device settings or choose Gallery.'
        : 'Couldn’t load that image. Try another photo.');
    } finally {
      setPickingImage(false);
    }
  }

  async function save() {
    if (busy) return;
    let updated = { ...profile, bio: draft.bio };

    if (section === 'details') {
      const name = draft.name.trim();
      const username = draft.username.trim().replace(/^@/, '');
      if (!name || !username) {
        setError('Enter your name and username.');
        return;
      }
      if (!/^[a-z0-9._-]+$/i.test(username)) {
        setError('Use letters, numbers, periods, underscores, or hyphens in your username.');
        return;
      }

      const profileLinks: string[] = [];
      for (const platform of socialPlatforms) {
        if (!handles[platform].trim()) continue;
        const link = socialProfileUrl(platform, handles[platform]);
        if (!link) {
          setError(`Enter your ${platformLabels[platform]} username.`);
          return;
        }
        profileLinks.push(link);
      }
      for (const { value } of links) {
        if (!value.trim()) continue;
        const link = normalizeProfileLink(value);
        if (!link) {
          setError('Enter full links starting with https:// or http://.');
          return;
        }
        profileLinks.push(link);
      }
      updated = {
        ...profile, name, username, gender: draft.gender, location: draft.location,
        links: profileLinks, photoUrl: draft.photoUrl, coverUrl: draft.coverUrl,
      };
    }

    setSaving(true);
    setError('');
    try {
      await onSave(updated);
      onClose();
    } catch {
      setSaving(false);
      setError('Couldn’t save your profile. Try again.');
    }
  }

  if (cameraField) {
    return (
      <ReaderDialog title={cameraField.label} onClose={() => setCamera(null)}>
        <ProfileWebCamera
          maxEdge={cameraField.maxEdge}
          frontCamera={cameraField.key === 'photoUrl'}
          onCapture={(image) => {
            setField(cameraField.key, image);
            setCamera(null);
          }}
        />
      </ReaderDialog>
    );
  }

  return (
    <ReaderDialog title={section === 'bio' ? 'Edit bio' : title} onClose={onClose} busy={busy}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
        {section === 'bio' ? (
          <TextInput accessibilityLabel="Bio" placeholder="Write a short bio" placeholderTextColor={palette.muted}
            style={[styles.input, styles.bioInput]} multiline editable={!busy} value={draft.bio}
            onChangeText={(value) => setField('bio', value)} />
        ) : (
          <>
            <ProfileInput label="Name" placeholder="Your name" autoCapitalize="words" maxLength={40} editable={!busy}
              value={draft.name} onChangeText={(value) => setField('name', value)} />
            <ProfileInput label="Username" placeholder="Your username" autoCapitalize="none" autoCorrect={false} editable={!busy}
              value={draft.username} onChangeText={(value) => setField('username', value)} />
            <ProfileInput label="Gender" placeholder="Optional" autoCapitalize="none" editable={!busy}
              value={draft.gender} onChangeText={(value) => setField('gender', value)} />
            <ProfileInput label="Location" placeholder="City or region (optional)" autoCapitalize="words" editable={!busy}
              value={draft.location} onChangeText={(value) => setField('location', value)} />

            <View style={styles.field}>
              <Text accessibilityRole="header" style={styles.label}>Public profile links</Text>
              {socialPlatforms.map((platform) => (
                <View key={platform} style={styles.socialRow}>
                  <View style={styles.socialLabel}>
                    <ProfileLinkIcon platform={platform} />
                    <Text style={styles.label}>{platformLabels[platform]}</Text>
                  </View>
                  <TextInput accessibilityLabel={`${platformLabels[platform]} username`} editable={!busy}
                    value={handles[platform]} onChangeText={(value) => setHandles((current) => ({ ...current, [platform]: value }))}
                    placeholder="Username" placeholderTextColor={palette.muted} autoCapitalize="none" autoCorrect={false}
                    style={[styles.input, styles.linkInput]} />
                </View>
              ))}
              {links.map(({ id, value }, index) => (
                <View key={id} style={styles.linkRow}>
                  <TextInput
                    accessibilityLabel={`Other profile link ${index + 1}`}
                    editable={!busy}
                    value={value}
                    onChangeText={(text) => setLinks((current) => current.map((link) => link.id === id ? { ...link, value: text } : link))}
                    placeholder="https://…"
                    placeholderTextColor={palette.muted}
                    keyboardType="url"
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[styles.input, styles.linkInput]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove profile link ${index + 1}`}
                    disabled={busy}
                    onPress={() => setLinks((current) => current.filter((link) => link.id !== id))}
                    style={({ pressed }) => [styles.removeLink, pressed && styles.pressed]}
                  >
                    <Ionicons name="close" size={20} color={palette.green} />
                  </Pressable>
                </View>
              ))}
              <EditorAction label="Add another link" icon="add" disabled={busy} onPress={() => {
                const id = nextLinkId.current++;
                setLinks((current) => [...current, { id, value: '' }]);
              }} />
            </View>

            {imageFields.map((field) => (
              <View key={field.key} style={styles.picture}>
                <Text accessibilityRole="header" style={styles.label}>{field.label}</Text>
                {field.key === 'photoUrl' ? (
                  <ReaderAvatar photoUrl={draft.photoUrl} size={64} />
                ) : (
                  <View style={styles.coverPreview}>
                    <Ionicons name="image-outline" size={24} color={palette.green} />
                    {!!draft.coverUrl && <Image accessible={false} source={{ uri: draft.coverUrl }} style={styles.coverImage} resizeMode="cover" />}
                  </View>
                )}
                <View style={styles.actions}>
                  <EditorAction label="Camera" accessibilityLabel={`Use camera for ${field.label.toLowerCase()}`} icon="camera-outline"
                    disabled={busy} onPress={() => void changeImage(field, 'camera')} />
                  <EditorAction label="Gallery" accessibilityLabel={`Choose ${field.label.toLowerCase()} from gallery`} icon="images-outline"
                    disabled={busy} onPress={() => void changeImage(field, 'gallery')} />
                  {!!draft[field.key] && (
                    <EditorAction label="Remove" accessibilityLabel={`Remove ${field.label.toLowerCase()}`} icon="trash-outline"
                      disabled={busy} onPress={() => setField(field.key, '')} />
                  )}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
      <View style={styles.footer}>
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void save()}
          style={({ pressed }) => [styles.save, (pressed || busy) && styles.pressed]}
        >
          <Text style={styles.saveLabel}>
            {saving ? 'Saving…' : pickingImage ? 'Preparing image…' : section === 'bio' ? 'Save bio' : 'Save profile'}
          </Text>
        </Pressable>
      </View>
    </ReaderDialog>
  );
}

function ProfileInput({ label, ...props }: TextInputProps & { label: string }) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        placeholderTextColor={palette.muted}
        style={styles.input}
      />
    </View>
  );
}

function EditorAction({ label, accessibilityLabel, icon, disabled, onPress }: {
  label: string;
  accessibilityLabel?: string;
  icon: keyof typeof Ionicons.glyphMap;
  disabled: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.action, (pressed || disabled) && styles.pressed]}
    >
      <Ionicons name={icon} size={17} color={palette.green} />
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

const useStyles = createThemedStyles(({ palette, colors }) => ({
  form: { gap: spacing.md, paddingBottom: spacing.xs },
  field: { gap: spacing.xs },
  label: { ...typography.caption, color: palette.forest },
  input: {
    minHeight: 48, borderWidth: 1, borderColor: palette.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9,
    fontFamily: platformFont, fontSize: 16, color: colors.ink,
  },
  bioInput: { minHeight: 120, textAlignVertical: 'top' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  socialRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.xs },
  socialLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, width: 98 },
  linkInput: { flex: 1, minWidth: 0 },
  removeLink: { height: 44, width: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: palette.sage },
  picture: { gap: spacing.sm, padding: spacing.sm, borderWidth: 1, borderColor: palette.line, borderRadius: 14 },
  coverPreview: { height: 96, overflow: 'hidden', borderRadius: 10, backgroundColor: palette.sage, alignItems: 'center', justifyContent: 'center' },
  coverImage: { position: 'absolute', top: 0, left: 0, height: '100%', width: '100%' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  action: {
    minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    paddingHorizontal: spacing.sm, borderRadius: 10, backgroundColor: palette.sage,
  },
  actionLabel: { ...typography.caption, color: palette.green },
  footer: { gap: spacing.xs, paddingTop: spacing.sm },
  save: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: palette.greenFill },
  saveLabel: { ...typography.caption, color: colors.white },
  pressed: { opacity: 0.72 },
  error: { ...typography.caption, color: palette.danger },
}));
