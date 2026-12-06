import fs from 'node:fs'
import path from 'node:path'
const source='dist-android-renderer',destination='android-full/runtime-probe/app/src/main/assets/renderer'
fs.rmSync(destination,{recursive:true,force:true});fs.cpSync(source,destination,{recursive:true})
const htmlPath=path.join(destination,'index.html')
let html=fs.readFileSync(htmlPath,'utf8'),i=0
html=html.replace(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi,(_full,attrs,content)=>{
 const name='mobile-inline-bootstrap-'+(++i)+'.js';fs.writeFileSync(path.join(destination,name),content);return '<script'+attrs+' src="./'+name+'"></script>'
})
const policy="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; worker-src 'self' blob:; media-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
html=html.replace(/<head>/i,'<head><meta http-equiv="Content-Security-Policy" content="'+policy+'"><script src="./mobile-bridge.js"></script>')
if(!html.includes('mobile-bridge.js'))throw Error('Renderer bridge injection failed')
fs.writeFileSync(htmlPath,html)
fs.copyFileSync('android-full/runtime-probe/app/src/main/assets/bridge/bridge.js',path.join(destination,'mobile-bridge.js'))
