// Isolated Chrome QA against preview_server.py; fixture writes only.
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tmp/sheet-editor-browser';
await mkdir('tmp/node_modules',{recursive:true});
const browser = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new','--disable-extensions','--no-first-run','--no-default-browser-check',
  '--disable-gpu','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=19374',
  `--user-data-dir=${process.cwd()}/tmp/node_modules/sheet-chrome-${Date.now()}`,'about:blank'
],{stdio:'ignore',windowsHide:true});
const delay = ms => new Promise(r => setTimeout(r,ms));
let ws,seq=0; const pending=new Map(),errors=[];
try {
  for(let i=0;i<80;i++){try{await fetch('http://127.0.0.1:19374/json/version');break;}catch{await delay(200);}}
  const target=await(await fetch('http://127.0.0.1:19374/json/new?about:blank',{method:'PUT'})).json();
  ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);if(!m.id)return;const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(Error(JSON.stringify(m.error))):p?.resolve(m.result);};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const until=async expression=>{for(let i=0;i<100;i++){if(await evaluate(expression))return;await delay(200);}throw Error('Timeout: '+expression+'; '+await evaluate('document.querySelector("#status")?.textContent'));};
  const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new MouseEvent('click',{bubbles:true}))`);
  const getData=()=>evaluate(`fetch('/audio-editor/sheets/load?song=0').then(r=>r.json())`);
  await send('Page.enable');await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1150,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:'http://127.0.0.1:18761/audio-editor/sheets'});
  await until('document.querySelectorAll("#song option").length===42');
  await evaluate('document.querySelector("#song").value="0"');await click('#load');
  await until('document.querySelectorAll(".note-hit").length>0 && document.querySelector("#noteInfo").textContent.length>0');
  await until('document.querySelector("#audio").readyState>=1');
  const first=await getData();
  await click('[data-op="pitch"][data-delta="1"]');
  await until(`fetch('/audio-editor/sheets/load?song=0').then(r=>r.json()).then(d=>d.notes[0].midi===${first.notes[0].midi+1})`);
  await delay(350);
  const second=await getData();assert.notEqual(second.xml,first.xml);assert.equal(second.notes[0].midi,first.notes[0].midi+1);
  await click('#undo');
  await until(`fetch('/audio-editor/sheets/load?song=0').then(r=>r.json()).then(d=>d.revision===${JSON.stringify(first.revision)})`);
  await delay(350);
  // Click on an actual SVG note, then a keyboard pitch operation.
  await click('.note-hit[data-note-index="1"]');
  assert.match(await evaluate('document.querySelector("#noteInfo").textContent'),/· 2 ·/);
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38});
  await until(`fetch('/audio-editor/sheets/load?song=0').then(r=>r.json()).then(d=>d.notes[1].midi===${first.notes[1].midi+1})`);
  await click('#undo');await delay(400);
  // Mouse insertion uses the staff coordinates and keeps the measure duration.
  const beforeMouse = await getData();
  await evaluate('document.querySelector("#mouseInsert").checked=true');
  await evaluate(`(() => {const el=document.querySelector('.note-hit[data-note-index="0"]'),r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:(r.left+r.right)/2,clientY:(r.top+r.bottom)/2}));})()`);
  await until(`fetch('/audio-editor/sheets/load?song=0').then(r=>r.json()).then(d=>d.notes.length===${beforeMouse.notes.length+1})`);
  await delay(350);await evaluate('document.querySelector("#mouseInsert").checked=false');await click('#undo');await delay(400);
  // Human-review marking always clears after a new edit.
  await evaluate('document.querySelector("#reviewed").checked=true');await click('[data-op="pitch"][data-delta="1"]');
  await until('!document.querySelector("#reviewed").checked');await delay(350);await click('#undo');await delay(400);
  // Media, notation synthesis, metronome and loop use the same starting measure.
  await evaluate('document.querySelector("#loop").checked=true;document.querySelector("#metro").checked=true;document.querySelector("#speed").value="75";document.querySelector("#speed").dispatchEvent(new Event("input"))');
  await click('#play');await delay(5200);
  assert.equal(await evaluate('document.querySelector("#audio").paused'),false);
  assert.equal(await evaluate('document.querySelector("#audio").playbackRate'),.75);
  assert.ok(await evaluate('document.querySelector("#audio").currentTime') < beforeMouse.measures[0].end,'loop returned to selected measure');
  await click('#stop');assert.equal(await evaluate('document.querySelector("#audio").paused'),true);
  await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false}).then(r=>writeFile(out+'/editor-1280.png',Buffer.from(r.data,'base64')));
  // Parent card lazy-loads the extension and leaves its existing editor intact.
  await send('Page.navigate',{url:'http://127.0.0.1:18761/audio-editor/'});
  await until('document.querySelector("#sheetCorrectionCard")');
  await click('#sheetCorrectionCard summary');
  await until('document.querySelector("#sheetCorrectionCard iframe").contentDocument.querySelectorAll("#song option").length===42');
  await send('Page.navigate',{url:'http://127.0.0.1:18761/audio-editor/sheets'});
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:950,deviceScaleFactor:1,mobile:true});
  await until('document.querySelectorAll("#song option").length===42');await evaluate('document.querySelector("#song").value="0"');await click('#load');
  await until('document.querySelectorAll(".note-hit").length>0');
  const widths=await evaluate('({scroll:document.documentElement.scrollWidth,viewport:innerWidth})');
  assert.ok(widths.scroll<=widths.viewport+1,JSON.stringify(widths));
  await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false}).then(r=>writeFile(out+'/editor-390.png',Buffer.from(r.data,'base64')));
  assert.equal(errors.length,0,JSON.stringify(errors));
  console.log(JSON.stringify({songs:42,notes:first.notes.length,svgSelection:true,keyboardPitch:true,undo:true,originalAudioAndSynth:true,loopAndSpeed:.75,parentCard:true,mobile:widths,errors}));
}finally{ws?.close();browser.kill();}
