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
function ReaderNavigator() {
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 900;
  const { colors } = useAppTheme();
  return <ReaderTabs.Navigator screenOptions={{ headerShown: false, tabBarPosition: desktop ? 'top' : 'bottom', tabBarActiveTintColor: colors.accent, tabBarStyle: { paddingHorizontal: desktop ? Math.max(32, (width - 1104) / 2) : 0, minHeight: desktop ? 50 : 62, paddingTop: 6 }, tabBarInactiveTintColor: colors.muted, tabBarLabelStyle: { fontSize: 11, fontFamily: 'Manrope_700Bold', marginBottom: 5 } }}><ReaderTabs.Screen name="Home" component={ReaderHomeScreen} options={{ tabBarIcon: tabIcon('home-outline') }} /><ReaderTabs.Screen name="Explore" component={ExploreScreen} options={{ tabBarIcon: tabIcon('compass-outline') }} /><ReaderTabs.Screen name="Library" component={LibraryScreen} options={{ tabBarIcon: tabIcon('library-outline') }} /><ReaderTabs.Screen name="Notification Feed" component={NotificationScreen} options={{ tabBarLabel: 'Alerts', tabBarIcon: tabIcon('notifications-outline') }} /><ReaderTabs.Screen name="Profile" component={ProfileScreen} options={{ tabBarIcon: tabIcon('person-outline') }} /><ReaderTabs.Screen name="Book reader" component={BookReaderScreen} options={{ tabBarItemStyle: { display: 'none' }, tabBarButton: () => null }} /></ReaderTabs.Navigator>; }
function WriterNavigator() {
  const { colors } = useAppTheme();
  return <WriterTabs.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.accent }}><WriterTabs.Screen name="Workspace" component={WriterHomeScreen} options={{ tabBarIcon: tabIcon('create-outline') }} /><WriterTabs.Screen name="Drafts" component={WriterBookEditorScreen} options={{ tabBarIcon: tabIcon('documents-outline') }} /><WriterTabs.Screen name="Profile" component={ProfileScreen} options={{ tabBarIcon: tabIcon('person-outline') }} /></WriterTabs.Navigator>; }

export function AppNavigator() {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { activeMode, loading } = useApp(); if (loading) return <View style={styles.loading}><ActivityIndicator color={colors.accent} /></View>; return <RootStack.Navigator screenOptions={{ headerShown: false }}>{activeMode === 'READER' ? <RootStack.Screen name="Reader" component={ReaderNavigator} /> : <RootStack.Screen name="Writer" component={WriterNavigator} />}</RootStack.Navigator>; }

const useStyles = createThemedStyles(({ colors }) => ({ loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }, switcher: { marginRight: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: 20, backgroundColor: colors.accentSoft }, switcherText: { color: colors.accent, fontFamily: platformFont, fontSize: 12, fontWeight: '700' } }));
