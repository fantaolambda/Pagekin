import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
const root=path.dirname(fileURLToPath(import.meta.url))
const report=path.join(root,'device-result.json')
try{
  const db=new DatabaseSync(':memory:')
  db.exec('CREATE TABLE probe (x INTEGER); INSERT INTO probe VALUES(42)')
  if(db.prepare('SELECT x FROM probe').get().x!==42)throw Error('SQLite query failed')
  db.close()
  // Exercise real upstream migration implementation through the tested compatibility adapter.
  await import('./android-full/tests/run-schema-test.mjs')
  const worker=await new Promise((resolve,reject)=>{
    const w=new Worker("const {parentPort}=require('node:worker_threads'); parentPort.postMessage(6*7)",{eval:true})
    w.once('message',resolve);w.once('error',reject);w.once('exit',code=>{if(code)reject(Error('Worker exit '+code))})
  })
  if(worker!==42)throw Error('Worker returned unexpected value')
  if(createHash('sha256').update('abc').digest('hex')!=='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')throw Error('Crypto check failed')
  await import('./android-full/tests/run-controller-test.mjs')
  await import('./android-full/tests/run-project-knowledge-test.mjs')
  await import('./android-full/tests/run-project-controller-test.mjs')
  const sqlite=pathToFileURL(path.join(root,'android-full/runtime/sqlite-compat.cjs')).href
  const arrow=pathToFileURL(path.join(root,'android-full/runtime/apache-arrow.cjs')).href
  registerHooks({resolve(specifier,context,next){if(specifier==='better-sqlite3')return {url:sqlite,shortCircuit:true};if(specifier==='apache-arrow')return {url:arrow,shortCircuit:true};return next(specifier,context)}})
  const {startRendererQualificationHost}=await import('./renderer-host.bundle.mjs')
  const appData=path.join(root,'bridge-app-data');fs.mkdirSync(appData,{recursive:true})
  const host=await startRendererQualificationHost(appData)
  const descriptor=path.join(root,'host.json')
  fs.writeFileSync(descriptor+'.tmp',JSON.stringify({url:host.url,token:host.token}),{mode:0o600});fs.renameSync(descriptor+'.tmp',descriptor)
  fs.writeFileSync(report+'.tmp',JSON.stringify({ok:true,node:process.versions.node,arch:process.arch,platform:process.platform,sqlite:true,schema:true,controllers:true,projectKnowledge:true,projectController:true,worker}))
}catch(error){fs.writeFileSync(report+'.tmp',JSON.stringify({ok:false,error:String(error.stack||error)}))}
fs.renameSync(report+'.tmp',report)
// Keep the single embedded environment alive until the test process is shut down.
setInterval(()=>{},1000)
