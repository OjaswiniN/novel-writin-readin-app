import { paragraphs } from '../writer/paragraphs';
import type { Chapter } from '../../shared/types/domain';
import { useState } from 'react';
import { Modal, ScrollView, Text, View, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../app/AppProvider';
import type { Book } from '../../shared/types/domain';
import { row } from '../../shared/design/Controls';
import { useAppTheme } from '../../shared/design/AppTheme';
import { typography } from '../../shared/design/theme';

export function ReadingRoom({ book, close }: { book: Book; close: () => void }) {
  const { cloud } = useApp();
  const { colors: base } = useAppTheme();
  const [paper,setPaper]=useState('White');
  const [settings,setSettings]=useState(false);
  const [contents,setContents]=useState(false);
  const [font,setFont]=useState('Original');
  const [line,setLine]=useState(0);
  const [margin,setMargin]=useState(8);
  const papers:Record<string,{surface:string;ink:string;muted:string;accent:string;border:string}>={White:{surface:'#FFFFFF',ink:'#20202B',muted:'#625E68',accent:'#604080',border:'#DDD8E0'},Sepia:{surface:'#F4E9D5',ink:'#392C20',muted:'#75614C',accent:'#805735',border:'#D9C7AD'},Lavender:{surface:'#F1EAF7',ink:'#30213F',muted:'#665775',accent:'#704B92',border:'#D8CBE6'},Midnight:{surface:'#181923',ink:'#E8E4EF',muted:'#B9B3C8',accent:'#C9A8F2',border:'#393748'}};
  const c={...base,...papers[paper]};
  function ReaderButton({label,onPress,disabled=false,secondary=false}:{label:string;onPress:()=>void;disabled?:boolean;secondary?:boolean}){
    return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={{minHeight:44,justifyContent:'center',paddingHorizontal:12,borderRadius:10,backgroundColor:secondary?'transparent':c.accent,opacity:disabled?0.35:1}}><Text style={{color:secondary?c.ink:paper==='Midnight'?'#181923':'#FFFFFF',fontSize:13,fontWeight:'600'}}>{label}</Text></Pressable>
  }
  const pages = (
    book.chapters?.length ? book.chapters : [{ title: book.title, body: book.description }]
  ).flatMap((chapter, i) => {
    const parts = chapter.body.match(/[\s\S]{1,1350}(?:\s+|$)|[\s\S]{1,1350}/gu) ?? [''];
    let offset = 0;
    return parts.map((body) => {
      const start = offset;
      offset += body.length;
      return { title: chapter.title, body, chapter: chapter as Chapter, start };
    });
  });
  const [position, setPosition] = useState(Math.min(book.position ?? 0, pages.length - 1));
  const [size, setSize] = useState(19);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const page = pages[position] ?? pages[0]!;
  const track = cloud.session && /^(sample|public|story)-/.test(book.id);
  async function go(next: number, exit = false, finish = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (track)
        await cloud.record(book, {
          position: next,
          lastReadAt: Date.now(),
          progress: finish ? 100 : Math.max(1, Math.floor((100 * next) / pages.length)),
        });
      if (exit) close();
      else setPosition(next);
    } catch {
      setError('Progress could not sync. You can still read on this device.');
      if (!exit) setPosition(next);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal onRequestClose={() => void go(position, true)}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
        <View style={{ flex: 1, maxWidth: 720, alignSelf: 'center', width: '100%', padding: 20, gap: 12 }}>
          <View style={[row, { justifyContent: 'space-between' }]}>
            <ReaderButton secondary label="Close" onPress={() => (error ? close() : void go(position, true))} />
            <View style={row}>
              <ReaderButton secondary label="Contents" onPress={()=>setContents(!contents)} />
              <ReaderButton secondary label="Aa" onPress={()=>setSettings(!settings)} />
              <ReaderButton secondary label="A−" onPress={() => setSize(Math.max(15, size - 2))} />
              <ReaderButton secondary label="A+" onPress={() => setSize(Math.min(31, size + 2))} />
            </View>
          </View>
          {settings&&<View style={{gap:10,padding:12,borderWidth:1,borderColor:c.border,borderRadius:14}}>
            {([{label:'Paper',values:['Original','White','Sepia','Lavender','Midnight'],selected:paper,change:setPaper},{label:'Font',values:['Original','Serif','Sans','Mono'],selected:font,change:setFont},{label:'Line spacing',values:['Original','Compact','Comfortable','Wide'],selected:line===0?'Original':line===1.4?'Compact':line===1.8?'Comfortable':'Wide',change:(v:string)=>setLine(v==='Original'?0:v==='Compact'?1.4:v==='Comfortable'?1.8:2.2)},{label:'Margins',values:['Narrow','Medium','Wide'],selected:margin===8?'Narrow':margin===24?'Medium':'Wide',change:(v:string)=>setMargin(v==='Narrow'?8:v==='Medium'?24:40)}]).map(group=><View key={group.label} style={{gap:6}}><Text style={{color:c.ink,fontWeight:'600'}}>{group.label}</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{group.values.map(v=><Pressable key={v} accessibilityRole="button" accessibilityState={{selected:group.selected===v}} onPress={()=>group.change(v)} style={{padding:9,borderRadius:18,borderWidth:1,borderColor:group.selected===v?c.accent:c.border}}><Text style={{color:c.ink}}>{v}</Text></Pressable>)}</View></View>)}
          </View>}
          {contents&&<ScrollView style={{maxHeight:180}}>{pages.map((p,i)=>p.start===0?<Pressable key={i} disabled={busy} onPress={()=>{setContents(false);void go(i)}} style={{padding:12,borderBottomWidth:1,borderColor:c.border}}><Text style={{color:c.ink}}>{p.title}</Text></Pressable>:null)}</ScrollView>}
          <ScrollView
            key={position}
            contentContainerStyle={{ paddingHorizontal: margin, gap: 24, paddingVertical: 36 }}
          >
            <Text style={[typography.caption, { color: c.muted, textAlign:'center', letterSpacing:1.5 }]}>{book.title.toUpperCase()}</Text>
            <Text style={[typography.display, { color: c.ink, textAlign:'center', fontFamily:'PlayfairDisplay_500Medium', marginVertical:12 }]}>{page.title}</Text>
            <Text style={{color:c.accent,textAlign:'center',fontSize:22,marginBottom:12}}>❦</Text>
            <View style={{ gap: 18 }}>
              {paragraphs(page.chapter, page.start, page.body.length).map(({ runs, style }, i) => (
                <Text
                  key={i}
                  selectable
                  style={{
                    fontFamily:
                      font==='Serif'?'serif':font==='Sans'?'Manrope_400Regular':font==='Mono'?'monospace':page.chapter.font === 'Manrope'
                        ? 'Manrope_400Regular'
                        : page.chapter.font === 'Mono'
                          ? 'monospace'
                          : page.chapter.font === 'Serif'
                            ? 'serif'
                            : 'PlayfairDisplay_500Medium',
                    fontSize: style.header ? size * 1.4 : size,
                    lineHeight: size * (line || page.chapter.spacing || 1.8),
                    color: c.ink,
                    textAlign:
                      style.align === 'center' ? 'center' : style.align === 'right' ? 'right' : 'left',
                    fontWeight: style.header ? 'bold' : 'normal',
                    fontStyle: style.blockquote ? 'italic' : 'normal',
                    ...(style.blockquote
                      ? { borderLeftWidth: 3, borderLeftColor: c.accent, paddingLeft: 14 }
                      : {}),
                  }}
                >
                  {runs.map(({ text, style: mark }, j) => (
                    <Text
                      key={j}
                      style={{
                        ...(mark.bold ? { fontWeight: 'bold' as const } : {}),
                        ...(mark.italic ? { fontStyle: 'italic' as const } : {}),
                        textDecorationLine:
                          mark.underline && mark.strike
                            ? 'underline line-through'
                            : mark.underline
                              ? 'underline'
                              : mark.strike
                                ? 'line-through'
                                : 'none',
                        ...(mark.background ? { backgroundColor: '#ffe88f', color: '#271842' } : {}),
                      }}
                    >
                      {text}
                    </Text>
                  ))}
                </Text>
              ))}
            </View>
          </ScrollView>
          {!!error && <Text style={{ color: c.ink }}>{error}</Text>}
          <View style={{ height: 4, backgroundColor: c.border }}>
            <View
              style={{
                height: 4,
                backgroundColor: c.accent,
                width: `${((position + 1) / pages.length) * 100}%`,
              }}
            />
          </View>
          <View style={[row, { justifyContent: 'space-between' }]}>
            <ReaderButton
              secondary
              label="Previous"
              disabled={!position || busy}
              onPress={() => void go(position - 1)}
            />
            <Text style={{ color: c.muted }}>
              {position + 1} / {pages.length}
            </Text>
            {position + 1 === pages.length ? (
              <ReaderButton disabled={busy} label="Finish" onPress={() => void go(0, true, true)} />
            ) : (
              <ReaderButton disabled={busy} label="Next" onPress={() => void go(position + 1)} />
            )}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
