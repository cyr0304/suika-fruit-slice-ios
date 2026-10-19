const KEY='suika.history.v1';
export const STATUS_LABELS={playing:'进行中',completed:'已完成',abandoned:'主动结束',closed:'关闭窗口',interrupted:'意外中断'};
function browserRead(){const data=JSON.parse(localStorage.getItem(KEY)||'{"schemaVersion":1,"runs":[]}');if(data.schemaVersion!==1||!Array.isArray(data.runs))throw new Error('历史记录格式异常');return data.runs;}
function browserWrite(record){const runs=browserRead(),i=runs.findIndex(r=>r.id===record.id);if(i<0)runs.push(record);else if(runs[i].status==='playing')runs[i]=record;localStorage.setItem(KEY,JSON.stringify({schemaVersion:1,runs}));}
export class RunRecorder {
  constructor(read,onError=()=>{}){this.read=read;this.onError=onError;this.current=null;this.native=window.suikaDesktop?.records||window.suikaMobile?.records;this.warned=false;this.lastError=null;
    if(!this.native)try{const rows=browserRead();let changed=false;for(const r of rows)if(r.status==='playing'){r.status='interrupted';r.reason='recovered_after_exit';changed=true;}if(changed)localStorage.setItem(KEY,JSON.stringify({schemaVersion:1,runs:rows}));}catch(e){this.error(e);}
  }
  error(error){this.lastError=String(error.message||error);if(!this.warned){this.warned=true;this.onError(this.lastError);}}
  begin(){this.current={id:crypto.randomUUID(),startedAt:new Date().toISOString()};return this.checkpoint();}
  snapshot(status='playing',reason='checkpoint'){if(!this.current)return null;return {...this.current,...this.read(),status,reason,updatedAt:new Date().toISOString()};}
  async checkpoint(){const r=this.snapshot();if(!r)return;try{if(this.native){const res=await this.native.write(r);if(!res.ok)throw new Error(res.error);}else browserWrite(r);}catch(e){this.error(e);}}
  finish(status,reason){const r=this.snapshot(status,reason);if(!r)return;try{if(this.native){const res=this.native.finish(r);if(!res.ok)throw new Error(res.error);}else browserWrite(r);}catch(e){this.error(e);}this.current=null;return r;}
  async list(){if(this.native){const res=await this.native.list();if(!res.ok)throw new Error(res.error);return res.data;}return browserRead().sort((a,b)=>Date.parse(b.startedAt)-Date.parse(a.startedAt));}
  async export(format){
    if(this.native)return this.native.export(format);
    const runs=await this.list();let body;
    if(format==='json')body=JSON.stringify({schemaVersion:1,exportedAt:new Date().toISOString(),runs},null,2);
    else {const keys=['startedAt','status','score','durationSeconds','sliced','bestCombo','maxStreak','perfects','missed','bombs','level'];const q=v=>'"'+String(v??0).replaceAll('"','""')+'"';body='\ufeff'+['开始时间,状态,得分,游戏秒数,切中水果,最高连斩,最高连续切中,完美西瓜斩,漏果,炸弹,最高难度',...runs.map(r=>keys.map(k=>q(k==='status'?STATUS_LABELS[r.status]:r[k])).join(','))].join('\r\n');}
    if(window.suikaIOS?.exportFile)return window.suikaIOS.exportFile({format,body});
    const url=URL.createObjectURL(new Blob([body],{type:format==='json'?'application/json;charset=utf-8':'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='西瓜切水果-游戏记录.'+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);return {ok:true};
  }
}
