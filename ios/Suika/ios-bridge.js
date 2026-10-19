(() => {
  const native=window.webkit?.messageHandlers?.suikaIOS;
  if(!native)return;
  const mark=()=>document.documentElement.classList.add('ios-app');if(document.documentElement)mark();else document.addEventListener('DOMContentLoaded',mark,{once:true});
  let buttonTouch=null;
  document.addEventListener('touchstart',e=>{const button=e.target.closest?.('button'),t=e.changedTouches[0];buttonTouch=e.touches.length===1&&button&&!button.disabled?{button,id:t.identifier,x:t.clientX,y:t.clientY}:null;},{passive:true});
  document.addEventListener('touchmove',e=>{if(!buttonTouch)return;const t=[...e.touches].find(t=>t.identifier===buttonTouch.id);if(!t||e.touches.length!==1||Math.hypot(t.clientX-buttonTouch.x,t.clientY-buttonTouch.y)>12)buttonTouch=null;},{passive:true});
  document.addEventListener('touchcancel',()=>{buttonTouch=null;},{passive:true});
  document.addEventListener('touchend',e=>{const a=buttonTouch;buttonTouch=null;if(!a||e.touches.length||!a.button.isConnected||a.button.disabled||!e.cancelable)return;const t=[...e.changedTouches].find(t=>t.identifier===a.id);if(!t)return;const b=a.button.getBoundingClientRect();if(t.clientX<b.left||t.clientX>b.right||t.clientY<b.top||t.clientY>b.bottom)return;e.preventDefault();a.button.click();},{passive:false});
  const pending=new Map();let sequence=0;
  const post=message=>native.postMessage(message);
  if(!crypto.randomUUID)crypto.randomUUID=()=>{const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=[...b].map(n=>n.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;};
  window.suikaIOS={version:'1.3.0',exportFile:({format,body})=>new Promise(resolve=>{const id='export-'+(++sequence);pending.set(id,resolve);try{post({action:'export',id,format,body});}catch(e){pending.delete(id);resolve({ok:false,error:e.message});}})};
  // Records remain in WKWebsiteDataStore.default() localStorage, with 2-second checkpoints.
  window.suikaMobile={version:'1.3.0',haptic:()=>post({action:'haptic'})};
  window.__suikaIOSReply=message=>{const resolve=pending.get(message.id);if(resolve){pending.delete(message.id);resolve(message.result);}};
})();
