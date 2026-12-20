import { Ionicons } from '@expo/vector-icons';
import { useState, type PropsWithChildren } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { useApp } from '../../app/AppProvider';
import {javaMode} from '../../data/javaCloud';
import {LiveNotificationPreferences,LiveSocialPermissions} from './LiveAccountPanels';
import {ReportsSafetyCentre,ModerationConsole} from './ReportSafety';
import {ReadingActivityPanel} from '../reader/ReadingActivityPanel';
import {DiscoveryPreferencesPanel} from '../reader/DiscoveryPreferencesPanel';
import {LiveAccountManagement} from './LiveAccountManagement';
import type { ReaderSettings } from '../../data/readerSettings';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';
import { appThemes, spacing, typography, type ThemeMode } from '../../shared/design/theme';
import { getPublishedBooks, getReaderGenres } from '../reader/readerCatalog';

export const accountPageTitles = {
  security: 'Password & security',
  account: 'Account management',
  feedback: 'Send feedback',
  reports: 'Reports & safety',
  moderation: 'Moderation console',
  notifications: 'Notifications',
  social: 'Social permissions',
  content: 'Language & content preferences',
  activity: 'Reading activity',
  theme: 'Theme',
  terms: 'Terms and Conditions',
  help: 'Help',
  about: 'About Us',
} as const;

export type AccountSettingsView = keyof typeof accountPageTitles;
const storyLanguages = ['English', 'Hindi', 'Bengali', 'Gujarati', 'Marathi', 'Punjabi', 'Tamil', 'Telugu', 'Urdu'];
const themeOptions = [
  { value: 'light', label: 'Light', icon: 'sunny-outline' },
  { value: 'dark', label: 'Dark', icon: 'moon-outline' },
] as const;

