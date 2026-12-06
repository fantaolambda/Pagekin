const assert=require('node:assert/strict');
const {test}=require('node:test');
const Database=require('../runtime/sqlite-compat.cjs');
test('bindings, blob preservation, raw, pluck, nested rollback and transactions',()=>{
 const db=new Database(':memory:');
 try{
  db.exec('CREATE TABLE t(id INTEGER PRIMARY KEY,v TEXT UNIQUE,b BLOB)');
  db.prepare('INSERT INTO t(v,b) VALUES (@v,@b)').run({v:'书童',b:Buffer.from([1,2,3])});
  assert.equal(db.prepare('SELECT v FROM t').pluck().get(),'书童');
  assert.deepEqual(db.prepare('SELECT id,v FROM t').raw().get(),[1,'书童']);
  assert.deepEqual(db.prepare('SELECT b FROM t').get().b,Buffer.from([1,2,3]));
  db.transaction(()=>{
   db.prepare('INSERT INTO t(v) VALUES (?)').run('outer');
   assert.throws(()=>db.transaction(()=>{db.prepare('INSERT INTO t(v) VALUES (?)').run('inner');throw Error('inner rollback')})(),/inner rollback/);
  })();
  assert.deepEqual(db.prepare('SELECT v FROM t ORDER BY id').pluck().all(),['书童','outer']);
  assert.throws(()=>db.prepare('INSERT INTO t(v) VALUES (?)').run('outer'));
  assert.equal(db.prepare('SELECT COUNT(*) FROM t').pluck().get(),2);
  assert.equal(db.pragma('integrity_check',{simple:true}),'ok');
 }finally{db.close()}
});
