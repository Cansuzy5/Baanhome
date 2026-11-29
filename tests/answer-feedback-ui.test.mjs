import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { create, act } from 'react-test-renderer';
registerHooks({
 resolve(s,c,next){if(s.startsWith('.')){const u=new URL(/\.[a-z]+$/.test(s)?s:s+'.tsx',c.parentURL);if(existsSync(u))return {url:u.href,shortCircuit:true};}return next(s,c);},
 load(u,c,next){if(u.startsWith('file:')&&u.endsWith('.tsx')&&!u.includes('/node_modules/'))return {format:'module',source:transformSync(readFileSync(new URL(u),'utf8'),{loader:'tsx',format:'esm',target:'es2022'}).code,shortCircuit:true};return next(u,c);}
});
const {AnswerFeedback}=await import('../src/components/AnswerFeedback.tsx');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const base={id:'turn',answerId:'answer',question:'ใครอนุมัติ?',sourceIds:['policy'],aiAnswer:{text:'สอบถามผู้มีอำนาจ'}};
const text=node=>node.children.map(c=>typeof c==='string'?c:text(c)).join('');
const button=(root,label)=>root.findAllByType('button').find(b=>text(b).includes(label));
test('every answer, including sourced and restored, offers both choices; note optional; success waits for acknowledgement and double clicks are locked',async()=>{
 for(const turn of [base,{...base,sourceIds:[]},{...base,restored:true}]){
  let renderer,resolve;const calls=[];const onSubmit=(...args)=>{calls.push(args);return new Promise(r=>resolve=r);};
  await act(async()=>{renderer=create(React.createElement(AnswerFeedback,{turn,disabled:false,onSubmit}));});
  assert.ok(button(renderer.root,'ตอบตรงคำถามแล้ว'));assert.ok(button(renderer.root,'ยังไม่ครบ'));
  await act(async()=>button(renderer.root,'ยังไม่ครบ').props.onClick());
  const send=button(renderer.root,'ส่งให้ผู้ดูแลอัปเดต');
  await act(async()=>{send.props.onClick();send.props.onClick();});
  assert.equal(calls.length,1);assert.deepEqual(calls[0],['incomplete','']);
  assert.equal(renderer.root.findAll(n=>n.props.role==='status'&&text(n).includes('ส่งให้ผู้ดูแลตรวจและอัปเดตคำตอบแล้ว')).length,0);
  await act(async()=>{resolve();await Promise.resolve();renderer.update(React.createElement(AnswerFeedback,{turn:{...turn,feedback:'incomplete'},disabled:false,onSubmit}));});
  assert.match(text(renderer.root),/ส่งให้ผู้ดูแลตรวจและอัปเดตคำตอบแล้ว/);
  await act(async()=>renderer.unmount());
 }
});
test('failure keeps the note and offers retry; positive submits no note; saved feedback hides buttons',async()=>{
 let renderer;let fail=true;const calls=[];const onSubmit=async(...args)=>{calls.push(args);if(fail)throw Error('offline');};
 await act(async()=>{renderer=create(React.createElement(AnswerFeedback,{turn:base,disabled:false,onSubmit}));});
 await act(async()=>button(renderer.root,'ยังไม่ครบ').props.onClick());
 await act(async()=>renderer.root.findByType('textarea').props.onChange({target:{value:'ยังไม่บอกชื่อผู้อนุมัติ'}}));
 await act(async()=>button(renderer.root,'ส่งให้ผู้ดูแลอัปเดต').props.onClick());
 assert.match(text(renderer.root.findByProps({role:'alert'})),/บันทึกไม่สำเร็จ/);
 assert.equal(renderer.root.findByType('textarea').props.value,'ยังไม่บอกชื่อผู้อนุมัติ');
 fail=false;await act(async()=>button(renderer.root,'ส่งให้ผู้ดูแลอัปเดต').props.onClick());assert.equal(calls.length,2);assert.deepEqual(calls[1],['incomplete','ยังไม่บอกชื่อผู้อนุมัติ']);
 await act(async()=>renderer.unmount());
 await act(async()=>{renderer=create(React.createElement(AnswerFeedback,{turn:base,disabled:false,onSubmit}));});
 await act(async()=>button(renderer.root,'ตอบตรงคำถามแล้ว').props.onClick());assert.deepEqual(calls.at(-1),['accurate','']);
 await act(async()=>renderer.update(React.createElement(AnswerFeedback,{turn:{...base,feedback:'accurate'},disabled:false,onSubmit})));
 assert.equal(renderer.root.findAllByType('button').length,0);assert.match(text(renderer.root),/บันทึกแล้ว: คำตอบตรงคำถาม/);
 await act(async()=>renderer.unmount());
});