export function ProfileAccountSettings({ view }: { view: AccountSettingsView }) {
  const { books, readerSettings, updateReaderSettings } = useApp();
  const { palette } = useAppTheme();
  const styles = useStyles();
  const [languages, setLanguages] = useState(readerSettings.preferredLanguages);
  const [genres, setGenres] = useState(readerSettings.preferredGenres);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<'saved' | 'error' | null>(null);

  async function save(changes: Partial<ReaderSettings>, confirm = false) {
    if (saving) return;
    setSaving(true);
    setStatus(null);
    try {
      await updateReaderSettings(changes);
      if (confirm) setStatus('saved');
    } catch {
      setStatus('error');
    } finally {
      setSaving(false);
    }
  }

  const published = view === 'content' ? getPublishedBooks(books) : [];

  return (
    <>
      {view === 'theme' && (
        <View accessibilityRole="radiogroup" accessibilityLabel="Theme" style={styles.themeChoices}>
          {themeOptions.map(({ value, label, icon }) => (
            <ThemeChoice key={value} value={value} label={label} icon={icon} selected={readerSettings.theme === value}
              disabled={saving} onChoose={() => void save({ theme: value })} />
          ))}
        </View>
      )}

      {view==='notifications'&&javaMode&&<LiveNotificationPreferences/>}
      {view==='social'&&javaMode&&<LiveSocialPermissions/>}
      {view === 'notifications' && !javaMode && (
        <SettingsCard>
          <View style={styles.settingRow}>
            <View style={styles.rowText}>
              <Text style={styles.label}>In-app notifications</Text>
              <Text style={styles.detail}>Show updates in the Notifications tab.</Text>
            </View>
            <Switch accessibilityLabel="In-app notifications" disabled={saving} value={readerSettings.inAppNotifications}
              onValueChange={(value) => void save({ inAppNotifications: value })}
              trackColor={{ false: palette.line, true: palette.greenFill }} />
          </View>
          <View style={[styles.settingRow, styles.divider]}>
            <Text style={[styles.label, styles.rowText]}>Email notifications</Text>
            <Text style={styles.detail}>Not available</Text>
          </View>
        </SettingsCard>
      )}

      {view==='content'&&javaMode&&<DiscoveryPreferencesPanel/>}
      {view==='activity'&&javaMode&&<ReadingActivityPanel/>}
      {view === 'content' && !javaMode && (
        <>
          <SettingsCard>
            <View style={styles.settingRow}>
              <Text style={[styles.label, styles.rowText]}>App language</Text>
              <Text style={styles.detail}>English</Text>
            </View>
          </SettingsCard>
          <Text style={styles.detail}>Stories that match your preferences appear first when you browse or search.</Text>
          <ChoiceGroup label="Story languages" values={combineChoices(storyLanguages, published.map((book) => book.language ?? ''), languages)}
            selected={languages} disabled={saving} onChange={(values) => { setLanguages(values); setStatus(null); }} />
          <ChoiceGroup label="Genres you enjoy" values={combineChoices(getReaderGenres(published), genres)}
            selected={genres} disabled={saving} onChange={(values) => { setGenres(values); setStatus(null); }} />
          <Pressable accessibilityRole="button" disabled={saving} style={({ pressed }) => [styles.save, (pressed || saving) && styles.pressed]}
            onPress={() => void save({ preferredLanguages: languages, preferredGenres: genres }, true)}>
            <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save preferences'}</Text>
          </Pressable>
        </>
      )}

      {javaMode&&view==='reports'&&<ReportsSafetyCentre/>}
      {javaMode&&view==='moderation'&&<ModerationConsole/>}
      {javaMode&&(view==='security'||view==='account'||view==='feedback')&&<LiveAccountManagement key={view} section={view}/>}
      {((view === 'security'&&!javaMode)|| view === 'terms') && (
        <SettingsCard><Text style={[styles.detail, styles.cardText]}>Not available</Text></SettingsCard>
      )}

      {view === 'help' && (
        <SettingsCard>
          <View style={styles.helpItem}>
            <Text accessibilityRole="header" style={styles.label}>Find a story</Text>
            <Text style={styles.detail}>Search for a title, author, genre, or tag on Home or Explore.</Text>
          </View>
          <View style={[styles.helpItem, styles.divider]}>
            <Text accessibilityRole="header" style={styles.label}>Manage your library</Text>
            <Text style={styles.detail}>Open a saved story’s menu in Library to archive it or remove it. Restore archived stories from Archive.</Text>
          </View>
          <View style={[styles.helpItem, styles.divider]}>
            <Text accessibilityRole="header" style={styles.label}>Manage your profile</Text>
            <Text style={styles.detail}>Edit your account details in Settings. Add or change your bio under About on your profile.</Text>
          </View>
        </SettingsCard>
      )}

      {view === 'about' && (
        <SettingsCard>
          <View style={styles.helpItem}>
            <Text accessibilityRole="header" style={styles.label}>Taleo</Text>
            <Text style={styles.detail}>Taleo is a place to discover stories, organize your reading library, and write and share stories of your own.</Text>
          </View>
        </SettingsCard>
      )}

      {status === 'saved' && <Text accessibilityLiveRegion="polite" style={styles.success}>Preferences saved.</Text>}
      {status === 'error' && <Text accessibilityRole="alert" style={styles.error}>Couldn’t save your settings. Try again.</Text>}
    </>
  );
}

function combineChoices(...groups: string[][]) {
  const values = new Map<string, string>();
  for (const option of groups.flat()) {
    const value = option.trim();
    if (value && !values.has(value.toLowerCase())) values.set(value.toLowerCase(), value);
  }
  return [...values.values()];
}

function SettingsCard({ children }: PropsWithChildren) {
  const styles = useStyles();
  return <View style={styles.card}>{children}</View>;
}

