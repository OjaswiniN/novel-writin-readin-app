import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type PropsWithChildren } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../app/AppProvider';
import {javaMode,javaRequest} from '../../data/javaCloud';
import { spacing, typography } from '../../shared/design/theme';
import type { AppMode, Book } from '../../shared/types/domain';
import { StoryRow } from '../reader/ReaderStoryPreview';
import { createThemedStyles, useAppTheme } from '../../shared/design/AppTheme';
import { accountPageTitles, ProfileAccountSettings, type AccountSettingsView } from './ProfileAccountSettings';

const pageTitles = { settings: 'Settings', premium: 'Premium', subscription: 'Subscription', ...accountPageTitles } as const;
export type SettingsView = keyof typeof pageTitles;

export function ProfileSettingsPage({
  view, activeMode, premiumBooks, onBack, onEditProfile, onPreviewProfile,
  onManageLibrary, onManageRestrictions, onSwitchMode, onOpenPage, onOpenBook,
}: {
  view: SettingsView;
  activeMode: AppMode;
  premiumBooks: Book[];
  onBack: () => void;
  onEditProfile: () => void;
  onPreviewProfile: () => void;
  onManageLibrary: () => void;
  onManageRestrictions: () => void;
  onSwitchMode: (mode: AppMode) => Promise<void>;
  onOpenPage: (view: Exclude<SettingsView, 'settings'>) => void;
  onOpenBook: (id: string) => void;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  const { readerSettings,cloud } = useApp();
  const [staff,setStaff]=useState(false);
  useEffect(()=>{let current=true;setStaff(false);if(javaMode&&cloud.session?.token)javaRequest<{role:string}>('/admin/me',cloud.session.token).then(v=>{if(current)setStaff(v.role==='admin'||v.role==='moderator')}).catch(()=>{});return()=>{current=false}},[cloud.session?.token]);
  const [switching, setSwitching] = useState(false);
  const [modeError, setModeError] = useState(false);
  const nextMode = activeMode === 'READER' ? 'WRITER' : 'READER';
  const nextModeLabel = nextMode === 'WRITER' ? 'Writer' : 'Reader';

  async function switchMode() {
    if (switching) return;
    setSwitching(true);
    setModeError(false);
    try {
      await onSwitchMode(nextMode);
    } catch {
      setSwitching(false);
      setModeError(true);
    }
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={view === 'settings' ? 'Back to my profile' : 'Back to Settings'}
            onPress={onBack}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <Ionicons name="arrow-back" size={22} color={palette.green} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>{pageTitles[view]}</Text>
          <View style={styles.headerSpacer} />
        </View>
      </View>

      <ScrollView key={view} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          {view === 'settings' && (
            <>
              <SettingsGroup title="Account">
                <SettingRow label="User profile" icon="person-outline" onPress={onEditProfile} />
                <SettingRow label="Preview public profile" icon="eye-outline" onPress={onPreviewProfile} />
                {javaMode&&<SettingRow label={pageTitles.account} icon="person-circle-outline" onPress={()=>onOpenPage('account')}/>}
                <SettingRow label={pageTitles.security} icon="lock-closed-outline" onPress={() => onOpenPage('security')} />
                <SettingRow label={pageTitles.notifications} icon="notifications-outline" onPress={() => onOpenPage('notifications')} />
                {(!javaMode||activeMode==='READER')&&<SettingRow label={pageTitles.content} icon="language-outline" onPress={() => onOpenPage('content')} />}
                <SettingRow label={pageTitles.theme} icon="contrast-outline" value={readerSettings.theme === 'light' ? 'Light' : 'Dark'}
                  onPress={() => onOpenPage('theme')} />
              </SettingsGroup>

              <SettingsGroup title="Membership">
                <SettingRow label="Premium" icon="diamond-outline" onPress={() => onOpenPage('premium')} />
                <SettingRow label="Subscription" icon="card-outline" onPress={() => onOpenPage('subscription')} />
              </SettingsGroup>

              <SettingsGroup title="Privacy">
                {javaMode&&<SettingRow label={pageTitles.reports} icon="flag-outline" onPress={()=>onOpenPage('reports')}/>}
                {javaMode&&activeMode==='READER'&&<SettingRow label={pageTitles.activity} icon="calendar-outline" onPress={()=>onOpenPage('activity')}/>}
                {activeMode==='READER'&&<SettingRow label="Public library" icon="library-outline" onPress={onManageLibrary} />}
                {javaMode?<SettingRow label="Social permissions & blocked accounts" icon="shield-outline" onPress={()=>onOpenPage('social')}/>:<SettingRow label="Muted and blocked readers" icon="shield-outline" onPress={onManageRestrictions} />}
              </SettingsGroup>

              <SettingsGroup title="Workspace">
                <SettingRow
                  label={switching ? 'Switching mode…' : `Switch to ${nextModeLabel} mode`}
                  icon={nextMode === 'WRITER' ? 'create-outline' : 'book-outline'}
                  disabled={switching}
                  onPress={() => void switchMode()}
                />
              </SettingsGroup>
              {modeError && <Text accessibilityRole="alert" style={styles.error}>Couldn’t switch modes. Try again.</Text>}

              <SettingsGroup title="Company & support">
                {staff&&<SettingRow label={pageTitles.moderation} icon="shield-checkmark-outline" onPress={()=>onOpenPage('moderation')}/>}
                <SettingRow label={pageTitles.terms} icon="document-text-outline" onPress={() => onOpenPage('terms')} />
                {javaMode&&<SettingRow label={pageTitles.feedback} icon="chatbox-ellipses-outline" onPress={()=>onOpenPage('feedback')}/>}
                <SettingRow label={pageTitles.help} icon="help-circle-outline" onPress={() => onOpenPage('help')} />
                <SettingRow label={pageTitles.about} icon="information-circle-outline" onPress={() => onOpenPage('about')} />
              </SettingsGroup>
            </>
          )}

          {view === 'premium' && (
            <View style={styles.group}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Premium stories</Text>
              {premiumBooks.length > 0 ? premiumBooks.map((book) => (
                <StoryRow key={book.id} book={book} onOpen={() => onOpenBook(book.id)} />
              )) : (
                <MembershipNotice icon="diamond-outline">No premium stories are available yet.</MembershipNotice>
              )}
            </View>
          )}

          {view === 'subscription' && (
            <View style={styles.group}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Plans and billing</Text>
              <MembershipNotice icon="card-outline">Subscription plans aren’t available yet.</MembershipNotice>
            </View>
          )}

          {Object.hasOwn(accountPageTitles, view) && <ProfileAccountSettings view={view as AccountSettingsView} />}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function MembershipNotice({ icon, children }: { icon: keyof typeof Ionicons.glyphMap; children: string }) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  return (
    <View style={styles.notice}>
      <View style={styles.noticeIcon}><Ionicons name={icon} size={23} color={palette.gold} /></View>
      <Text style={styles.noticeText}>{children}</Text>
    </View>
  );
}

function SettingsGroup({ title, children }: PropsWithChildren<{ title: string }>) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.groupTitle}>{title}</Text>
      <View style={styles.groupRows}>{children}</View>
    </View>
  );
}

