import fs from 'node:fs'
import path from 'node:path'
function walk(root){return fs.readdirSync(root,{withFileTypes:true}).flatMap(e=>{const p=path.join(root,e.name);return e.isDirectory()?(e.name==='__tests__'?[]:walk(p)):/\.(ts|tsx)$/.test(e.name)&&!/\.(test|spec|browser)\./.test(e.name)?[p]:[]})}
const paths=walk('electron').concat(walk('src'))
const channels=new Map(),native=new Map()
for(const file of paths){
 const source=fs.readFileSync(file,'utf8')
 for(const m of source.matchAll(/\b(?:handle|ipcMain\.handle|ipc\.invoke|ipc\.invokeWithProjectSession|ipc\.on)\s*\(\s*['"]([\w:-]+)['"]/g)){
  if(!channels.has(m[1]))channels.set(m[1],new Set())
  channels.get(m[1]).add(file)
 }
 for(const m of source.matchAll(/(?:from\s+|require\(\s*|import\(\s*)['"]((?:electron(?:-updater)?|better-sqlite3|@lancedb\/lancedb|node:[\w/]+))['"]/g)){
  if(!native.has(m[1]))native.set(m[1],new Set())
  native.get(m[1]).add(file)
 }
}
const obj={sourceFiles:paths.length,staticChannels:channels.size,channels:Object.fromEntries([...channels].sort().map(([k,v])=>[k,[...v]])),nativeDependencies:Object.fromEntries([...native].sort().map(([k,v])=>[k,[...v]])),warning:'Static inventory only; dynamic channels and platform-dependent behavior require additional checks.'}
fs.mkdirSync('android-full/reports',{recursive:true})
fs.writeFileSync('android-full/reports/ipc-inventory.json',JSON.stringify(obj,null,2))
console.log('Audited '+paths.length+' source files, '+channels.size+' statically discoverable IPC channels.')
