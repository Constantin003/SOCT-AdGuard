using System.Text.Json;
using System.Text.RegularExpressions;
namespace Soct;

// Receives only bounded, sanitized evidence. Recomputes classification for display.
// The browser is responsible for actually installing the network rules.
record Evidence(string host,string initiator,string prefix,string type,bool namedHost,bool adVisible,int hits,long last);
record MediaEvidence(string host,string initiator,int hits);
record NetworkSource(string host,string kind,int blocked,int completed,int errors);
record NetworkReport(bool knownEnabled,int knownRules,bool genericActive,NetworkSource[] sources);
record CustomFilterReport(string source,bool enabled,int count,int active,long updated,string error);
record FilterReport(bool enabled,int count,int active,long updated,long attempt,string error,string source,CustomFilterReport? custom=null);
record AnalysisSnapshot(DateTime updated,int active,Evidence[] rows,MediaEvidence[]? media=null,int mediaActive=0,NetworkReport? network=null,FilterReport? filters=null);
static class AnalysisStore {
 static readonly string PathName=Path.Combine(Store.Dir,"analysis.json");
 static readonly System.Threading.Mutex Gate=new(false,@"Local\SOCTAdGuardAnalysis");
 static T Locked<T>(Func<T> fn){try{Gate.WaitOne();}catch(AbandonedMutexException){}try{return fn();}finally{Gate.ReleaseMutex();}}
 static readonly Regex Domain=new(@"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]{2,63}$",RegexOptions.CultureInvariant);
 static readonly Regex Endpoint=new(@"^/(?:(?:api|v[1-3]|video|player)/){0,2}(?:vast(?:\.xml)?|vmap(?:\.xml)?|adtag(?:\.xml)?|adserver|adservice|ads|ad|advertisement|advertisements|getads|get-ad|video-ads|ad-break|adrequest|ad-request|ads/request|ads/serve|ads/video|preroll|pre-roll|midroll|mid-roll|ad-video|ad-impression|impr-trck|prgr-trk)$",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant);
 static bool Valid(Evidence e)=>e.host is not null&&e.initiator is not null&&e.prefix is not null&&e.host.Length<=253&&e.initiator.Length<=253&&Domain.IsMatch(e.host)&&Domain.IsMatch(e.initiator)&&(e.prefix==""||Endpoint.IsMatch(e.prefix))&&new[]{"xmlhttprequest","media","image","ping","other"}.Contains(e.type)&&e.hits>=1&&e.hits<=999;
 public static int Score(Evidence e)=>(e.prefix.Length>0?3:0)+(e.namedHost?3:0)+(e.adVisible?2:0)+(e.hits>=2?2:0);
 public static bool Eligible(Evidence e)=>e.prefix.Length>0&&(e.namedHost||e.adVisible)&&e.hits>=2&&Score(e)>=7;
 public static object Save(JsonElement root)=>Locked(()=>{
  var rows=(root.GetProperty("rows").Deserialize<Evidence[]>()??[]).Where(e=>e is not null&&Valid(e)).Take(120).ToArray();
  var media=root.TryGetProperty("media",out var mr)?(mr.Deserialize<MediaEvidence[]>()??[]).Where(e=>e is not null&&e.host is not null&&e.initiator is not null&&Domain.IsMatch(e.host)&&Domain.IsMatch(e.initiator)&&e.hits>=1&&e.hits<=9).Take(60).ToArray():Array.Empty<MediaEvidence>();
  var network=root.TryGetProperty("network",out var nr)?nr.Deserialize<NetworkReport>():null;
  if(network is not null)network=network with {sources=(network.sources??[]).Where(x=>x is not null&&x.host is not null&&Domain.IsMatch(x.host)&&new[]{"Известный рекламный источник","VAST (рекламный хост)","VAST (наблюдение)"}.Contains(x.kind)&&x.blocked>=0&&x.completed>=0&&x.errors>=0).Take(80).ToArray()};
  var filters=root.TryGetProperty("filters",out var fr)?fr.Deserialize<FilterReport>():null;
  var snapshot=new AnalysisSnapshot(DateTime.Now,Math.Clamp(root.GetProperty("active").GetInt32(),0,rows.Length),rows,media,root.TryGetProperty("mediaActive",out var ma)?Math.Clamp(ma.GetInt32(),0,media.Length):0,network,filters);
  Directory.CreateDirectory(Store.Dir);var tmp=PathName+".tmp";File.WriteAllText(tmp,JsonSerializer.Serialize(snapshot));File.Move(tmp,PathName,true);return (object)new{ok=true};
 });
 public static AnalysisSnapshot? Read()=>Locked(()=>File.Exists(PathName)?JsonSerializer.Deserialize<AnalysisSnapshot>(File.ReadAllText(PathName)):null);
}
class AnalysisForm:Form {
 readonly Label info=new(){Dock=DockStyle.Top,Height=150,Padding=new Padding(8)};
 readonly DataGridView grid=new(){Dock=DockStyle.Fill,ReadOnly=true,AllowUserToAddRows=false,AllowUserToDeleteRows=false,AutoSizeColumnsMode=DataGridViewAutoSizeColumnsMode.Fill,RowHeadersVisible=false};
 readonly System.Windows.Forms.Timer timer=new(){Interval=3000};
 public AnalysisForm(){
  Text="SOCT AdGuard — автоматический анализ";Width=1050;Height=530;StartPosition=FormStartPosition.CenterParent;
  foreach(var item in new[]{"Источник","Инициатор","Признак","Запросы","Баллы","Оценка"})grid.Columns.Add(item,item);
  Controls.Add(grid);Controls.Add(info);timer.Tick+=(_,_)=>RefreshRows();FormClosed+=(_,_)=>{timer.Stop();timer.Dispose();};RefreshRows();timer.Start();
 }
 void RefreshRows(){try{
  var s=AnalysisStore.Read();grid.Rows.Clear();if(s is null){info.Text="Отчёт пока не получен. Подключите расширение и нажмите «Из Windows».";return;}
  info.Text=$"Последний отчёт подключённого браузера: {s.updated:g} | Активных авто-правил: {s.active} | Источников: {s.rows.Length} | Отдельное видео: {s.mediaActive} правил\nЭвристическая оценка: не вероятность. Фильтрация выполняется расширением.";
  if(s.network is not null){info.Text+="\nФильтры AdPort/Bidster/Wrapper: "+(s.network.knownEnabled?"включены":"выключены")+" | VAST: "+(s.network.genericActive?"включён":"выключен");foreach(var n in s.network.sources)grid.Rows.Add(n.host,"—",n.kind,n.completed+n.blocked+n.errors,"—",$"Blocked: {n.blocked}, HTTP: {n.completed}, ошибки: {n.errors}");}
  if(s.filters is not null)info.Text+="\nБаза AdAway: "+s.filters.count+" доменов | в правилах: "+s.filters.active+(s.filters.updated>0?" | "+DateTimeOffset.FromUnixTimeMilliseconds(s.filters.updated).ToLocalTime().ToString("g"):" | не загружена");
  if(s.filters?.custom is { } custom)info.Text+="\nSOCT: "+custom.count+" доменов | активно: "+custom.active+(custom.updated>0?" | "+DateTimeOffset.FromUnixTimeMilliseconds(custom.updated).ToLocalTime().ToString("g"):" | не загружена")+(string.IsNullOrEmpty(custom.error)?"":" | "+custom.error);
  foreach(var e in s.rows)grid.Rows.Add(e.host,e.initiator,(e.prefix==""?"Непрозрачный запрос":e.prefix)+(e.namedHost?" · рекламное имя хоста":"")+(e.adVisible?" · маркер рекламы":""),e.hits,AnalysisStore.Score(e),AnalysisStore.Eligible(e)?"Достаточно признаков":"Наблюдение");
 foreach(var e in s.media??[])grid.Rows.Add(e.host,e.initiator,"Подтверждённая смена видео",e.hits,"—",e.hits>=2?"Два подтверждения":"Наблюдение");
 }catch(Exception ex){info.Text="Ошибка чтения отчёта: "+ex.Message;}}
}
