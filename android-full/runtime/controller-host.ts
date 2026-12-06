// Original controller registrations behind a restricted native transport.
// Only the Java host should hold the random transport token; never put it into URLs or page markup.
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { EventEmitter } from 'node:events'
import { createEventJournal } from './event-journal.mjs'
import { randomBytes,timingSafeEqual } from 'node:crypto'
import { configurePlatform,dispatch,registeredChannels,ipcMain } from './electron-compat'
import { runGlobalDataMigration,activateGlobalData } from '../../electron/services/global-data-migration'
import { ensureVelaHome } from '../../electron/utils/config-utils'
import { registerConfigController } from '../../electron/controllers/config-controller'
import { registerLLMController } from '../../electron/controllers/llm-controller'
import { registerAppDataController } from '../../electron/controllers/app-data-controller'
import { registerStartupController } from '../../electron/controllers/startup-controller'
import { guardIpcRegistration,rejectUnlistedIpc,handle } from '../../electron/ipc/handle'
const appDataChannels=[
'startup:get-state','startup:appearance-ack','config:get','config:set','llm:list-models','llm:save-model','llm:delete-model','llm:get-default-model','llm:set-default-model','llm:get-default-embedding-model','llm:set-default-embedding-model','llm:get-default-rerank-model','llm:set-default-rerank-model','llm:get-stage-models','llm:set-stage-model','llm:test-connection','llm:discover-models','llm:discover-local-context-window','prompt:load-global','prompt:save-global','prompt:delete-global','skills:list-user','skills:inspect-github','skills:install-github','skills:pick-local','skills:install-local','skills:uninstall-user'
]
export type HostExtension={channels:readonly string[],register:()=>void,events?:readonly string[],close?:()=>void|Promise<void>}
type Options={root:string,locale:string,dialog?:Parameters<typeof configurePlatform>[0]['dialog'],extension?:HostExtension}
const MAX_REQUEST=2*1024*1024
function validToken(given:unknown,expected:Buffer){
 if(typeof given!=='string'||!/^[0-9a-f]{64}$/.test(given))return false
 return timingSafeEqual(Buffer.from(given,'hex'),expected)
}
async function parseRequest(req:http.IncomingMessage){
 const chunks:Buffer[]=[];let size=0
 for await(const chunk of req){size+=chunk.length;if(size>MAX_REQUEST)throw Error('REQUEST_TOO_LARGE');chunks.push(chunk)}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
export async function startControllerHost(options:Options){
 const allowed=new Set([...appDataChannels,...(options.extension?.channels??[])])
 const root=fs.realpathSync(options.root)
 const roots={legacySource:path.join(root,'legacy'),canonicalTarget:path.join(root,'canonical'),userData:path.join(root,'userData')}
 fs.mkdirSync(roots.userData,{recursive:true})
 configurePlatform({userData:roots.userData,locale:options.locale,dialog:options.dialog})
 const migration=runGlobalDataMigration({...roots,exclusiveAccess:true})
 if(migration.state!=='ready')throw Error(migration.code)
 activateGlobalData(migration);ensureVelaHome()
 const rendererUrl='https://appassets.androidplatform.net/assets/renderer/index.html'
 let closed=false
 const journal=createEventJournal(['generation:snapshot','generation:reasoning','update:state','window:close-requested','portable-export:progress',...(options.extension?.events??[])])
 const sender=Object.assign(new EventEmitter(),{id:1,mainFrame:{url:rendererUrl},isDestroyed:()=>closed,send:(channel:string,...args:unknown[])=>{if(closed)throw Error('IPC_SENDER_CLOSED');journal.publish(channel,args)}})
 const event={sender,senderFrame:sender.mainFrame}
 guardIpcRegistration(ipcMain,rejectUnlistedIpc(false))
 registerStartupController({ipc:{handle:(channel,listener)=>handle(channel,listener)},getTrustedSender:()=>sender,rendererUrl,getGlobalGeneration:()=>migration.globalGeneration,getBlockedCode:()=>undefined})
 registerConfigController();registerLLMController();registerAppDataController()
 options.extension?.register()
 const registered=registeredChannels()
 for(const channel of allowed)if(!registered.includes(channel))throw Error('IPC_NOT_REGISTERED:'+channel)
 const token=randomBytes(32)
 const server=http.createServer(async(req,res)=>{
  const json=(status:number,data:unknown)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
  // Native-only transport; reject browser-origin requests, arbitrary routes and missing capabilities.
  if(closed||req.headers.origin||req.headers['sec-fetch-site']||!validToken(req.headers['x-pagekin-token'],token)){json(403,{ok:false,error:'FORBIDDEN'});return}
  if(req.method!=='POST'||!['/invoke','/events'].includes(req.url??'')||req.headers['content-type']?.split(';')[0]!=='application/json'){json(404,{ok:false,error:'NOT_FOUND'});return}
  try{
   const value=await parseRequest(req)
   if(req.url==='/events'){json(200,{ok:true,value:journal.read(value?.after)});return}
   if(!value||typeof value.channel!=='string'||!Array.isArray(value.args)||value.args.length>16){json(400,{ok:false,error:'INVALID_REQUEST'});return}
   if(!allowed.has(value.channel)){json(404,{ok:false,error:'IPC_UNAVAILABLE'});return}
   const result=await dispatch(value.channel,event,value.args)
   json(200,{ok:true,value:result??null})
  }catch(error){const code=error instanceof Error&&/^[A-Z][A-Z0-9_:-]{1,100}$/.test(error.message)?error.message:'IPC_HANDLER_FAILED';json(400,{ok:false,error:code})}
 })
 server.requestTimeout=180000;server.headersTimeout=10000;server.maxHeadersCount=24
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>resolve())})
 const address=server.address()
 if(!address||typeof address==='string')throw Error('IPC_LISTEN_FAILED')
 return {url:'http://127.0.0.1:'+address.port+'/invoke',token:token.toString('hex'),channels:[...allowed].sort(),async close(){closed=true;sender.emit('destroyed');server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));await options.extension?.close?.()}}
}
