import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { initializeLegacyBaselineSchema } from '../../electron/migrations/baseline-schema'
import { CURRENT_DESKTOP_SCHEMA_VERSION, getDesktopMigrationRegistry } from '../../electron/migrations/desktop-registry'
import { SqliteSchemaAdapter } from '../../electron/migrations/sqlite-schema-adapter'
import { migrateSchema, verifySchema } from '../../electron/migrations/runner'
const Database=createRequire(import.meta.url)('better-sqlite3')
export function qualify() {
  const dir=fs.mkdtempSync(path.join(tmpdir(),'pagekin-schema-'))
  const file=path.join(dir,'project.sqlite')
  let db=new Database(file)
  try {
    db.pragma('foreign_keys = ON')
    db.transaction(()=>initializeLegacyBaselineSchema(db,Buffer.alloc(32,7)))()
    const registry=getDesktopMigrationRegistry()
    const result=migrateSchema(new SqliteSchemaAdapter(db),registry,CURRENT_DESKTOP_SCHEMA_VERSION)
    assert.equal(result.version,CURRENT_DESKTOP_SCHEMA_VERSION)
    db.prepare("INSERT INTO project_core(id,project_name) VALUES ('main',?) ON CONFLICT(id) DO UPDATE SET project_name=excluded.project_name").run('Android 原版迁移测试')
    assert.throws(()=>db.transaction(()=>{db.prepare("UPDATE project_core SET project_name = ? WHERE id='main'").run('不应写入');throw Error('rollback')})(),/rollback/)
    assert.equal(db.prepare("SELECT project_name FROM project_core WHERE id='main'").pluck().get(),'Android 原版迁移测试')
    db.close();db=new Database(file,{fileMustExist:true})
    assert.equal(verifySchema(new SqliteSchemaAdapter(db),registry,CURRENT_DESKTOP_SCHEMA_VERSION).fingerprint,result.fingerprint)
    assert.equal(db.prepare("SELECT project_name FROM project_core WHERE id='main'").pluck().get(),'Android 原版迁移测试')
    assert.equal(db.pragma('integrity_check',{simple:true}),'ok')
    assert.deepEqual(db.pragma('foreign_key_check'),[])
    console.log(JSON.stringify({schemaVersion:result.version,fingerprint:result.fingerprint,migrations:result.completedSteps,reopen:true,rollback:true},null,2))
  } finally { if(db.open)db.close();fs.rmSync(dir,{recursive:true,force:true}) }
}
