import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync,rmSync } from 'node:fs';
import { resolve,join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { webcrypto } from 'node:crypto';
const dir=mkdtempSync(resolve('.firestore-test-'));
const rows=new Map(), watchers=new Set();let fail=false;let chain=Promise.resolve();
const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
globalThis.window={crypto:webcrypto,dispatchEvent:()=>{}};Object.defineProperty(globalThis,'CustomEvent',{value:function(name,options){return {type:name,detail:options.detail};}});
const snap=ref=>({id:ref.path.split('/').at(-1),ref,exists:()=>rows.has(ref.path),data:()=>structuredClone(rows.get(ref.path)),metadata:{fromCache:false,hasPendingWrites:false}});
const list=ref=>{let docs=[...rows.keys()].filter(p=>p.startsWith(ref.path+'/')&&!p.slice(ref.path.length+1).includes('/')).map(p=>snap({path:p}));for(const f of ref.filters||[])if(f.kind==='where')docs=docs.filter(d=>(f.op==='>='?d.id>=f.value:f.op==='<='?d.id<=f.value:d.data()[f.field]===f.value));return {docs,empty:!docs.length,size:docs.length,metadata:{fromCache:false,hasPendingWrites:false}};};
const emit=()=>watchers.forEach(w=>w.fn(w.ref.kind==='collection'?list(w.ref):snap(w.ref)));
const check=()=>{if(fail)throw Error('simulated database failure');};
globalThis.__firebaseMock={
 initializeApp:()=>({}),getFirestore:()=>({}),getAuth:()=>({currentUser:null}),
 collection:(_,path)=>({kind:'collection',path}),doc:(database,path,id)=>({kind:'doc',path:(database?.legacy?'legacy/':'')+path+'/'+id}),
 query:(ref,...filters)=>({...ref,filters}),documentId:()=> '__name__',where:(field,op,value)=>({kind:'where',field,op,value}),orderBy:()=>({}),limit:()=>({}),serverTimestamp:()=>new Date().toISOString(),
 getDocsFromServer:async ref=>{check();return list(ref);},getDocFromServer:async ref=>{check();return snap(ref);},getDocs:async ref=>{check();return list(ref);},
 setDoc:async(ref,value)=>{check();rows.set(ref.path,structuredClone(value));emit();},
 updateDoc:async(ref,value)=>{check();if(!rows.has(ref.path))throw Error('not found');const next=structuredClone(rows.get(ref.path));for(const [key,v] of Object.entries(value)){const keys=key.split('.');let obj=next;while(keys.length>1)obj=obj[keys.shift()];obj[keys[0]]=v;}rows.set(ref.path,next);emit();},
 deleteDoc:async ref=>{check();rows.delete(ref.path);emit();},
 onSnapshot:(ref,opts,fn,error)=>{if(typeof opts==='function')fn=opts;const w={ref,fn};watchers.add(w);fn(ref.kind==='collection'?list(ref):snap(ref));return ()=>watchers.delete(w);},
 runTransaction:(_,fn)=>{const run=async()=>{check();const pending=[];const tx={get:async ref=>snap(ref),set:(ref,value)=>pending.push([ref,value]),update:(ref,value)=>pending.push([ref,{...rows.get(ref.path),...value}]),delete:ref=>pending.push([ref,undefined])};const result=await fn(tx);check();pending.forEach(([ref,value])=>value===undefined?rows.delete(ref.path):rows.set(ref.path,structuredClone(value)));emit();return result;};const next=chain.then(run,run);chain=next.catch(()=>{});return next;},
 writeBatch:()=>{const updates=[];return {update:(ref,v)=>updates.push([ref,v]),commit:async()=>{check();updates.forEach(([ref,v])=>rows.set(ref.path,{...rows.get(ref.path),...v}));emit();}};}
};
const plugin={name:'mock-firestore',setup(b){
 b.onResolve({filter:/^firebase\/(firestore|app|auth)$/},()=>({path:'sdk',namespace:'mock'}));
 b.onResolve({filter:/^(\.\/firebase|\.\.\/_db\.js)$/},()=>({path:'db',namespace:'mock'}));
 b.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:args.path==='sdk'?Object.keys(globalThis.__firebaseMock).map(k=>`export const ${k}=globalThis.__firebaseMock.${k};`).join('\n'):'export const db={};export const getDb=()=>db;export const getLegacyDb=()=>({legacy:true});export const getOperationalDb=()=>db;export const setCorsHeaders=res=>res.setHeader("test","1");'}));
}};
async function module(entry,name){const outfile=join(dir,name+'.mjs');await build({entryPoints:[entry],outfile,bundle:true,platform:'node',format:'esm',plugins:[plugin]});return import(pathToFileURL(outfile));}
try {
 const one=await module('src/utils/firebase.ts','one');const two=await module('src/utils/firebase.ts','two');
 const staff={id:'tester',name:'ผู้ทดสอบ',department:'ทดสอบ'};
 const turn={id:'turn1',answerId:'answer1',question:'เลื่อนวันมัดจำได้กี่วัน ใครอนุมัติ?',searchQuery:'มัดจำ',sourceIds:['booking-policy'],createdAt:'2026-11-29',usedContext:false,aiAnswer:{text:'สอบถามผู้มีอำนาจ',customerAnswer:'สอบถามผู้มีอำนาจ',staffAnswer:'รับรายละเอียดก่อน',references:['booking-policy']}};
 let queue1,queue2,logs1;const stop1=one.subscribeUnansweredQuestions(v=>queue1=v),stop2=two.subscribeUnansweredQuestions(v=>queue2=v),stopLog=one.subscribeQuestionLogs(v=>logs1=v);
 await one.createQuestionLog({id:'log-answer1',timestamp:'2026-11-29',staffName:staff.name,department:staff.department,question:turn.question,answerSummary:'original',found:true,category:'booking',sourceDoc:'policy'});
 assert.equal(logs1.length,1);
 fail=true;await assert.rejects(one.saveAnswerFeedback(turn,staff,'incomplete','ยังไม่บอกกี่วัน'));assert.equal(queue1.length,0);assert.equal(logs1[0].feedback,undefined);fail=false;
 await Promise.all([one.saveAnswerFeedback(turn,staff,'incomplete','ยังไม่บอกกี่วัน'),two.saveAnswerFeedback(turn,staff,'incomplete','ยังไม่บอกกี่วัน')]);
 assert.equal(queue1.length,1);assert.equal(queue2.length,1);assert.equal(queue2[0].question,turn.question);assert.match(queue2[0].answerText,/สอบถามผู้มีอำนาจ/);assert.match(queue2[0].answerText,/รับรายละเอียดก่อน/);assert.equal(queue2[0].feedbackNote,'ยังไม่บอกกี่วัน');assert.deepEqual(queue2[0].sourceIds,['booking-policy']);
 assert.equal(logs1.length,1,'review replaces automatic history, without doubling usage count');assert.equal(logs1[0].feedback,'incomplete');
 await two.updateUnansweredStatus(queue2[0].id,'resolved','อัปเดตคำตอบแล้ว');assert.equal(queue1[0].status,'resolved');assert.equal(queue1[0].adminNotes,'อัปเดตคำตอบแล้ว');
 await one.saveAnswerFeedback(turn,staff,'incomplete','retry');assert.equal(queue2[0].status,'resolved','retry must not reopen a resolved review');assert.equal(queue2[0].feedbackNote,'ยังไม่บอกกี่วัน');
 const positive={...turn,answerId:'answer2',sourceIds:[]};await one.saveAnswerFeedback(positive,staff,'accurate','');assert.equal(queue2.length,1);assert.equal(logs1.filter(l=>l.feedback==='accurate').length,1,'positive is recorded even without reference matches');
 const regenerated={...turn,answerId:'answer3'};await one.saveAnswerFeedback(regenerated,staff,'incomplete','');assert.equal(queue2.length,2,'regenerated answer can receive a new review');
 await one.deleteUnansweredQuestion('qa-feedback-answer1');assert.equal(queue2.length,1);assert.equal(logs1.length,3,'deleting queue does not delete feedback history');
 await one.saveAnswerFeedback(turn,staff,'incomplete','retry');assert.equal(queue2.length,1,'retry must not resurrect a deleted review');
 await one.deleteQuestionLog('qa-feedback-answer1');assert.equal(logs1.length,2,'deleting reviewed history must not resurrect automatic history');
 await assert.rejects(one.saveAnswerFeedback({...turn,answerId:'answer4'},staff,'incomplete','x'.repeat(1001)));assert.equal(queue2.length,1);
 await assert.rejects(one.saveAnswerFeedback(turn,staff,'accurate',''),'conflicting feedback never silently overwrites the original');
 stop1();stop2();stopLog();assert.equal(watchers.size,0);
 console.log('PASS: feedback with references, full context, positive confirmation, two-device sync, atomic failure/retry, concurrent deduplication, resolved/deleted preservation, regenerated answer, no doubled usage logs, validation. Mock Firestore only; no live records written.');
}finally{rmSync(dir,{recursive:true,force:true});}
