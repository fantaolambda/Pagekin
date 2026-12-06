'use strict';
// Implements the invoke portion of the original AiNovelAPI contract.
// Event-stream and desktop window lifecycle integration are not yet qualified.
(() => {
 const pending=new Map();
 let sequence=0,zoom=0;
 window.__pagekinNativeReply=(id,ok,value)=>{
   const request=pending.get(id);if(!request)return;pending.delete(id);clearTimeout(request.timeout);
   if(!ok){request.reject(new Error(value));return;}
   try{request.resolve(JSON.parse(value));}catch(error){request.reject(error);}
 };
 const api={
   invoke(channel,...args){
     if(typeof channel!=='string'||!window.PagekinNative)return Promise.reject(new Error('IPC_TRANSPORT_UNAVAILABLE'));
     return new Promise((resolve,reject)=>{
       const id='ipc-'+(++sequence);
       const timeout=setTimeout(()=>{pending.delete(id);reject(new Error('IPC_TIMEOUT'));},190000);
       pending.set(id,{resolve,reject,timeout});
       try{window.PagekinNative.invoke(id,channel,JSON.stringify(args));}catch(error){clearTimeout(timeout);pending.delete(id);reject(error);}
     });
   },
   on(){throw new Error('IPC_EVENTS_NOT_CONNECTED');},
   once(){throw new Error('IPC_EVENTS_NOT_CONNECTED');},
   send(){throw new Error('IPC_SEND_NOT_CONNECTED');},
   setZoomLevel(value){zoom=Number(value);},
   setZoomFactor(value){zoom=Math.log(Number(value))/Math.log(1.2);},
   getZoomLevel(){return zoom;}
 };
 Object.defineProperty(window,'aiNovelAPI',{value:Object.freeze(api),writable:false,configurable:false});
})();
