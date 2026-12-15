/**
 * Inline <head> script: starts the session restore (POST /auth/refresh) while the browser is still
 * downloading the app's JavaScript, instead of after React has started. The result is picked up by
 * restoreSession() in api.ts. Skipped when this browser is known to have no session (see api.ts).
 * Keep the keys and the result shape ({ ok, status, body } or null) in sync with api.ts.
 */
export const sessionRestoreScript = (apiUrl: string) =>
  `(function(){try{var l=localStorage,d=l.getItem('nl_device_id');if(l.getItem('nl_session')==='0'||!d||d.length<16)return;` +
  `window.__nlRestore=fetch(${JSON.stringify(apiUrl + '/auth/refresh')},{method:'POST',credentials:'include',` +
  `headers:{'Content-Type':'application/json','X-Client':'web','X-Device-Id':d},body:'{}'})` +
  `.then(function(r){return r.json().catch(function(){return {}}).then(function(b){return {ok:r.ok,status:r.status,body:b}})},function(){return null});` +
  `}catch(e){}})();`;
