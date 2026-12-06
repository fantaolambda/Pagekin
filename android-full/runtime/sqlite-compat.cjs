// Experimental synchronous adapter for the original Pagekin SQLite repositories.
// Requires a Node runtime built with node:sqlite. Do not use with production books until parity tests pass.
'use strict';
const { DatabaseSync, backup } = require('node:sqlite');
const fs = require('node:fs');
const adaptValue = v => typeof v === 'boolean' ? Number(v) : v instanceof Uint8Array && !Buffer.isBuffer(v) ? Buffer.from(v) : v;
function rowValue(row) {
  if (row === undefined || row === null) return row;
  if (Array.isArray(row)) return row.map(adaptValue);
  return Object.fromEntries(Object.entries(row).map(([k,v])=>[k,adaptValue(v)]));
}
function params(args) {
  if (args.length === 1 && Array.isArray(args[0])) args = args[0];
  return args.map(v => v !== null && typeof v === 'object' && !ArrayBuffer.isView(v) && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k,x])=>[k,adaptValue(x)])) : adaptValue(v));
}
function sqliteError(e) {
  // Preserve the extended SQLite numeric result for callers that inspect error codes.
  if (e && e.code === 'ERR_SQLITE_ERROR' && Number.isInteger(e.errcode)) {
    const codes = {5:'SQLITE_BUSY',6:'SQLITE_LOCKED',8:'SQLITE_READONLY',11:'SQLITE_CORRUPT',13:'SQLITE_FULL',14:'SQLITE_CANTOPEN',19:'SQLITE_CONSTRAINT',1555:'SQLITE_CONSTRAINT_PRIMARYKEY',2067:'SQLITE_CONSTRAINT_UNIQUE',787:'SQLITE_CONSTRAINT_FOREIGNKEY',1299:'SQLITE_CONSTRAINT_NOTNULL',275:'SQLITE_CONSTRAINT_CHECK'};
    if (codes[e.errcode] || codes[e.errcode & 255]) e.code = codes[e.errcode] || codes[e.errcode & 255];
  }
  return e;
}
function attempt(fn) { try { return fn(); } catch(e) { throw sqliteError(e); } }
class Statement {
  constructor(db, stmt, source) { this.database=db; this.stmt=stmt; this.source=source; this.mode='object'; this.bound=null; this.safe=db.safe; this.stmt.setReadBigInts(this.safe); this.stmt.setAllowBareNamedParameters(true); }
  _args(args) { if(this.bound && args.length) throw new TypeError('Cannot supply parameters to a bound statement'); return this.bound || params(args); }
  _row(r) { if(r==null)return r; if(this.mode==='pluck')return adaptValue(Array.isArray(r)?r[0]:Object.values(r)[0]); return rowValue(r); }
  run(...args) { return attempt(()=>this.stmt.run(...this._args(args))); }
  get(...args) { return attempt(()=>this._row(this.stmt.get(...this._args(args)))); }
  all(...args) { return attempt(()=>this.stmt.all(...this._args(args)).map(r=>this._row(r))); }
  *iterate(...args) { try { for(const r of this.stmt.iterate(...this._args(args)))yield this._row(r); } catch(e) { throw sqliteError(e); } }
  bind(...args) { if(this.bound)throw new TypeError('Already bound'); this.bound=params(args); return this; }
  safeIntegers(on=true) { this.safe=!!on;this.stmt.setReadBigInts(this.safe);return this; }
  pluck(on=true) { this.mode=on?'pluck':'object';this.stmt.setReturnArrays(false);return this; }
  raw(on=true) { this.mode=on?'raw':'object';this.stmt.setReturnArrays(!!on);return this; }
  columns() { return this.stmt.columns(); }
  get reader() { return this.columns().length>0; }
}
class Database {
  constructor(name, options={}) {
    if(typeof name!=='string')throw new TypeError('Database filename must be a string');
    if(options.fileMustExist && name!==':memory:' && !fs.existsSync(name)) { const e=new Error('Database file does not exist');e.code='SQLITE_CANTOPEN';throw e; }
    this.name=name; this.readonly=!!options.readonly; this.memory=name===':memory:';this.safe=false;this.txCounter=0;
    this.native=attempt(()=>new DatabaseSync(name,{readOnly:this.readonly,timeout:options.timeout??5000,enableForeignKeyConstraints:true,enableDoubleQuotedStringLiterals:true}));
  }
  get open(){return this.native.isOpen;}
  get inTransaction(){return this.native.isTransaction;}
  prepare(sql){return attempt(()=>new Statement(this,this.native.prepare(sql),sql));}
  exec(sql){attempt(()=>this.native.exec(sql));return this;}
  pragma(source,options={}){const rows=this.prepare('PRAGMA '+source).all();return options.simple?Object.values(rows[0]||{})[0]:rows;}
  close(){if(this.open)attempt(()=>this.native.close());return this;}
  defaultSafeIntegers(on=true){this.safe=!!on;return this;}
  function(name,options,fn){if(typeof options==='function'){fn=options;options={};}this.native.function(name,{deterministic:!!options.deterministic,directOnly:!!options.directOnly,varargs:!!options.varargs,useBigIntArguments:!!options.safeIntegers},fn);return this;}
  transaction(fn){
    if(typeof fn!=='function')throw new TypeError('Expected a transaction callback');
    const db=this;
    function wrap(mode){return function(...args){
      const nested=db.inTransaction;
      const name='pagekin_nested_'+(++db.txCounter);
      db.exec(nested?'SAVEPOINT '+name:'BEGIN '+mode);
      try{
        const out=fn.apply(this,args);
        if(out && typeof out.then==='function')throw new TypeError('SQLite transaction must be synchronous');
        db.exec(nested?'RELEASE '+name:'COMMIT');return out;
      }catch(e){
        try{if(db.inTransaction){if(nested){db.exec('ROLLBACK TO '+name);db.exec('RELEASE '+name);}else db.exec('ROLLBACK');}}catch(rollback){throw new AggregateError([e,rollback],'SQLite rollback failed');}
        throw e;
      }
    };}
    const normal=wrap('DEFERRED');
    normal.deferred=normal;normal.immediate=wrap('IMMEDIATE');normal.exclusive=wrap('EXCLUSIVE');normal.database=db;
    return normal;
  }
  async backup(destination){return backup(this.native,destination);}
}
module.exports=Database;
