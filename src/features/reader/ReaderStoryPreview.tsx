import {ReportDialog} from '../profile/ReportSafety';
import { javaMode, isServerBook, javaRequest, type ChapterSummary } from '../../data/javaCloud';
import { LiveReadingRoom } from './LiveReadingRoom';
import { useState, useEffect } from 'react';
import { useApp } from '../../app/AppProvider';
import { CloudAccount } from '../profile/CloudAccount';
import { Button, row } from '../../shared/design/Controls';
import { ReadingRoom } from './ReadingRoom';
import { Ionicons } from '@expo/vector-icons';
import { artwork } from './samples';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
  const [reporting,setReporting]=useState(false);
  const [liveChapters,setLiveChapters]=useState<ChapterSummary[]>([]);
  useEffect(()=>{
    if(!javaMode||!isServerBook(book.id)||!cloud.session)return;
    let active=true;
    javaRequest<ChapterSummary[]>('/reader/books/'+book.id+'/chapters',cloud.session.token)
      .then(rows=>{if(active)setLiveChapters(rows)}).catch(()=>{});
    return()=>{active=false};
  },[book.id,cloud.session?.token]);
  const displayChapters=javaMode&&isServerBook(book.id)?liveChapters:book.chapters??[];
  const [tab,setTab]=useState<'Overview'|'Chapters'|'Reviews'|'Discussion'>('Overview');
  const [rating,setRating]=useState(0);
  const [purchasePreview,setPurchasePreview]=useState(false);
  const [review,setReview]=useState('');
  const [spoiler,setSpoiler]=useState(false);
  const [reviewDraft,setReviewDraft]=useState<{rating:number;body:string;spoiler:boolean}|null>(null);
  const [showSpoiler,setShowSpoiler]=useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const saved = cloud.shelf[book.id]?.saved;
  const managed = javaMode ? isServerBook(book.id) : /^(story|sample|public)-/.test(book.id);
  useEffect(() => {
    if (!pending || !cloud.session) return;
    setPending(false);
    if (!saved)
      void cloud
        .record(book, { saved: true, savedAt: Date.now() })
        .catch(() => setError('Could not save. Sign in again or retry.'));
  }, [pending, cloud.session, saved, book, cloud]);
  if(reporting)return <ReportDialog target={{kind:'book',id:book.id,label:book.title}} reporterRole="reader" onClose={()=>setReporting(false)}/>;
  if (reading) return javaMode&&isServerBook(book.id)? <LiveReadingRoom book={book} close={()=>setReading(false)}/>: <ReadingRoom book={book} close={() => setReading(false)} />;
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
            <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}><Text style={styles.mutedText}>{displayChapters.length} chapters</Text>{!!book.language&&<Text style={styles.mutedText}>{book.language}</Text>}{book.premium&&<Text style={styles.storyGenre}>Premium</Text>}</View>
            {tab==='Overview' && book.tags.length > 0 && (
              <View style={styles.tags}>
                {Array.from(new Set(book.tags)).map((tag) => (
                  <Text key={tag} style={styles.tag}>
                    {tag}
                  </Text>
                ))}
              </View>
            )}
            <View style={row}>
              {managed&&javaMode || book.chapters?.length || description ? (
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
            {javaMode&&isServerBook(book.id)&&cloud.session&&<Button secondary label="Report story" onPress={()=>setReporting(true)}/>}
            <View style={{flexDirection:'row',flexWrap:'wrap',gap:6,marginTop:12}}>
              {(['Overview','Chapters','Reviews','Discussion'] as const).map(t=><Pressable key={t} accessibilityRole="button" accessibilityState={{selected:tab===t}} onPress={()=>setTab(t)} style={{paddingHorizontal:10,paddingVertical:8,borderRadius:12,backgroundColor:tab===t?palette.greenFill:palette.sage}}><Text style={{color:tab===t?'#FFFFFF':palette.forest,fontSize:13}}>{t}</Text></Pressable>)}
            </View>
            {tab==='Overview'&&<><Text style={styles.sectionTitle}>About this story</Text>{description?<Text style={styles.description}>{description}</Text>:<Text style={styles.mutedText}>No synopsis available.</Text>}<Text style={styles.sectionTitle}>About the author</Text><Text style={styles.mutedText}>{book.author}</Text><Text style={styles.mutedText}>Author profile and follow controls are not connected here yet.</Text></>}
            {tab==='Chapters'&&<View style={{gap:8}}>{displayChapters.length?displayChapters.map((chapter,i)=><View key={i} style={{padding:12,borderRadius:12,backgroundColor:palette.sage,flexDirection:'row',gap:10,alignItems:'center'}}><Text style={styles.storyGenre}>{i+1}</Text><Text style={[styles.storyTitle,{flex:1}]}>{chapter.title||'Untitled chapter'}</Text></View>):<Text style={styles.mutedText}>No chapter list available.</Text>}<Text style={styles.mutedText}>Use Read now to open the reading room.</Text></View>}
            {tab==='Reviews'&&<View style={{gap:10}}><Text style={styles.sectionTitle}>Ratings & reviews</Text><Text style={styles.mutedText}>Public ratings are not connected. Your review draft is private to this session.</Text><View style={{flexDirection:'row',gap:10}}>{[1,2,3,4,5].map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={n+' stars'} accessibilityState={{selected:rating===n}} onPress={()=>setRating(n)}><Ionicons name={rating>=n?'star':'star-outline'} size={28} color={palette.green}/></Pressable>)}</View><TextInput accessibilityLabel="Review draft" placeholder="Share your thoughts…" placeholderTextColor={palette.muted} value={review} onChangeText={setReview} multiline maxLength={1500} style={{color:palette.forest,backgroundColor:palette.sage,padding:12,borderRadius:12,minHeight:90,textAlignVertical:'top'}}/><Pressable accessibilityRole="checkbox" accessibilityState={{checked:spoiler}} onPress={()=>setSpoiler(v=>!v)}><Text style={styles.storyGenre}>{spoiler?'☑':'☐'} Contains spoilers</Text></Pressable><Button label="Save private review draft" disabled={!rating||!review.trim()} onPress={()=>{setReviewDraft({rating,body:review.trim(),spoiler});setShowSpoiler(false)}}/>{reviewDraft&&<View style={{padding:12,backgroundColor:palette.sage,borderRadius:12,gap:8}}><Text style={styles.storyGenre}>Your draft · {reviewDraft.rating}/5</Text>{reviewDraft.spoiler&&!showSpoiler?<Pressable onPress={()=>setShowSpoiler(true)}><Text style={styles.storyGenre}>Reveal spoiler</Text></Pressable>:<Text style={styles.description}>{reviewDraft.body}</Text>}<Pressable onPress={()=>setReviewDraft(null)}><Text style={{color:palette.danger}}>Discard draft</Text></Pressable></View>}</View>}
            {tab==='Discussion'&&<View style={{gap:8}}><Text style={styles.sectionTitle}>Story discussion</Text><Text style={styles.mutedText}>Public discussion is not connected yet. Chapter and paragraph comment previews are available in the reading room.</Text><Button secondary label="Open reading room" onPress={()=>setReading(true)} disabled={!book.chapters?.length&&!description}/></View>}
            <Pressable accessibilityRole="button" accessibilityState={{expanded:purchasePreview}} onPress={()=>setPurchasePreview(v=>!v)}><Text style={styles.storyGenre}>{purchasePreview?'Close purchase preview':'Purchase options preview'}</Text></Pressable>
            {purchasePreview&&<View style={{gap:12,padding:14,borderRadius:14,backgroundColor:palette.sage}}>
              <Text style={styles.sectionTitle}>Unlock reading</Text><Text style={styles.mutedText}>Checkout design preview only. No actual price or purchase entitlement is available for this story.</Text>
              <Text style={styles.storyGenre}>India · INR · Sample prices only</Text>
              <Text style={styles.storyTitle}>Unlock complete book</Text>
              <Text style={styles.mutedText}>One-time purchase. Individual chapter purchases are not offered. Final book price and access require verified server data.</Text>
              <Text style={styles.mutedText}>UPI and cards planned. Subscriptions and international payments are on hold.</Text>
              <Text style={styles.sectionTitle}>Purchase history</Text><Text style={styles.mutedText}>No verified purchase history connected. Completed purchases will show book name and date/time.</Text>
              <Button label="Checkout unavailable" disabled onPress={()=>{}}/>
            </View>}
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
    maxWidth: 680,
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
