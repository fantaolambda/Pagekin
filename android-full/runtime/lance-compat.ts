// Experimental mobile storage driver for the original Pagekin vector-store.
// Uses versioned SQLite rows and exact (not approximate) vector search.
// Does NOT read Lance physical files. Never silently replace an existing Lance database.
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Field, FixedSizeList, Float32, Float64, Int32, Utf8, Bool, Schema, tableFromArrays, vectorFromArray } from 'apache-arrow'
type Row=Record<string,any>
type Column={name:string,kind:'text'|'int'|'number'|'bool'|'vector',nullable:boolean,dimension?:number}
const ident=(s:string)=>{if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(s))throw Error('VECTOR_INVALID_IDENTIFIER');return s}
function describe(schema:any,rows:Row[]):Column[]{
 if(schema)return schema.fields.map((f:any)=>{
  const t=f.type;const kind=t instanceof FixedSizeList?'vector':t instanceof Utf8?'text':t instanceof Int32?'int':t instanceof Bool?'bool':t instanceof Float32||t instanceof Float64?'number':null
  if(!kind)throw Error('VECTOR_UNSUPPORTED_COLUMN_TYPE:'+f.name)
  return {name:ident(f.name),kind,nullable:f.nullable,...(kind==='vector'?{dimension:t.listSize}:{})}
 })
 if(!rows.length)throw Error('VECTOR_SCHEMA_REQUIRED')
 return Object.keys(rows[0]).map(name=>{const v=rows.find(r=>r[name]!=null)?.[name];return {name:ident(name),kind:Array.isArray(v)?'vector':typeof v==='number'?(Number.isInteger(v)?'int':'number'):typeof v==='boolean'?'bool':'text',nullable:true,...(Array.isArray(v)?{dimension:v.length}:{})}})
}
function arrowType(c:Column):any{
 switch(c.kind){case 'text':return new Utf8();case 'int':return new Int32();case 'number':return new Float64();case 'bool':return new Bool();case 'vector':return new FixedSizeList(c.dimension!,new Field('item',new Float32()))}
}
function normalize(row:Row,cols:Column[]):Row{
 const result:Row={}
 for(const c of cols){let v=row[c.name];if(v==null){if(!c.nullable)throw Error('VECTOR_REQUIRED_COLUMN:'+c.name);result[c.name]=null;continue}
 if(c.kind==='vector'){
  if(typeof v.toArray==='function')v=v.toArray()
  if(!Array.isArray(v)&&!ArrayBuffer.isView(v))throw Error('VECTOR_INVALID_VALUE')
  v=Array.from(v as ArrayLike<number>,Math.fround)
  if(v.length!==c.dimension||!v.every(Number.isFinite))throw Error('VECTOR_DIMENSION_MISMATCH')
 }else if(c.kind==='text'?typeof v!=='string':c.kind==='bool'?typeof v!=='boolean':typeof v!=='number'||!Number.isFinite(v)||(c.kind==='int'&&(!Number.isInteger(v)||v<-2147483648||v>2147483647)))throw Error('VECTOR_INVALID_VALUE:'+c.name)
 result[c.name]=v
 }
 return result
}
function unpack(data:any):Row[]{
 if(Array.isArray(data))return data
 if(data&&typeof data.toArray==='function')return data.toArray().map((x:any)=>typeof x.toJSON==='function'?x.toJSON():x)
 throw Error('VECTOR_INVALID_RECORDS')
}
// Restricted predicate grammar, with bound values. No user-supplied SQL is executed.
function predicate(source:string|undefined,cols:Column[]):{sql:string,args:any[]}{
 if(!source)return {sql:'1',args:[]}
 if(source.length>100000)throw Error('VECTOR_FILTER_TOO_LARGE')
 const tokens:string[]=[];let rest=source
 while(rest.trim().length){const m=/^\s*('(?:[^']|'')*'|`[A-Za-z_][A-Za-z0-9_]*`|[A-Za-z_][A-Za-z0-9_]*|!=|<>|=|\(|\)|,|-?\d+(?:\.\d+)?)/.exec(rest);if(!m)throw Error('VECTOR_UNSUPPORTED_FILTER');tokens.push(m[1]);rest=rest.slice(m[0].length)}
 let i=0,depth=0;const args:any[]=[]
 const peek=()=>tokens[i]?.toUpperCase(),take=()=>tokens[i++],expect=(t:string)=>{if(peek()!==t)throw Error('VECTOR_UNSUPPORTED_FILTER');return take()}
 const value=()=>{const t=take();if(!t)throw Error('VECTOR_UNSUPPORTED_FILTER');if(t.startsWith("'"))args.push(t.slice(1,-1).replace(/''/g,"'"));else if(/^-?\d+(?:\.\d+)?$/.test(t))args.push(Number(t));else throw Error('VECTOR_UNSUPPORTED_FILTER');return '?'}
 const primary=():string=>{
  if(++depth>64)throw Error('VECTOR_FILTER_DEPTH')
  try{if(peek()==='('){take();const s=expr();expect(')');return '('+s+')'}
   const name=(take()||'').replace(/^`|`$/g,'');if(!cols.some(c=>c.name===name))throw Error('VECTOR_UNKNOWN_FIELD')
   const col="json_extract(body, '$."+ident(name)+"')";const op=peek();take()
   if(op==='NOT'){expect('IN');expect('(');const list=[value()];while(peek()===','){take();list.push(value())}expect(')');return col+' NOT IN ('+list.join(',')+')'}
   if(op==='IN'){expect('(');const list=[value()];while(peek()===','){take();list.push(value())}expect(')');return col+' IN ('+list.join(',')+')'}
   if(!['=','!=','<>','LIKE'].includes(op||''))throw Error('VECTOR_UNSUPPORTED_FILTER')
   return col+' '+op+' '+value()
  }finally{depth--}
 }
 const and=():string=>{let s=primary();while(peek()==='AND'){take();s+=' AND '+primary()}return s}
 const expr=():string=>{let s=and();while(peek()==='OR'){take();s+=' OR '+and()}return s}
 const sql=expr();if(i!==tokens.length)throw Error('VECTOR_UNSUPPORTED_FILTER')
 return {sql:'('+sql+')',args}
}
class Query{
 private filterValue?:string;private fields?:string[];private max?:number;private metric='l2'
 constructor(private table:Table,private vector?:number[]){}
 where(s:string){this.filterValue=s;return this}
 filter(s:string){return this.where(s)}
 select(s:string[]){this.fields=s;return this}
 limit(n:number){if(!Number.isSafeInteger(n)||n<0)throw Error('VECTOR_INVALID_LIMIT');this.max=n;return this}
 distanceType(s:string){if(!['l2','cosine','dot'].includes(s))throw Error('VECTOR_INVALID_METRIC');this.metric=s;return this}
 async toArray(){
  const cols=this.table.columns();let rows=this.table.rows(this.filterValue)
  if(this.vector){
   const q=this.vector.map(Math.fround);const dimension=cols.find(c=>c.name==='vector')?.dimension
   if(q.length!==dimension||!q.every(Number.isFinite))throw Error('VECTOR_DIMENSION_MISMATCH')
   rows=rows.map(r=>{
    let l2=0,dot=0,a=0,b=0
    for(let i=0;i<q.length;i++){const v=r.vector[i];l2+=(v-q[i])**2;dot+=v*q[i];a+=v*v;b+=q[i]*q[i]}
    return {...r,_distance:this.metric==='l2'?l2:this.metric==='dot'?-dot:(a&&b?1-dot/Math.sqrt(a*b):1)}
   }).sort((a,b)=>a._distance-b._distance||String(a.id).localeCompare(String(b.id)))
  }
  if(this.max!==undefined)rows=rows.slice(0,this.max)
  if(this.fields){const fields=this.fields;for(const k of fields)if(!cols.some(c=>c.name===k)&&!(this.vector&&k==='_distance'))throw Error('VECTOR_UNKNOWN_FIELD');rows=rows.map(r=>Object.fromEntries(fields.map(k=>[k,r[k]])))}
  return rows
 }
 async toArrow(){const rows=await this.toArray();const cols=this.table.columns().filter(c=>!this.fields||this.fields.includes(c.name));return tableFromArrays(Object.fromEntries(cols.map(c=>[c.name,vectorFromArray(rows.map(r=>r[c.name]),arrowType(c))])))}
}
class Table{
 private pinned?:number;private closed=false
 constructor(private owner:Connection,private name:string){}
 private db(){if(this.closed)throw Error('VECTOR_TABLE_CLOSED');return this.owner.database()}
 private head():number{const row=this.db().prepare('SELECT version FROM tables WHERE name=?').get(this.name);if(!row)throw Error('VECTOR_TABLE_NOT_FOUND');return Number(row.version)}
 private at(){return this.pinned??this.head()}
 async version(){return this.at()}
 columns(version=this.at()):Column[]{const row=this.db().prepare('SELECT columns FROM schemas WHERE name=? AND version<=? ORDER BY version DESC LIMIT 1').get(this.name,version);if(!row)throw Error('VECTOR_SCHEMA_NOT_FOUND');return JSON.parse(String(row.columns))}
 async schema(){return new Schema(this.columns().map(c=>new Field(c.name,arrowType(c),c.nullable)))}
 private records(filter?:string,version=this.at()):Array<{rid:number,body:string}>{
  const p=predicate(filter,this.columns(version))
  return this.db().prepare('SELECT rid,body FROM records WHERE name=? AND born<=? AND (dead IS NULL OR dead>?) AND '+p.sql+' ORDER BY rid').all(this.name,version,version,...p.args) as any
 }
 rows(filter?:string){return this.records(filter).map(r=>JSON.parse(r.body))}
 private write(fn:(db:DatabaseSync,version:number,cols:Column[])=>void){
  if(this.pinned!==undefined)throw Error('VECTOR_CHECKOUT_READ_ONLY')
  const db=this.db();db.exec('BEGIN IMMEDIATE')
  try{const head=this.head(),cols=this.columns(head),next=head+1;fn(db,next,cols);db.prepare('UPDATE tables SET version=? WHERE name=?').run(next,this.name);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
 }
 private append(db:DatabaseSync,version:number,rows:Row[],cols:Column[]){
  const insert=db.prepare('INSERT INTO records(name,born,body) VALUES(?,?,?)');for(const row of rows)insert.run(this.name,version,JSON.stringify(normalize(row,cols)))
 }
 private retire(db:DatabaseSync,version:number,rows:{rid:number}[]){
  const update=db.prepare('UPDATE records SET dead=? WHERE rid=? AND name=?');for(const row of rows)update.run(version,row.rid,this.name)
 }
 query(){return new Query(this)}
 search(q:number[]){return new Query(this,Array.from(q))}
 vectorSearch(q:number[]){return this.search(q)}
 async countRows(filter?:string){const version=this.at(),p=predicate(filter,this.columns(version));return Number(this.db().prepare('SELECT COUNT(*) AS n FROM records WHERE name=? AND born<=? AND (dead IS NULL OR dead>?) AND '+p.sql).get(this.name,version,version,...p.args)!.n)}
 async add(data:any){const rows=unpack(data);this.write((db,v,c)=>this.append(db,v,rows,c))}
 async delete(filter:string){if(!filter)throw Error('VECTOR_FILTER_REQUIRED');this.write((db,v)=>this.retire(db,v,this.records(filter,v-1)))}
 async update(options:{where:string,values:Row}){if(!options.where)throw Error('VECTOR_FILTER_REQUIRED');this.write((db,v,c)=>{const rows=this.records(options.where,v-1);this.retire(db,v,rows);this.append(db,v,rows.map(r=>({...JSON.parse(r.body),...options.values})),c)})}
 async addColumns(defs:Array<{name:string,valueSql:string}>){this.write((db,v,c)=>{const rows=this.records(undefined,v-1);const additions:Column[]=defs.map(d=>({name:ident(d.name),kind:'text',nullable:false}));if(additions.some(d=>c.some(x=>x.name===d.name))||defs.some(d=>!/^'(?:[^']|'')*'$/.test(d.valueSql)))throw Error('VECTOR_UNSUPPORTED_ADD_COLUMN');const cols=[...c,...additions];db.prepare('INSERT INTO schemas(name,version,columns) VALUES(?,?,?)').run(this.name,v,JSON.stringify(cols));this.retire(db,v,rows);this.append(db,v,rows.map(r=>({...JSON.parse(r.body),...Object.fromEntries(defs.map(d=>[d.name,d.valueSql.slice(1,-1).replace(/''/g,"'")]))})),cols)})}
 mergeInsert(key:string){const table=this;let insert=false,where:string|undefined;return {whenNotMatchedInsertAll(){insert=true;return this},whenNotMatchedBySourceDelete(opt:{where:string}){where=opt.where;return this},async execute(data:any){const rows=unpack(data);table.write((db,v,c)=>{if(!c.some(x=>x.name===key)||!insert||!where)throw Error('VECTOR_UNSUPPORTED_MERGE');const old=table.records(undefined,v-1),keys=new Set(rows.map(r=>r[key])),oldKeys=new Set(old.map(r=>JSON.parse(r.body)[key]));table.retire(db,v,table.records(where,v-1).filter(r=>!keys.has(JSON.parse(r.body)[key])));table.append(db,v,rows.filter(r=>!oldKeys.has(r[key])),c)})}}}
 async checkout(v:number){if(!Number.isInteger(v)||v<1||v>this.head())throw Error('VECTOR_VERSION_NOT_FOUND');this.columns(v);this.pinned=v}
 async checkoutLatest(){this.pinned=undefined}
 async restore(){if(this.pinned===undefined)throw Error('VECTOR_CHECKOUT_REQUIRED');const selected=this.pinned,cols=this.columns(selected),rows=this.records(undefined,selected).map(r=>JSON.parse(r.body));this.pinned=undefined;this.write((db,v)=>{this.retire(db,v,this.records(undefined,v-1));db.prepare('INSERT INTO schemas(name,version,columns) VALUES(?,?,?)').run(this.name,v,JSON.stringify(cols));this.append(db,v,rows,cols)})}
 close(){this.closed=true}
}
export class Connection{
 private db:DatabaseSync;private closed=false
 constructor(dir:string){
  fs.mkdirSync(dir,{recursive:true})
  if(fs.readdirSync(dir).some(n=>n.endsWith('.lance')))throw Error('ANDROID_LANCE_PORTABLE_IMPORT_REQUIRED')
  this.db=new DatabaseSync(path.join(dir,'android-knowledge.sqlite'))
  this.db.exec("PRAGMA foreign_keys=ON;PRAGMA case_sensitive_like=ON;PRAGMA busy_timeout=5000;CREATE TABLE IF NOT EXISTS tables(name TEXT PRIMARY KEY,version INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS schemas(name TEXT NOT NULL REFERENCES tables(name) ON DELETE CASCADE,version INTEGER NOT NULL,columns TEXT NOT NULL,PRIMARY KEY(name,version));CREATE TABLE IF NOT EXISTS records(rid INTEGER PRIMARY KEY,name TEXT NOT NULL REFERENCES tables(name) ON DELETE CASCADE,born INTEGER NOT NULL,dead INTEGER,body TEXT NOT NULL);CREATE INDEX IF NOT EXISTS record_version ON records(name,born,dead)")
 }
 database(){if(this.closed)throw Error('VECTOR_CONNECTION_CLOSED');return this.db}
 async tableNames(){return this.database().prepare('SELECT name FROM tables ORDER BY name').all().map(r=>String(r.name))}
 async openTable(name:string){if(!(await this.tableNames()).includes(name))throw Error('VECTOR_TABLE_NOT_FOUND');return new Table(this,name)}
 async createTable(name:string,data:any,options:any={}){ident(name);const rows=unpack(data),cols=describe(options.schema??data?.schema,rows),db=this.database();db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO tables(name,version) VALUES(?,1)').run(name);db.prepare('INSERT INTO schemas(name,version,columns) VALUES(?,1,?)').run(name,JSON.stringify(cols));const insert=db.prepare('INSERT INTO records(name,born,body) VALUES(?,1,?)');for(const r of rows)insert.run(name,JSON.stringify(normalize(r,cols)));db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}return new Table(this,name)}
 async dropTable(name:string){this.database().prepare('DELETE FROM tables WHERE name=?').run(name)}
 close(){if(!this.closed){this.closed=true;this.db.close()}}
}
export async function connect(dir:string,_options?:unknown){return new Connection(dir)}
export const Index=new Proxy({}, {get(){throw Error('ANDROID_APPROXIMATE_INDEX_UNSUPPORTED')}})
