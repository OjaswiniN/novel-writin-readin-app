import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from './AppProvider';
import { ReaderHomeScreen } from '../features/reader/ReaderHomeScreen';
import { LibraryScreen } from '../features/reader/LibraryScreen';
import { WriterHomeScreen } from '../features/writer/WriterHomeScreen';
import { colors, platformFont, spacing } from '../shared/design/theme';
import type { AppMode } from '../shared/types/domain';

const ReaderTabs = createBottomTabNavigator();
const WriterTabs = createBottomTabNavigator();
const RootStack = createNativeStackNavigator();

function ModeSwitcher() {
  const { activeMode, setActiveMode } = useApp();
  const next: AppMode = activeMode === 'READER' ? 'WRITER' : 'READER';
  return <Pressable onPress={() => void setActiveMode(next)} style={styles.switcher} accessibilityRole="button" accessibilityLabel={`Switch to ${next.toLowerCase()} mode`}><Text style={styles.switcherText}>{next === 'READER' ? 'Reader' : 'Writer'} mode</Text></Pressable>;
}

function ReaderNavigator() { return <ReaderTabs.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.ink, tabBarInactiveTintColor: colors.muted, tabBarLabelStyle: { fontSize: 11 } }}><ReaderTabs.Screen name="Home" component={ReaderHomeScreen} /><ReaderTabs.Screen name="Browse" component={PlaceholderScreen} /><ReaderTabs.Screen name="Library" component={LibraryScreen} /><ReaderTabs.Screen name="Notifications" component={PlaceholderScreen} /><ReaderTabs.Screen name="Profile" component={PlaceholderScreen} /></ReaderTabs.Navigator>; }
function WriterNavigator() { return <WriterTabs.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.accent }}><WriterTabs.Screen name="Workspace" component={WriterHomeScreen} /><WriterTabs.Screen name="Drafts" component={PlaceholderScreen} /><WriterTabs.Screen name="Profile" component={PlaceholderScreen} /></WriterTabs.Navigator>; }
function PlaceholderScreen() { return <View style={styles.placeholder}><Text style={styles.placeholderTitle}>Coming next</Text><Text style={styles.placeholderBody}>This space is reserved for the next feature slice.</Text></View>; }

export function AppNavigator() { const { activeMode, loading } = useApp(); if (loading) return <View style={styles.loading}><ActivityIndicator color={colors.accent} /></View>; return <RootStack.Navigator screenOptions={{ headerShown: false }}>{activeMode === 'READER' ? <RootStack.Screen name="Reader" component={ReaderNavigator} /> : <RootStack.Screen name="Writer" component={WriterNavigator} />}</RootStack.Navigator>; }

const styles = StyleSheet.create({ loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }, switcher: { marginRight: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: 20, backgroundColor: colors.accentSoft }, switcherText: { color: colors.accent, fontFamily: platformFont, fontSize: 12, fontWeight: '700' }, placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, backgroundColor: colors.background }, placeholderTitle: { fontFamily: platformFont, fontSize: 24, fontWeight: '700', color: colors.ink }, placeholderBody: { fontFamily: platformFont, fontSize: 16, lineHeight: 24, color: colors.muted, textAlign: 'center', marginTop: spacing.sm } });
