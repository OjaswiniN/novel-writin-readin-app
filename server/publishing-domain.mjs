// Pure publishing domain logic. Persistence and authenticated routes must be supplied by the server.
export function publishSection({actorId,book,sectionId,previous=null,now=new Date()}) {
  if (!actorId || book?.ownerId !== actorId) throw new Error('Forbidden');
  const section=book.chapters.find(s=>s.id===sectionId);
  if (!section || section.visibility!=='book') throw new Error('Section is private or missing');
  if (section.release?.state!=='ready' && section.release?.state!=='scheduled') throw new Error('Section is not ready');
  if (section.release.state==='scheduled') {
    const due=Date.parse(section.release.date);
    if (!Number.isFinite(due)||due>now.getTime()) throw new Error('Release is not due');
  }
  if (previous && (previous.bookId!==book.id||previous.sectionId!==section.id)) throw new Error('Invalid previous revision');
  // Explicit allowlist: never copy notes, drafts, or author-private metadata.
  return Object.freeze({bookId:book.id,sectionId:section.id,revision:(previous?.revision||0)+1,title:String(section.title||''),html:String(section.html||''),publishedAt:now.toISOString()});
}
export function readerSections(records,bookId) {
  return records.filter(r=>r.bookId===bookId).map(r=>({bookId:r.bookId,sectionId:r.sectionId,revision:r.revision,title:r.title,html:r.html,publishedAt:r.publishedAt}));
}
