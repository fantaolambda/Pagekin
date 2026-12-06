import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {tmpdir} from 'node:os'
import { prepareCanonicalStorageFixture } from '../../test/helpers/canonical-project-fixture'
import { initProjectDatabase,closeProjectDatabase,getProjectDb } from '../../electron/database'
import { ProjectCoreRepository } from '../../electron/repositories/project-core-repository'
import { BlueprintRepository } from '../../electron/repositories/blueprint-repository'
import { DraftRepository } from '../../electron/repositories/draft-repository'
import { addChunks,search,getStats,listDocuments,closeConnection,getConnection,removeDocument,readPortableKnowledgeSnapshot,restorePortableKnowledgeSnapshot,serializePortableKnowledgeSnapshot } from '../../electron/vector-store'
import { getProjectDataRoot } from '../../electron/services/project-data-locator'
export async function qualifyProjectKnowledge(){
 const root=fs.mkdtempSync(path.join(fs.realpathSync.native(tmpdir()),'pagekin-mobile-project-'))
 const project=path.join(root,'book'),other=path.join(root,'portable-restore')
 fs.mkdirSync(project);fs.mkdirSync(other)
 const model={modelFingerprint:'fixture|embedding-model',distanceMetric:'l2'}
 try{
  prepareCanonicalStorageFixture(project,Buffer.alloc(32,8));initProjectDatabase(project)
  ProjectCoreRepository.init('星港纪事','zh-CN')
  ProjectCoreRepository.update({genre:'科幻',premise:'调查失踪信号',totalChapters:20,wordsPerChapter:2000})
  const blueprint={chapterNumber:1,title:'星港',role:'opening',purpose:'调查信号',keyEvents:'进入星港',characters:['林舟'],suspenseHook:'信号再次出现',userGuidance:'',notes:'',notesUpdatedAt:''}
  BlueprintRepository.upsert(blueprint)
  const id=DraftRepository.create({chapterNumber:1,source:'write',content:'林舟抵达星港。',wordCount:7})
  DraftRepository.updateContent(id,'林舟抵达了星港。',8)
  closeProjectDatabase();initProjectDatabase(project)
  assert.equal(ProjectCoreRepository.get()?.premise,'调查失踪信号')
  assert.equal(BlueprintRepository.getByChapter(1)?.title,'星港')
  assert.equal(DraftRepository.getFull(id)?.content,'林舟抵达了星港。')
  assert.equal(getProjectDb()?.pragma('integrity_check',{simple:true}),'ok')
  const a=await addChunks(project,'doc-a','灯塔.txt',['灯塔照亮渡口。','守夜人记录潮汐。'],{vectors:[[1,0],[0.8,0.2]],embeddingSpace:model},undefined,{corpusKind:'project-knowledge'})
  assert.equal(a.success,true,JSON.stringify(a))
  const b=await addChunks(project,'doc-b','账本.txt',['账本记录失踪信号。'],{vectors:[[0,1]],embeddingSpace:model},undefined,{corpusKind:'reference'})
  assert.equal(b.success,true,JSON.stringify(b))
  assert.equal((await getStats(project)).totalChunks,3)
  assert.equal((await search(project,'灯塔'))[0]?.fileName,'灯塔.txt')
  assert.equal((await search(project,'无文本命中',{queryVector:[0,1],embeddingSpace:model},1))[0]?.fileName,'账本.txt')
  assert.equal((await search(project,'无文本命中',{queryVector:[0,1],embeddingSpace:model},1,['reference']))[0]?.fileName,'灯塔.txt')
  assert.deepEqual(await search(project,'无文本命中',{queryVector:[0,1],embeddingSpace:{modelFingerprint:'wrong'}},1),[])
  const db=await getConnection(project),docs=await db.openTable('documents')
  const version=await docs.version()
  await docs.update({where:"id = 'doc-a'",values:{fileName:'错误的名称'}})
  await docs.checkout(version);assert.equal((await docs.query().where("id = 'doc-a'").toArray())[0].fileName,'灯塔.txt')
  await docs.restore();assert.equal((await docs.query().where("id = 'doc-a'").toArray())[0].fileName,'灯塔.txt')
  docs.close()
  closeConnection(project)
  assert.equal((await listDocuments(project)).length,2)
  const snapshot=await readPortableKnowledgeSnapshot(getProjectDataRoot(project))
  const restored=await restorePortableKnowledgeSnapshot(other,snapshot)
  assert.ok(serializePortableKnowledgeSnapshot(snapshot).equals(serializePortableKnowledgeSnapshot(restored)))
  assert.equal(await removeDocument(project,'doc-b'),true)
  assert.equal((await getStats(project)).documentCount,1)
  assert.equal((await search(project,'账本')).length,0)
  console.log(JSON.stringify({originalProjectDatabase:true,originalBlueprint:true,originalDraft:true,reopen:true,originalKnowledgeTextSearch:true,vectorSearch:true,corpusExclusion:true,versionRollback:true,portableKnowledgeRoundtrip:true,documentRemoval:true}))
 }finally{closeConnection(project);closeProjectDatabase();fs.rmSync(root,{recursive:true,force:true})}
}
