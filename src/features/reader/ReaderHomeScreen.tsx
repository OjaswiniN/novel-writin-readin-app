import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/AppProvider';
import { Screen } from '../../shared/design/Screen';
import { colors, platformFont, spacing, typography } from '../../shared/design/theme';
import { categories } from '../../data/mock/mockRepository';

const shelfBooks = [
  { title: 'Letters After Rain', author: 'Asha Menon', category: 'Romance' },
  { title: 'Paper Lanterns', author: 'Ren Okafor', category: 'Romance' },
  { title: 'Second Spring', author: 'Tej Rao', category: 'Romance' },
  { title: 'Chai and Chaos', author: 'Mira Joshi', category: 'Comedy' },
  { title: 'Wrong Number', author: 'Kabir Sen', category: 'Comedy' },
  { title: "The Landlord's Parrot", author: 'Dev Iyer', category: 'Comedy' },
];

function MiniBook({ title, author, category }: { title: string; author: string; category: string }) {
  return <View style={styles.miniBook}><View style={styles.miniCover}><Text style={styles.coverLetter}>{title.slice(0, 1)}</Text></View><Text style={styles.miniTitle} numberOfLines={2}>{title}</Text><Text style={styles.miniAuthor} numberOfLines={1}>{author}</Text><Text style={styles.miniTag}>{category}</Text></View>;
}

function Shelf({ title, books }: { title: string; books: typeof shelfBooks }) {
  return <View style={styles.shelf}><View style={styles.sectionRow}><Text style={styles.section}>{title}</Text><Text style={styles.seeAll}>See all ›</Text></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelfContent}>{books.map((book) => <MiniBook key={book.title} {...book} />)}</ScrollView></View>;
}

export function ReaderHomeScreen() {
  const { books } = useApp();
  const [selectedCategory, setSelectedCategory] = useState('For you');
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const titleTranslate = useRef(new Animated.Value(8)).current;
  useEffect(() => { Animated.parallel([Animated.timing(titleOpacity, { toValue: 1, duration: 600, useNativeDriver: true }), Animated.spring(titleTranslate, { toValue: 0, friction: 8, useNativeDriver: true })]).start(); }, [titleOpacity, titleTranslate]);
  return <Screen>
    <View style={styles.topLine}><Text style={styles.brand}>wrivo</Text><Text style={styles.mode}>READER</Text></View>
    <Animated.View style={{ opacity: titleOpacity, transform: [{ translateY: titleTranslate }] }}><Text style={styles.eyebrow}>A LITTLE SOMETHING TO READ</Text><Text style={styles.title}>Stories for your{`\n`}current mood.</Text></Animated.View>
    <Text style={styles.intro}>Discover new voices, revisit old favourites, and make your reading space your own.</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>{categories.map((category) => <Pressable key={category} onPress={() => setSelectedCategory(category)} style={[styles.category, selectedCategory === category && styles.categoryActive]}><Text style={[styles.categoryText, selectedCategory === category && styles.categoryTextActive]}>{category}</Text></Pressable>)}</ScrollView>
    <View style={styles.sectionRow}><Text style={styles.section}>Continue from your history</Text><Text style={styles.seeAll}>See all</Text></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelfContent}>{books.slice(0, 3).map((book) => <MiniBook key={book.id} title={book.title} author={book.author} category="In progress" />)}</ScrollView>
    <Shelf title="What's hot right now" books={shelfBooks.slice(0, 3)} />
    <Shelf title="Latest on Wrivo" books={shelfBooks.slice(3)} />
    <View style={styles.sectionRow}><View><Text style={styles.section}>Your favourite tags</Text><Text style={styles.sectionSub}>Save tags in your profile to tune recommendations.</Text></View><Text style={styles.seeAll}>Edit</Text></View>
    <View style={styles.tagGrid}>{['Romance', 'Fantasy', 'Slice of Life', 'Poetry'].map((tag) => <Pressable key={tag} style={styles.tag}><Text style={styles.tagText}>{tag}</Text><Text style={styles.tagArrow}>›</Text></Pressable>)}</View>
    <View style={styles.discoveryCard}><Text style={styles.discoveryEyebrow}>BUILT AROUND YOUR TASTE</Text><Text style={styles.discoveryTitle}>Your profile makes Wrivo feel like yours.</Text><Text style={styles.discoveryBody}>Save favourite tags and we’ll surface the best-ranked stories in each one.</Text></View>
  </Screen>;
}

const styles = StyleSheet.create({ topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg }, brand: { fontFamily: 'Georgia', fontSize: 30, fontWeight: '700', fontStyle: 'italic', color: colors.ink, letterSpacing: -1.5 }, mode: { ...typography.caption, fontFamily: platformFont, color: colors.accent, letterSpacing: 1.4 }, eyebrow: { ...typography.caption, fontFamily: platformFont, color: colors.accent, letterSpacing: 1.2, marginBottom: spacing.sm }, title: { ...typography.display, fontFamily: 'Georgia', fontStyle: 'italic', color: colors.ink, letterSpacing: -1.2 }, intro: { ...typography.body, fontFamily: platformFont, color: colors.muted, marginTop: spacing.md, marginBottom: spacing.lg }, categoryRow: { gap: spacing.sm, paddingBottom: spacing.lg }, category: { borderWidth: 1, borderColor: colors.border, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: 24, backgroundColor: colors.surface }, categoryActive: { backgroundColor: colors.ink, borderColor: colors.ink }, categoryText: { fontFamily: platformFont, color: colors.ink, fontSize: 14 }, categoryTextActive: { color: colors.white, fontWeight: '700' }, sectionRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: spacing.md, marginBottom: spacing.md }, section: { ...typography.heading, fontFamily: platformFont, color: colors.ink }, sectionSub: { ...typography.caption, fontFamily: platformFont, color: colors.muted, marginTop: 3 }, seeAll: { fontFamily: platformFont, color: colors.ink, fontSize: 13, textDecorationLine: 'underline', marginTop: 4 }, shelf: { marginTop: spacing.sm }, shelfContent: { gap: spacing.md, paddingBottom: spacing.md }, miniBook: { width: 112 }, miniCover: { width: 112, height: 150, borderRadius: 8, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'flex-end', padding: spacing.sm, marginBottom: spacing.sm }, coverLetter: { color: colors.accentSoft, fontFamily: 'Georgia', fontSize: 38, fontWeight: '700', opacity: 0.8 }, miniTitle: { fontFamily: platformFont, fontSize: 14, lineHeight: 18, fontWeight: '700', color: colors.ink }, miniAuthor: { fontFamily: platformFont, fontSize: 12, color: colors.muted, marginTop: 2 }, miniTag: { alignSelf: 'flex-start', marginTop: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2, color: colors.muted, fontFamily: platformFont, fontSize: 10 }, tagGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg }, tag: { width: '48%', minHeight: 52, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface }, tagText: { fontFamily: platformFont, color: colors.ink, fontSize: 14, fontWeight: '600' }, tagArrow: { fontSize: 24, color: colors.muted }, discoveryCard: { padding: spacing.lg, borderRadius: 18, backgroundColor: colors.accentSoft, marginTop: spacing.sm }, discoveryEyebrow: { ...typography.caption, fontFamily: platformFont, color: colors.accent, letterSpacing: 1 }, discoveryTitle: { ...typography.heading, fontFamily: 'Georgia', fontStyle: 'italic', color: colors.ink, marginTop: spacing.sm }, discoveryBody: { ...typography.body, fontFamily: platformFont, color: colors.muted, marginTop: spacing.sm } });
