// Qualification host: original project controller with a fixture-only app-private directory picker.
import fs from 'node:fs'
import path from 'node:path'
import { startControllerHost } from './controller-host'
import { projectExtension } from './project-controller-extension'
import { handle } from '../../electron/ipc/handle'
export async function startRendererQualificationHost(root:string){
 const books=path.join(root,'books');fs.mkdirSync(books,{recursive:true})
 process.env.PAGEKIN_MOBILE_WORKER_DATA=path.join(root,'userData')
 return startControllerHost({root,locale:'zh-CN',dialog:{
  async showOpenDialog(options:any){if(!options?.properties?.includes('openDirectory'))return {canceled:true,filePaths:[]};return {canceled:false,filePaths:[books]}},
  async showSaveDialog(){return {canceled:true}}
 },extension:{
  channels:[...projectExtension.channels,'qualification:emit','update:get-state'],
  events:['qualification:probe'],
  register(){
   projectExtension.register()
   // No desktop updater in the qualification application.
   handle('update:get-state',()=>({status:'disabled',currentVersion:'1.5.4',isReminderDeferred:false}))
   handle('qualification:emit',(event,value:string)=>{if(typeof value!=='string'||value.length>80)throw Error('IPC_EVENT_INVALID');event.sender.send('qualification:probe',value);return true})
  },close:projectExtension.close
 }})
}
