'use strict';
// Implements the invoke portion of the original AiNovelAPI contract.
// Ordered native events; native lifecycle and fire-and-forget send remain separate ports.
(() => {
 const pending=new Map(),listeners=new Map();
 let eventCursor=0;
 let sequence=0,zoom=0;
 window.__pagekinNativeReply=(id,ok,value)=>{
   const request=pending.get(id);if(!request)return;pending.delete(id);clearTimeout(request.timeout);
   if(!ok){request.reject(new Error(value));return;}
   try{request.resolve(JSON.parse(value));}catch(error){request.reject(error);}
 };
 window.__pagekinNativeEventFailure=code=>{window.dispatchEvent(new CustomEvent('pagekin-ipc-error',{detail:code}));console.error('[Pagekin Android]',code);};
 window.__pagekinNativeEventBatch=raw=>{
  try{for(const e of JSON.parse(raw)){
   if(e.seq!==eventCursor+1||typeof e.channel!=='string'||!Array.isArray(e.args))throw Error('IPC_EVENT_SEQUENCE_INVALID');
   eventCursor=e.seq;
   for(const cb of [...(listeners.get(e.channel)||[])]){try{cb(...e.args);}catch(error){console.error('[Pagekin Android event listener]',error);}}
  }}catch(error){window.__pagekinNativeEventFailure(String(error));}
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
   on(channel,callback){if(typeof channel!=='string'||typeof callback!=='function')throw Error('IPC_EVENT_INVALID');let set=listeners.get(channel);if(!set){set=new Set();listeners.set(channel,set);}const listener=(...args)=>callback(...args);set.add(listener);return ()=>{set.delete(listener);if(!set.size)listeners.delete(channel);};},
   once(channel,callback){const dispose=api.on(channel,(...args)=>{dispose();callback(...args);});},
   send(){throw new Error('IPC_SEND_NOT_CONNECTED');},
   setZoomLevel(value){zoom=Number(value);if(Number.isFinite(zoom))document.documentElement.style.zoom=String(Math.pow(1.2,zoom));},
   setZoomFactor(value){if(Number.isFinite(value)&&value>0){zoom=Math.log(value)/Math.log(1.2);document.documentElement.style.zoom=String(value);}},
   getZoomLevel(){return zoom;}
 };
 Object.defineProperty(window,'aiNovelAPI',{value:Object.freeze(api),writable:false,configurable:false});
 if(window.PagekinNative)window.PagekinNative.startEvents();
})();
