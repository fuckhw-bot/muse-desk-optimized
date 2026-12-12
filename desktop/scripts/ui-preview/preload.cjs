const now = Date.now();
const APP_VERSION = require('../../package.json').version;
const acct = (id, platform, name, url, color, extra={}) => ({id, platform, name, url, color, avatarText:name[0], note:'', pinned:false, proxyUrl:'', zoomFactor:1, muted:false, createdAt:now-864e5, ...extra});
const accounts = [
 acct('a1','muse','Muse 主账号','https://claude.ai','coral',{pinned:true,tags:['主力']}),
 acct('a2','hark','Hark 账号','https://hark.ai','teal' in {}?'sage':'sky'),
 acct('a3','chatgpt','ChatGPT','https://chatgpt.com','sage',{muted:true}),
 acct('a4','doubao','豆包','https://doubao.com','iris'),
 acct('a5','gemini','Gemini','https://gemini.google.com','amber'),
 acct('a6','deepseek','DeepSeek','https://chat.deepseek.com','plum'),
];
const rt = (status,url,mins,extra={})=>({status,currentUrl:url,pageTitle:'',canGoBack:true,canGoForward:false,hasUnread:false,lastActiveAt:now-mins*60000,tabs:[{id:'t1',title:'对话',url,loading:false}],activeTabId:'t1',memoryMB:180,authExpired:false,...extra});
const snapshot = {
 accounts,
 runtime:{a1:rt('active','https://claude.ai/chat',5),a2:rt('sleeping','https://hark.ai',180,{hasUnread:true}),a3:rt('sleeping','https://chatgpt.com',1500),a4:rt('loading','https://doubao.com',3000),a5:rt('error','https://gemini.google.com',9000),a6:rt('sleeping','https://chat.deepseek.com',20000)},
 settings:{theme:'light',sidebarCollapsed:false,defaultUrl:'https://claude.ai',globalProxyUrl:'',autoHibernateMinutes:30,minimizeToTray:true,globalShortcut:'',muteNotifications:false,autoCheckUpdates:true,enableMica:false,pinHash:'',autoLockMinutes:0,preloadAccounts:false,dynamicAccent:false},
 extensions:[],notes:[],activeAccountId:'a1',
 split:{enabled:false,primaryId:'a1',secondaryId:null,focusedPane:'primary',ratio:0.5},
 resolvedTheme: process.env.SHOT_THEME||'light', isMaximized:false,isAlwaysOnTop:false,isLocked:false,micaActive:false,isMiniMode:false,appVersion:APP_VERSION,
};
const noop = async()=>undefined;
const base = {
 getInitialSnapshot: async()=>snapshot,
 getUpdateState: async()=>({status:'idle',currentVersion:APP_VERSION,canAutoInstall:false}),
 onSnapshot:()=>()=>{}, onUpdateState:()=>()=>{}, onDownloadUpdated:()=>()=>{},
 onAccelerator:()=>()=>{}, onContextAction:()=>()=>{}, onFindResult:()=>()=>{}, onDeepLink:()=>()=>{},
 captureStageSnapshot: async()=>null, setOverlayVisible:()=>{}, setStageBounds:()=>{},
 autoBackupNow: async()=>({ok:true}), checkForUpdates:noop, clipboardWrite:()=>{},
 getStorageUsage: async()=>({totalBytes:123456789,accounts:[]}),
};
window.museDesk = new Proxy(base,{get:(t,k)=> k in t ? t[k] : (typeof k==='string' ? noop : undefined)});
try{ localStorage.setItem('aipro18:shell', JSON.stringify({onboarded:true})); }catch(e){}
