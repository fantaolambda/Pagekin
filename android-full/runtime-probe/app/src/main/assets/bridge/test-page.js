(async()=>{
 try{
  const api=window.aiNovelAPI;
  const startup=await api.invoke('startup:get-state');
  if(startup.state!=='ready')throw Error('Original startup not ready');
  const config=await api.invoke('config:get');
  if(!config||typeof config.editorFontSize!=='number')throw Error('Original config not available');
  const updated=await api.invoke('config:set',{editorFontSize:21});
  if(!updated.success||(await api.invoke('config:get')).editorFontSize!==21)throw Error('Original config persistence failed');
  const modelList=await api.invoke('llm:list-models');if(!Array.isArray(modelList))throw Error('Original model list failed');
  let blocked=false;try{await api.invoke('fs:read-file','/etc/passwd');}catch(e){blocked=e.message==='IPC_UNAVAILABLE';}
  if(!blocked)throw Error('Unavailable channel not rejected');
  window.bridgeQualification={ok:true,originalStartup:true,originalConfig:true,originalModels:true,unavailableChannelRejected:true};
  document.getElementById('status').textContent='PASS';
 }catch(e){window.bridgeQualification={ok:false,error:String(e)};document.getElementById('status').textContent='FAIL: '+e;}
})();
