/**
 * Per-account timezone （叠号 model): an optional IANA zone per account,
 * injected at document-start so the embedded page's Intl/Date report
 * that zone (proxy exit region and page timezone agree, which some
 * platforms cross-check). Empty = system timezone.
 */

/** Validate + normalise an IANA timezone name; null when invalid/empty. */
export function parseAccountTimezone(raw: string | undefined | null): string | null {
  const tz = (raw ?? '').trim();
  if (!tz) return null;
  if (tz.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(tz)) return null;
  try {
    // Throws RangeError for unknown zones; also canonicalises case
    // (america/new_york -> America/New_York) where supported.
    return new Intl.DateTimeFormat('en-US', { timeZone: tz })
      .resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

export const COMMON_TIMEZONES = [
  'Asia/Shanghai', 'Asia/Tokyo', 'Asia/Singapore', 'Asia/Hong_Kong',
  'Asia/Taipei', 'America/New_York', 'America/Chicago',
  'America/Denver', 'America/Los_Angeles', 'America/Toronto',
  'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Australia/Sydney',
  'Pacific/Auckland', 'UTC',
];

/**
 * Document-start override script (page main world, plain JS):
 * Intl.DateTimeFormat defaults to the account zone and Date local
 * getters / getTimezoneOffset report that zone's wall time. Epoch
 * values are untouched. Clean-room compact version of the 叠号
 * initialization-script approach.
 */
export function timezoneOverrideScript(timezone: string): string {
  const tz = parseAccountTimezone(timezone);
  if (!tz) return '';
  return `(function(){try{
var TZ=${JSON.stringify(tz)};
if(window.__aiproTimezone===TZ)return;
var NativeDate=window.Date,NativeIntl=window.Intl;
if(!NativeDate||!NativeIntl||!NativeIntl.DateTimeFormat)return;
var NativeDTF=NativeIntl.DateTimeFormat;
try{new NativeDTF('en-US',{timeZone:TZ});}catch(e){return;}
window.__aiproTimezone=TZ;
var partsFmt=new NativeDTF('en-US',{timeZone:TZ,year:'numeric',month:'2-digit',
day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
var nativeFormatToParts=NativeDTF.prototype.formatToParts;
var nativeValueOf=NativeDate.prototype.valueOf;
function wallParts(ms){
var parts=nativeFormatToParts.call(partsFmt,new NativeDate(ms));
var o={year:1970,month:1,day:1,hour:0,minute:0,second:0};
for(var i=0;i<parts.length;i++){var p=parts[i];
if(p.type==='year')o.year=+p.value;else if(p.type==='month')o.month=+p.value;
else if(p.type==='day')o.day=+p.value;else if(p.type==='hour')o.hour=(+p.value)%24;
else if(p.type==='minute')o.minute=+p.value;else if(p.type==='second')o.second=+p.value;}
return o;}
function offsetMinutes(ms){
if(!isFinite(ms))return 0;
var w=wallParts(ms);
var wallUtc=NativeDate.UTC(w.year,w.month-1,w.day,w.hour,w.minute,w.second);
return Math.round((Math.floor(ms/1000)*1000-wallUtc)/60000);}
function shifted(d){
var ms=nativeValueOf.call(d);
if(!isFinite(ms))return null;
return new NativeDate(ms-offsetMinutes(ms)*60000);}
var WrappedDTF=function(locales,options){
var opts=(!options||typeof options!=='object')?{timeZone:TZ}
:(options.timeZone===undefined?Object.assign({},options,{timeZone:TZ}):options);
return new.target?new NativeDTF(locales,opts):NativeDTF(locales,opts);};
WrappedDTF.prototype=NativeDTF.prototype;
WrappedDTF.supportedLocalesOf=NativeDTF.supportedLocalesOf.bind(NativeDTF);
try{Object.defineProperty(NativeIntl,'DateTimeFormat',
{configurable:true,writable:true,value:WrappedDTF});}catch(e){}
var dp=NativeDate.prototype;
dp.getTimezoneOffset=function(){var ms=nativeValueOf.call(this);
return isFinite(ms)?offsetMinutes(ms):NaN;};
var getters={getFullYear:'getUTCFullYear',getMonth:'getUTCMonth',
getDate:'getUTCDate',getDay:'getUTCDay',getHours:'getUTCHours',
getMinutes:'getUTCMinutes',getSeconds:'getUTCSeconds',
getMilliseconds:'getUTCMilliseconds'};
for(var local in getters){(function(local,utc){
var nativeUtc=NativeDate.prototype[utc];
dp[local]=function(){var s=shifted(this);
return s?nativeUtc.call(s):NaN;};})(local,getters[local]);}
}catch(e){}})()`;
}
