import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createEventJournal} from '../runtime/event-journal.mjs'
test('ordered delivery, immutable payload, bounded replay and invalid cursors',()=>{
 const j=createEventJournal(['generation:snapshot'],{maxEntries:2})
 const args=[{text:'甲'}];j.publish('generation:snapshot',args);args[0].text='changed'
 j.publish('generation:snapshot',[{text:'乙'}])
 assert.deepEqual(j.read(0),{cursor:2,events:[{seq:1,channel:'generation:snapshot',args:[{text:'甲'}]},{seq:2,channel:'generation:snapshot',args:[{text:'乙'}]}]})
 j.publish('generation:snapshot',[{text:'丙'}])
 assert.throws(()=>j.read(0),/IPC_EVENT_REPLAY_GAP/)
 assert.equal(j.read(1).cursor,3);assert.deepEqual(j.read(3).events,[])
 assert.throws(()=>j.read(4),/IPC_EVENT_CURSOR_INVALID/);assert.throws(()=>j.publish('fs:read-file',[]),/IPC_EVENT_UNAVAILABLE/)
})
