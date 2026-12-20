import {javaRequest} from './javaCloud';
export type AnnotationKind='bookmark'|'highlight'|'note'|'quote'|'vocabulary';
export type CloudAnnotation={id:string;bookId:string;chapterId:string;chapterRevision:number;kind:AnnotationKind;startOffset:number;endOffset:number;note:string;createdAt:string;color?:string|null;version:number};
export type CollectionItem=CloudAnnotation&{bookTitle?:string|null;chapterTitle?:string|null;excerpt?:string|null;available:boolean;currentRevision:boolean};
export type HistoryItem={bookId:string;chapterId:string;chapterRevision:number;position:number;version:number;updatedAt:string;bookTitle?:string|null;chapterTitle?:string|null;available:boolean;currentRevision:boolean};
export async function chapterAnnotations(bookId:string,chapterId:string,revision:number,token:string){
  const result:CloudAnnotation[]=[];let after:string|undefined;
  do{
    const q=new URLSearchParams({chapterId,revision:String(revision),limit:'100'});if(after)q.set('after',after);
    const rows=await javaRequest<CloudAnnotation[]>('/reader/books/'+bookId+'/annotations?'+q.toString(),token);
    result.push(...rows);after=rows.length===100?rows[rows.length-1]?.id:undefined;
    if(result.length>1000)throw Error('Too many annotations in this chapter to load at once. Manage them in Library.');
  }while(after);
  return result;
}