function SettingRow({ label, value, icon, onPress, disabled = false }: {
  label: string;
  value?: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
}) {
  const styles = useStyles();
  const { palette } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={value ? { text: value } : undefined}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, (pressed || disabled) && styles.pressed]}
    >
      <View style={styles.rowIcon}><Ionicons name={icon} size={19} color={palette.green} /></View>
      <Text style={styles.rowLabel}>{label}</Text>
      {!!value && <Text style={styles.rowValue}>{value}</Text>}
      <Ionicons name="chevron-forward" size={16} color={palette.muted} />
    </Pressable>
  );
}

const useStyles = createThemedStyles(({ palette }) => ({
  screen: { flex: 1, backgroundColor: palette.paper },
  header: { backgroundColor: palette.panel, borderBottomWidth: 1, borderBottomColor: palette.line },
  headerContent: {
    width: '100%', maxWidth: 688, alignSelf: 'center', flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  headerSpacer: { width: 44 },
  title: { ...typography.title, flex: 1, textAlign: 'center', color: palette.forest },
  scrollContent: { padding: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.xxl },
  content: { width: '100%', maxWidth: 656, alignSelf: 'center', gap: spacing.lg },
  group: { gap: spacing.sm },
  groupTitle: { ...typography.caption, color: palette.muted, paddingHorizontal: spacing.xs },
  sectionTitle: { ...typography.heading, color: palette.forest },
  notice: {
    gap: spacing.md, alignItems: 'center', padding: spacing.lg, borderWidth: 1,
    borderColor: palette.line, borderRadius: 16, backgroundColor: palette.panel,
  },
  noticeIcon: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.forestFill },
  noticeText: { ...typography.body, color: palette.muted, textAlign: 'center' },
  groupRows: { gap: 1, overflow: 'hidden', borderWidth: 1, borderColor: palette.line, borderRadius: 16, backgroundColor: palette.line },
  row: {
    minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: palette.panel,
  },
  rowIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.sage },
  rowLabel: { ...typography.caption, flex: 1, fontSize: 14, color: palette.forest },
  rowValue: { ...typography.caption, color: palette.muted },
  pressed: { opacity: 0.72 },
  error: { ...typography.caption, color: palette.danger },
}));
