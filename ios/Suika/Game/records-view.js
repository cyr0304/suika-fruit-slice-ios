import {STATUS_LABELS} from './recording.js';
const $=id=>document.getElementById(id);
const time=s=>`${Math.floor((s||0)/60).toString().padStart(2,'0')}:${Math.floor((s||0)%60).toString().padStart(2,'0')}`;
const date=s=>new Date(s).toLocaleString('zh-CN',{hour12:false});
let currentRows=[],page=0;const PAGE_SIZE=12;
export async function showRecords(recorder){
  $('records-message').textContent='正在读取记录…';
  try{currentRows=await recorder.list();page=0;const best=Math.max(0,...currentRows.map(r=>r.score));$('records-total').textContent=currentRows.length;$('records-best').textContent=best;$('records-fruits').textContent=currentRows.reduce((n,r)=>n+r.sliced,0);$('records-time').textContent=time(currentRows.reduce((n,r)=>n+r.durationSeconds,0));$('records-message').textContent=currentRows.length?'记录只保存在当前设备。':'还没有记录。开始一局，留住你的第一刀。';drawPage();}
  catch(error){$('records-message').textContent='记录暂时无法读取：'+error.message;currentRows=[];drawPage();}
}
function drawPage(){
  const body=$('records-body');body.replaceChildren();
  for(const r of currentRows.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE)){
    const tr=document.createElement('tr');tr.title=`最高连续切中 ${r.maxStreak||0} · 完美西瓜斩 ${r.perfects||0} · 难度 ${r.level} · 剩余生命 ${r.lives}`;
    const cells=[date(r.startedAt),STATUS_LABELS[r.status]||r.status,r.score,time(r.durationSeconds),r.sliced,r.bestCombo,`${r.missed} / ${r.bombs}`,r.perfects];
    for(const [i,value]of cells.entries()){const td=document.createElement('td');td.textContent=String(value);if(i===2)td.className='record-score';tr.append(td);}body.append(tr);
  }
  const pages=Math.max(1,Math.ceil(currentRows.length/PAGE_SIZE));$('records-page').textContent=`${page+1} / ${pages}`;$('records-prev').disabled=page===0;$('records-next').disabled=page>=pages-1;
}
export function bindRecords(recorder){
  $('records-prev').onclick=()=>{page=Math.max(0,page-1);drawPage();};$('records-next').onclick=()=>{page=Math.min(Math.ceil(currentRows.length/PAGE_SIZE)-1,page+1);drawPage();};
  for(const format of ['csv','json'])$('export-'+format).onclick=async()=>{try{const res=await recorder.export(format);$('records-message').textContent=res.ok?(res.canceled?'已取消导出。':res.path?'已导出到：'+res.path:window.suikaIOS?'已完成分享或保存操作。':'已生成下载文件。'):'导出失败：'+res.error;}catch(e){$('records-message').textContent='导出失败：'+e.message;}};
}