function ChoiceGroup({ label, values, selected, disabled, onChange }: {
  label: string;
  values: string[];
  selected: string[];
  disabled: boolean;
  onChange: (values: string[]) => void;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const selectedKeys = new Set(selected.map((value) => value.toLowerCase()));
  return (
    <View style={styles.choiceGroup}>
      <Text accessibilityRole="header" style={styles.label}>{label}</Text>
      <View style={styles.choices}>
        {values.map((value) => {
          const key = value.toLowerCase();
          const checked = selectedKeys.has(key);
          return (
            <Pressable key={value} accessibilityRole="checkbox" accessibilityLabel={value} aria-checked={checked} disabled={disabled}
              style={({ pressed }) => [styles.choice, checked && styles.choiceSelected, pressed && styles.pressed]}
              onPress={() => onChange(checked ? selected.filter((item) => item.toLowerCase() !== key) : [...selected, value])}>
              {checked && <Ionicons name="checkmark" size={16} color={palette.green} />}
              <Text style={styles.choiceLabel}>{value}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function ThemeChoice({ value, label, icon, selected, disabled, onChoose }: {
  value: ThemeMode;
  label: string;
  icon: 'sunny-outline' | 'moon-outline';
  selected: boolean;
  disabled: boolean;
  onChoose: () => void;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const preview = appThemes[value].palette;
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} aria-checked={selected} disabled={disabled}
      style={({ pressed }) => [styles.themeChoice, selected && styles.choiceSelected, pressed && styles.pressed]} onPress={onChoose}>
      <View style={[styles.themePreview, { backgroundColor: preview.paper, borderColor: preview.line }]}>
        <View style={[styles.previewLine, { backgroundColor: preview.green }]} />
        <View style={[styles.previewPanel, { backgroundColor: preview.panel, borderColor: preview.line }]}>
          <View style={[styles.previewTitle, { backgroundColor: preview.forest }]} />
          <View style={[styles.previewLine, { backgroundColor: preview.line }]} />
        </View>
      </View>
      <View style={styles.themeLabel}>
        <Ionicons name={icon} size={20} color={palette.green} />
        <Text style={[styles.label, styles.rowText]}>{label}</Text>
        <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={selected ? palette.green : palette.muted} />
      </View>
    </Pressable>
  );
}

const useStyles = createThemedStyles(({ palette }) => ({
  card: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 16 },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 60, padding: spacing.md },
  rowText: { flex: 1, minWidth: 0 },
  divider: { borderTopWidth: 1, borderTopColor: palette.line },
  label: { ...typography.heading, fontSize: 15, lineHeight: 22, color: palette.forest },
  detail: { ...typography.body, fontSize: 14, lineHeight: 21, color: palette.muted },
  cardText: { padding: spacing.md },
  helpItem: { padding: spacing.md, gap: spacing.xs },
  themeChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  themeChoice: {
    flex: 1, minWidth: 104, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line,
    borderRadius: 16, padding: spacing.sm, gap: spacing.sm,
  },
  themePreview: { height: 96, borderWidth: 1, borderRadius: 10, padding: spacing.sm, gap: spacing.sm },
  previewLine: { height: 4, width: '40%', borderRadius: 2 },
  previewPanel: { flex: 1, borderWidth: 1, borderRadius: 6, gap: spacing.xs, padding: spacing.sm },
  previewTitle: { height: 6, width: '55%', borderRadius: 3 },
  themeLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 30 },
  choiceGroup: { gap: spacing.sm },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44, paddingHorizontal: spacing.md,
    borderWidth: 1, borderColor: palette.line, borderRadius: 22, backgroundColor: palette.panel,
  },
  choiceSelected: { borderColor: palette.green, backgroundColor: palette.sage },
  choiceLabel: { ...typography.caption, color: palette.forest },
  save: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: palette.greenFill },
  saveText: { ...typography.caption, color: palette.cream },
  pressed: { opacity: 0.72 },
  success: { ...typography.caption, color: palette.green },
  error: { ...typography.caption, color: palette.danger },
}));
