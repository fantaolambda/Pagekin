// Bounded ordered event replay for the native-only authenticated IPC transport.
export function createEventJournal(channels,{maxEntries=512,maxBytes=8*1024*1024,maxEventBytes=1024*1024,maxBatchBytes=4*1024*1024}={}){
 const allowed=new Set(channels),queue=[];let seq=0,bytes=0,floor=0
 return {
  publish(channel,args){
   if(!allowed.has(channel)||!Array.isArray(args))throw Error('IPC_EVENT_UNAVAILABLE')
   const serialized=JSON.stringify({seq:seq+1,channel,args}),size=Buffer.byteLength(serialized)
   if(size>maxEventBytes||size>maxBytes)throw Error('IPC_EVENT_TOO_LARGE')
   seq++;queue.push({entry:JSON.parse(serialized),size});bytes+=size
   while(queue.length>maxEntries||bytes>maxBytes){const removed=queue.shift();bytes-=removed.size;floor=removed.entry.seq}
  },
  read(after){
   if(!Number.isSafeInteger(after)||after<0||after>seq)throw Error('IPC_EVENT_CURSOR_INVALID')
   if(after<floor)throw Error('IPC_EVENT_REPLAY_GAP')
   const events=[];let size=0
   for(const item of queue){if(item.entry.seq<=after)continue;if(events.length&&size+item.size>maxBatchBytes)break;events.push(item.entry);size+=item.size}
   return {events,cursor:events.at(-1)?.seq??after}
  }
 }
}
