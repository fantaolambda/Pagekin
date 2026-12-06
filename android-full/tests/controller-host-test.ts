import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import http from 'node:http'
import { startControllerHost } from '../runtime/controller-host'
import { APPEARANCE_STORAGE_KEY } from '../../src/shared/appearance-profile'
export async function qualifyControllers(){
 const root=fs.mkdtempSync(path.join(tmpdir(),'pagekin-controller-'))
 const source=path.join(root,'picked','scene-voice')
 fs.mkdirSync(path.join(source,'references'),{recursive:true})
 fs.writeFileSync(path.join(source,'SKILL.md'),'---\nname: scene-voice\ndescription: Improve concrete prose.\n---\nFollow [voice](references/voice.md).')
 fs.writeFileSync(path.join(source,'references','voice.md'),'Stay in close third person.')
 fs.writeFileSync(path.join(source,'script.py'),'raise Exception("not installed")')
 let host:Awaited<ReturnType<typeof startControllerHost>>|undefined
 const fixture=http.createServer((req,res)=>{
  let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>{
   res.setHeader('Content-Type','application/json')
   if(req.url==='/v1/chat/completions'&&req.headers.authorization==='Bearer fixture-key')res.end(JSON.stringify({choices:[{message:{content:'hello'},finish_reason:'stop'}]}))
   else if(req.url==='/v1beta/models/fixture-model:generateContent'&&req.headers['x-goog-api-key']==='fixture-key')res.end(JSON.stringify({candidates:[{content:{parts:[{text:'hello'}]},finishReason:'STOP'}]}))
   else if(req.url==='/v1/messages'&&req.headers['x-api-key']==='fixture-key')res.end(JSON.stringify({content:[{type:'text',text:'hello'}],stop_reason:'end_turn',usage:{input_tokens:2,output_tokens:1}}))
   else{res.statusCode=401;res.end('{}')}
  })
 })
 await new Promise<void>(resolve=>fixture.listen(0,'127.0.0.1',resolve))
 try{
  host=await startControllerHost({root,locale:'zh-CN',dialog:{async showOpenDialog(){return {canceled:false,filePaths:[source]}},async showSaveDialog(){return {canceled:true}}}})
  const post=(channel:string,args:unknown[]=[],token=host!.token,extra:Record<string,string>={})=>fetch(host!.url,{method:'POST',headers:{'Content-Type':'application/json','X-Pagekin-Token':token,...extra},body:JSON.stringify({channel,args})})
  const invoke=async(channel:string,...args:unknown[])=>{const r=await post(channel,args);const result:any=await r.json();assert.equal(result.ok,true,channel+': '+JSON.stringify(result));return result.value}
  assert.equal((await post('config:get',[],'0'.repeat(64))).status,403)
  assert.equal((await post('config:get',[],host.token,{Origin:'https://example.com'})).status,403)
  assert.equal((await post('fs:read-file',['/etc/passwd'])).status,404)
  const startup=await invoke('startup:get-state');assert.equal(startup.state,'ready')
  assert.equal(await invoke('startup:appearance-ack',{storageKey:APPEARANCE_STORAGE_KEY,profileRevision:1,globalGeneration:startup.globalGeneration}),true)
  assert.equal((await invoke('config:set',{editorFontSize:19,locale:'zh-CN'})).success,true)
  assert.equal((await invoke('config:get')).editorFontSize,19)
  const addr=fixture.address();assert.ok(addr&&typeof addr!=='string')
  const model={id:'fixture-model',name:'Fixture',provider:'custom',protocol:'openai',modelName:'fixture-model',apiKey:'fixture-key',baseUrl:'http://127.0.0.1:'+addr.port+'/v1',temperature:0.7,maxTokens:1024,purposes:['generation']}
  assert.equal((await invoke('llm:save-model',model)).success,true)
  assert.equal((await invoke('llm:list-models'))[0].modelName,'fixture-model')
  assert.equal((await invoke('llm:set-default-model',model.id)).success,true)
  assert.equal(await invoke('llm:get-default-model'),model.id)
  for(const protocol of ['openai','gemini','anthropic']){
   const result=await invoke('llm:test-connection',{...model,protocol,baseUrl:'http://127.0.0.1:'+addr.port+(protocol==='openai'?'/v1':'')})
   assert.equal(result.success,true,protocol+': '+JSON.stringify(result))
  }
  assert.equal((await invoke('llm:test-connection',{...model,apiKey:'wrong'})).success,false)
  const prompt={key:'premise',writingLanguage:'zh-CN',content:'Use {{topic}}.'}
  assert.equal((await invoke('prompt:save-global',prompt)).success,true)
  assert.ok((await invoke('prompt:load-global')).templates.some((p:any)=>p.key==='premise'&&p.content===prompt.content))
  assert.equal((await invoke('prompt:delete-global','premise','zh-CN')).success,true)
  const picked=await invoke('skills:pick-local','folder');assert.equal(picked.success,true,JSON.stringify(picked))
  assert.equal(picked.inspection.compatible,true)
  assert.equal((await invoke('skills:install-local',picked.inspection.candidateId)).success,true)
  const skills=await invoke('skills:list-user')
  assert.equal(skills[0].name,'scene-voice')
  assert.ok(skills[0].bundle.files.some((f:any)=>f.path==='references/voice.md'&&f.content==='Stay in close third person.'))
  assert.equal(fs.existsSync(path.join(skills[0].baseDir,'script.py')),false)
  assert.equal((await invoke('skills:uninstall-user','scene-voice')).success,true)
  assert.deepEqual(await invoke('skills:list-user'),[])
  assert.equal((await invoke('llm:delete-model',model.id)).success,true)
  assert.equal(await invoke('llm:get-default-model'),null)
  console.log(JSON.stringify({originalControllerChannels:host.channels.length,originalStartup:true,originalConfig:true,originalModelCRUD:true,protocols:['openai','gemini','anthropic'],originalPromptCRUD:true,originalSkillInstall:true,transportAuth:true}))
 }finally{
  if(host)await host.close()
  fixture.closeAllConnections();await new Promise<void>(resolve=>fixture.close(()=>resolve()))
  fs.rmSync(root,{recursive:true,force:true})
 }
}
