import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const tmp=mkdtempSync(join(tmpdir(),'pagekin-qualification-'))
process.env.PAGEKIN_SQLITE_TEST_HOME=tmp
const adapter=pathToFileURL(resolve('android-full/runtime/sqlite-compat.cjs')).href
const electron=pathToFileURL(resolve('android-full/tests/electron-migration-stub.mjs')).href
const hook=registerHooks({resolve(specifier,context,next){
  if(specifier==='better-sqlite3')return {url:adapter,shortCircuit:true}
  if(specifier==='electron')return {url:electron,shortCircuit:true}
  return next(specifier,context)
}})
try{const {qualify}=await import('./original-schema-test.bundle.mjs');qualify()}finally{hook.deregister();rmSync(tmp,{recursive:true,force:true})}
