import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { startControllerHost } from '../runtime/controller-host'
import { projectExtension } from '../runtime/project-controller-extension'
export async function qualifyProjectController(){
 const root=fs.mkdtempSync(path.join(fs.realpathSync.native(tmpdir()),'pagekin-project-controller-'))
 const projects=path.join(root,'books');fs.mkdirSync(projects)
 process.env.PAGEKIN_MOBILE_WORKER_DATA=path.join(root,'userData')
 let selected=projects
 let host:Awaited<ReturnType<typeof startControllerHost>>|undefined
 try{
  host=await startControllerHost({root,locale:'zh-CN',extension:projectExtension,dialog:{async showOpenDialog(){return {canceled:false,filePaths:[selected]}},async showSaveDialog(){return {canceled:true}}}})
  async function invoke(channel:string,...args:unknown[]){const r=await fetch(host!.url,{method:'POST',headers:{'Content-Type':'application/json','X-Pagekin-Token':host!.token},body:JSON.stringify({channel,args})});const res:any=await r.json();assert.equal(res.ok,true,channel+': '+JSON.stringify(res));return res.value}
  assert.deepEqual(await invoke('project:get-runtime-context'),{activeProjectPath:null,dbReady:true})
  assert.deepEqual(await invoke('project:recent-list'),[])
  const invalid=await invoke('project:create',{name:'Rejected',parentGrantId:'not-a-grant',genre:'科幻',targetAudience:'',writingLanguage:'zh-CN'},'invalid',null)
  assert.equal(invalid.success,false);assert.equal(fs.existsSync(path.join(projects,'Rejected')),false)
  async function create(name:string,token:string){
   selected=projects;const grant=await invoke('dialog:select-folder','project-create');assert.ok(grant.grantId)
   const r=await invoke('project:create',{name,parentGrantId:grant.grantId,genre:'科幻',targetAudience:'成人读者',writingLanguage:'zh-CN'},token,null)
   assert.equal(r.success,true,JSON.stringify(r));return r
  }
  const first=await create('星港纪事','create-one')
  const recent=await invoke('project:recent-list')
  assert.ok(recent.some((x:any)=>x.path===first.projectPath))
  const opened=await invoke('project:open',first.projectPath,'open-one',null)
  assert.equal(opened.success,true,JSON.stringify(opened));assert.equal(opened.project.name,'星港纪事')
  const project=opened.project,session={projectId:project.id,leaseId:project.sessionLease,projectPath:project.path}
  assert.ok(session.leaseId)
  assert.equal((await invoke('project:get-runtime-context')).activeProjectPath,project.path)
  const next={...project,novelConfig:{...project.novelConfig,genre:'悬疑',globalGuidance:'每章必须有线索'}}
  const saved=await invoke('project:update-config',project.id,next,project.path,session)
  assert.equal(saved.success,true,JSON.stringify(saved))
  const rejected=await invoke('project:update-config',project.id,{...next,novelConfig:{...next.novelConfig,genre:'不应写入'}},project.path,{...session,leaseId:'stale-lease'})
  assert.equal(rejected.success,false)
  const second=await create('第二部作品','create-two')
  const switched=await invoke('project:open',second.projectPath,'open-two',project.path)
  assert.equal(switched.success,true,JSON.stringify(switched))
  const wrong=await invoke('project:update-config',project.id,next,project.path,session);assert.equal(wrong.success,false)
  const reopened=await invoke('project:open',first.projectPath,'reopen-one',second.projectPath)
  assert.equal(reopened.success,true,JSON.stringify(reopened))
  assert.equal(reopened.project.novelConfig.genre,'悬疑')
  assert.equal(reopened.project.novelConfig.globalGuidance,'每章必须有线索')
  assert.notEqual(reopened.project.sessionLease,session.leaseId)
  assert.equal((await invoke('project:recent-list')).length,2)
  console.log(JSON.stringify({originalProjectController:true,create:true,open:true,workerIntegrityVerification:true,recentList:true,persistence:true,sessionFencing:true,invalidGrantRejected:true}))
 }finally{if(host)await host.close();delete process.env.PAGEKIN_MOBILE_WORKER_DATA;fs.rmSync(root,{recursive:true,force:true})}
}
