import test from 'node:test';
import assert from 'node:assert/strict';
import {publishSection,readerSections} from './publishing-domain.mjs';
const book=()=>({id:'b',ownerId:'u',chapters:[{id:'c',title:'Chapter',html:'<p>First</p>',visibility:'book',release:{state:'ready'}},{id:'n',visibility:'private',html:'secret'}]});
test('published revision stays separate from edits',()=>{const b=book();const p=publishSection({actorId:'u',book:b,sectionId:'c'});b.chapters[0].html='changed';assert.equal(p.html,'<p>First</p>');assert.equal(readerSections([p],'b')[0].html,p.html);assert.equal(publishSection({actorId:'u',book:b,sectionId:'c',previous:p}).revision,2)});
test('rejects private, draft, unauthorized and future releases',()=>{const b=book();assert.throws(()=>publishSection({actorId:'u',book:b,sectionId:'n'}));assert.throws(()=>publishSection({actorId:'other',book:b,sectionId:'c'}));b.chapters[0].release={state:'draft'};assert.throws(()=>publishSection({actorId:'u',book:b,sectionId:'c'}));b.chapters[0].release={state:'scheduled',date:'2099-01-01T00:00:00Z'};assert.throws(()=>publishSection({actorId:'u',book:b,sectionId:'c'}))});
