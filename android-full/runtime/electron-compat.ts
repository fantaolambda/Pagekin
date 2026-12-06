// Minimal app-data platform boundary. Other Electron capabilities are intentionally not emulated.
import { EventEmitter } from 'node:events'
import path from 'node:path'
type Handler=(event:any,...args:any[])=>unknown
type DialogPort={showOpenDialog(options:unknown):Promise<{canceled:boolean,filePaths:string[]}>;showSaveDialog(options:unknown):Promise<{canceled:boolean,filePath?:string}>}
let platform:{userData:string,locale:string,dialog?:DialogPort}|undefined
export function configurePlatform(options:{userData:string,locale:string,dialog?:DialogPort}) {
  if(platform)throw Error('PLATFORM_ALREADY_CONFIGURED')
  platform=options
}
function ready(){if(!platform)throw Error('PLATFORM_NOT_CONFIGURED');return platform}
const handlers=new Map<string,Handler>()
export const ipcMain=Object.assign(new EventEmitter(),{
  handle(channel:string,handler:Handler){if(handlers.has(channel))throw Error('DUPLICATE_IPC_CHANNEL');handlers.set(channel,handler)},
  removeHandler(channel:string){handlers.delete(channel)},
  handleOnce(channel:string,handler:Handler){this.handle(channel,(event,...args)=>{handlers.delete(channel);return handler(event,...args)})},
})
export function registeredChannels(){return [...handlers.keys()].sort()}
export async function dispatch(channel:string,event:unknown,args:unknown[]){
  const handler=handlers.get(channel)
  if(!handler)throw Error('IPC_UNAVAILABLE')
  return await handler(event,...args)
}
export const app=Object.assign(new EventEmitter(),{
  getPath(name:string){const root=ready().userData;if(name==='userData'||name==='appData')return root;if(name==='temp')return path.join(root,'tmp');throw Error('ANDROID_PATH_NOT_IMPLEMENTED:'+name)},
  getLocale(){return ready().locale},
  isPackaged:true,
  getVersion(){return '1.5.4'},
})
export const dialog={
  async showOpenDialog(options:unknown){const port=ready().dialog;if(!port)throw Error('ANDROID_FILE_PICKER_NOT_CONNECTED');return port.showOpenDialog(options)},
  async showSaveDialog(options:unknown){const port=ready().dialog;if(!port)throw Error('ANDROID_FILE_PICKER_NOT_CONNECTED');return port.showSaveDialog(options)},
}

// Fail closed when an unported desktop-only service is actually invoked.
function unavailable(name:string):any{
 return new Proxy(function(){throw Error('ANDROID_PLATFORM_UNAVAILABLE:'+name)}, {get(_target,key){if(key==='then')return undefined;throw Error('ANDROID_PLATFORM_UNAVAILABLE:'+name+'.'+String(key))}})
}
export const nativeImage=unavailable('nativeImage'), BrowserWindow=unavailable('BrowserWindow'), shell=unavailable('shell'), safeStorage=unavailable('safeStorage'), Notification=unavailable('Notification'), net=unavailable('net'), session=unavailable('session')
