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
  const received=[];let once=0;
  const off=api.on('qualification:probe',v=>received.push(v));
  api.once('qualification:probe',()=>once++);
  await api.invoke('qualification:emit','first');await api.invoke('qualification:emit','second');
  const deadline=Date.now()+10000;while(received.length<2&&Date.now()<deadline)await new Promise(r=>setTimeout(r,100));
  if(received.join(',')!=='first,second'||once!==1)throw Error('Event ordering or once failed');
  off();await api.invoke('qualification:emit','third');await new Promise(r=>setTimeout(r,500));if(received.length!==2)throw Error('Unsubscribe failed');
  const grant=await api.invoke('dialog:select-folder','project-create');
  const book=await api.invoke('project:create',{name:'安卓原版书房验收',parentGrantId:grant.grantId,genre:'科幻',targetAudience:'',writingLanguage:'zh-CN'},'renderer-probe-create',null);
  if(!book.success)throw Error('Original project creation failed: '+JSON.stringify(book));
  window.bridgeQualification={ok:true,originalStartup:true,originalConfig:true,originalModels:true,unavailableChannelRejected:true,events:true,originalProjectCreated:true};
  document.getElementById('status').textContent='PASS';
 }catch(e){window.bridgeQualification={ok:false,error:String(e)};document.getElementById('status').textContent='FAIL: '+e;}
})();
