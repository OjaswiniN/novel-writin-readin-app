import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Platform, useWindowDimensions, Pressable, Text, View } from 'react-native';
import { useApp } from './AppProvider';
import { ReaderHomeScreen } from '../features/reader/ReaderHomeScreen';
import { LibraryScreen } from '../features/reader/LibraryScreen';
import { ExploreScreen } from '../features/reader/ExploreScreen';
import { NotificationScreen } from '../features/reader/NotificationScreen';
import { BookReaderScreen } from '../features/reader/BookReaderScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { WriterHomeScreen } from '../features/writer/WriterHomeScreen';
import { WriterBookEditorScreen } from '../features/writer/WriterBookEditorScreen';
import { platformFont, spacing } from '../shared/design/theme';
import type { AppMode } from '../shared/types/domain';
import { createThemedStyles, useAppTheme } from '../shared/design/AppTheme';

export type ReaderTabParamList = {
  Home: undefined;
  Explore: { all?: boolean } | undefined;
  Library: undefined;
  'Notification Feed': undefined;
  Profile: undefined;
  'Book reader': { bookTitle?: string; chapterTitle?: string; kind?: string } | undefined;
};

const ReaderTabs = createBottomTabNavigator<ReaderTabParamList>();
const WriterTabs = createBottomTabNavigator();
const RootStack = createNativeStackNavigator();

function ModeSwitcher() {
  const styles = useStyles();
  const { activeMode, setActiveMode } = useApp();
  const next: AppMode = activeMode === 'READER' ? 'WRITER' : 'READER';
  return <Pressable onPress={() => void setActiveMode(next)} style={styles.switcher} accessibilityRole="button" accessibilityLabel={`Switch to ${next.toLowerCase()} mode`}><Text style={styles.switcherText}>{next === 'READER' ? 'Reader' : 'Writer'} mode</Text></Pressable>;
}

function tabIcon(name: keyof typeof Ionicons.glyphMap) { return ({ color, size }: { color: string; size: number }) => <Ionicons name={name} size={size} color={color} />; }
function useFooterOptions() {
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  const web = Platform.OS === 'web';
  return {
    headerShown: false,
    tabBarPosition: 'bottom' as const,
    tabBarLabelPosition: wide ? 'beside-icon' as const : 'below-icon' as const,
    tabBarActiveTintColor: '#271842',
    tabBarActiveBackgroundColor: '#DECEFF',
    tabBarInactiveTintColor: '#E6E0F4',
    tabBarStyle: {
      backgroundColor: '#211B35',
      borderTopWidth: 0,
      borderRadius: web ? 28 : 0,
      marginHorizontal: web ? Math.max(8, (width - 790) / 2) : 0,
      marginVertical: web ? 8 : 0,
      paddingHorizontal: 6,
      paddingTop: 6,
      ...(web ? { height: wide ? 60 : 68, paddingBottom: 6 } : { minHeight: 68 }),
    },
    tabBarItemStyle: { borderRadius: 23, overflow: 'hidden' as const },
    tabBarLabelStyle: { fontSize: wide ? 14 : 11, fontFamily: 'Manrope_700Bold', marginBottom: wide ? 0 : 4 },
  };
}

function ReaderNavigator() {
  const options = useFooterOptions();
  return <ReaderTabs.Navigator screenOptions={options}>
    <ReaderTabs.Screen name="Home" component={ReaderHomeScreen} options={{ tabBarIcon: tabIcon('home-outline') }} />
    <ReaderTabs.Screen name="Explore" component={ExploreScreen} options={{ tabBarIcon: tabIcon('compass-outline') }} />
    <ReaderTabs.Screen name="Library" component={LibraryScreen} options={{ tabBarIcon: tabIcon('library-outline') }} />
    <ReaderTabs.Screen name="Notification Feed" component={NotificationScreen} options={{ tabBarLabel: 'Alerts', tabBarIcon: tabIcon('notifications-outline') }} />
    <ReaderTabs.Screen name="Profile" component={ProfileScreen} options={{ tabBarIcon: tabIcon('person-outline') }} />
    <ReaderTabs.Screen name="Book reader" component={BookReaderScreen} options={{ tabBarItemStyle: { display: 'none' }, tabBarButton: () => null }} />
  </ReaderTabs.Navigator>;
}
function WriterNavigator() {
  const options = useFooterOptions();
  return <WriterTabs.Navigator screenOptions={options}>
    <WriterTabs.Screen name="Workspace" component={WriterHomeScreen} options={{ tabBarIcon: tabIcon('create-outline') }} />
    <WriterTabs.Screen name="Local drafts" component={WriterBookEditorScreen} options={{ tabBarIcon: tabIcon('documents-outline') }} />
    <WriterTabs.Screen name="Profile" component={ProfileScreen} options={{ tabBarIcon: tabIcon('person-outline') }} />
  </WriterTabs.Navigator>;
}

export function AppNavigator() {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { activeMode, loading } = useApp(); if (loading) return <View style={styles.loading}><ActivityIndicator color={colors.accent} /></View>; return <RootStack.Navigator screenOptions={{ headerShown: false }}>{activeMode === 'READER' ? <RootStack.Screen name="Reader" component={ReaderNavigator} /> : <RootStack.Screen name="Writer" component={WriterNavigator} />}</RootStack.Navigator>; }

const useStyles = createThemedStyles(({ colors }) => ({ loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }, switcher: { marginRight: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: 20, backgroundColor: colors.accentSoft }, switcherText: { color: colors.accent, fontFamily: platformFont, fontSize: 12, fontWeight: '700' } }));
