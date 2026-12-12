/**
 * Suppress passkey *autofill* (WebAuthn conditional mediation) in
 * embedded account views, without breaking explicit passkey login.
 *
 * Why login pages kept popping the Windows Security / Hello dialog:
 * a login form tagged `autocomplete="username webauthn"` lets the page
 * call `navigator.credentials.get({ mediation: 'conditional', ... })`
 * on load / field focus, with no user gesture. Real Chrome renders
 * that as a quiet entry in its own autofill dropdown — that UI is
 * Chrome's, not Chromium's — so in Electron the same request degrades
 * to the modal OS passkey dialog, and the page re-issues it on every
 * focus/re-render, hence "repeatedly pops".
 *
 * There is no supported off-switch to flip instead:
 * - Electron 33's session permission handlers have no WebAuthn entry
 *   at all (the permission union has no 'publickey-credentials-get'),
 *   so the existing deny-everything-but-notifications handlers in
 *   viewManager never see these requests.
 * - `app.configureWebAuthn()` is macOS/Touch-ID only.
 * - `--disable-features=WebAuthenticationConditionalUI` (and friends)
 *   are silently ignored for this in Electron; unknown/ineffective
 *   feature names fail open with no error, so we don't add a flag
 *   that only looks like a fix.
 *
 * So the guard runs in the page's main world at document-start
 * (profileHookPreload for account views/popouts, passkeyGuardPreload
 * for OAuth popups) and:
 * - reports conditional mediation as unavailable
 *   (`isConditionalMediationAvailable()` -> false, and
 *   `getClientCapabilities()` conditionalGet/conditionalCreate ->
 *   false when present), so well-behaved sites never even start the
 *   autofill request and fall back to password / explicit passkey;
 * - rejects any conditional-mediation `credentials.get()` /
 *   `credentials.create()` (conditional create is the automatic
 *   "upgrade to a passkey" prompt after password login) that a site
 *   issues anyway, with the same NotAllowedError a dismissed
 *   ceremony produces — no OS dialog is ever reached;
 * - passes everything else through untouched: an explicit,
 *   user-clicked "sign in with a passkey" (mediation
 *   'optional'/'required'/omitted), password and federated
 *   credentials, and `isUserVerifyingPlatformAuthenticatorAvailable`
 *   (left true, so sites still offer the explicit button).
 */
export const PASSKEY_GUARD_SCRIPT = `(function(){try{
  if(window.__aiproPasskeyGuarded)return;window.__aiproPasskeyGuarded=true;
  var creds=navigator&&navigator.credentials;
  if(!creds||typeof creds.get!=='function')return;
  function isConditional(o){return !!(o&&o.mediation==='conditional'&&o.publicKey);}
  function blocked(){return Promise.reject(new DOMException(
    'Passkey autofill (conditional mediation) is disabled in AI Pro; use password login or the explicit passkey button.',
    'NotAllowedError'));}
  var origGet=creds.get.bind(creds);
  creds.get=function(options){
    if(isConditional(options))return blocked();
    return origGet.apply(null,arguments);
  };
  if(typeof creds.create==='function'){
    var origCreate=creds.create.bind(creds);
    creds.create=function(options){
      if(isConditional(options))return blocked();
      return origCreate.apply(null,arguments);
    };
  }
  var PKC=window.PublicKeyCredential;
  if(PKC){
    if(typeof PKC.isConditionalMediationAvailable==='function'){
      PKC.isConditionalMediationAvailable=function(){return Promise.resolve(false);};
    }
    if(typeof PKC.getClientCapabilities==='function'){
      var origCaps=PKC.getClientCapabilities.bind(PKC);
      PKC.getClientCapabilities=function(){
        return origCaps.apply(null,arguments).then(function(caps){
          try{
            if(caps&&typeof caps==='object'){
              if('conditionalGet' in caps)caps.conditionalGet=false;
              if('conditionalCreate' in caps)caps.conditionalCreate=false;
            }
          }catch(e){}
          return caps;
        });
      };
    }
  }
}catch(e){}})()`;
