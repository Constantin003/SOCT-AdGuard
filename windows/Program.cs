using System.Text.Json;
using System.Text.RegularExpressions;
using System.Buffers.Binary;
using Microsoft.Win32;
namespace Soct;
record Settings(bool enabled=true,bool cosmetic=true,string[]? sites=null,string[]? extra=null,bool cinema=true,bool smart=true,bool autoFilters=true,string customFeedUrl="https://raw.githubusercontent.com/Constantin003/SOCT-AdGuard/main/filters/domains.txt");
static class Store {
 public static readonly string Dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"SOCT-AdGuard");
 static string FileName=>Path.Combine(Dir,"settings.json");
 static readonly System.Threading.Mutex Gate=new(false,@"Local\SOCTAdGuardSettings");
 static T Locked<T>(Func<T> fn){try{Gate.WaitOne();}catch(AbandonedMutexException){} try{return fn();}finally{Gate.ReleaseMutex();}}
 public static Settings Clean(Settings s)=>s with {sites=Domains(s.sites),extra=Domains(s.extra),customFeedUrl=FeedUrl(s.customFeedUrl)};
 static string FeedUrl(string? raw){
  if(string.IsNullOrWhiteSpace(raw)||raw.Length>2048||!Uri.TryCreate(raw.Trim(),UriKind.Absolute,out var u)||u.UserInfo.Length>0||u.Query.Length>0||u.Fragment.Length>0)return "";
  return u.Scheme=="https"||(u.Scheme=="http"&&(u.Host=="localhost"||u.Host=="127.0.0.1"||u.Host=="[::1]"))?u.AbsoluteUri:"";
 }
 static string[] Domains(string[]? a)=>(a??[]).Select(x=>x.Trim().ToLowerInvariant()).Where(x=>Regex.IsMatch(x,@"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$")).Distinct().Take(500).ToArray();
 public static Settings Read()=>Locked(()=>File.Exists(FileName)?Clean(JsonSerializer.Deserialize<Settings>(File.ReadAllText(FileName))??new()):Clean(new()));
 public static Settings Write(Settings s)=>Locked(()=>{s=Clean(s);Directory.CreateDirectory(Dir);var t=FileName+".tmp";File.WriteAllText(t,JsonSerializer.Serialize(s));File.Move(t,FileName,true);return s;});
}
static class Program {
 const string Host="com.soct.adguard";
 [STAThread] static void Main(string[] args){
 if(args.Length>0 && args[0]=="--register"){Register(string.Join(" ",args.Skip(1)));return;}
 if(args.Length>0 && args[0]=="--register-installed"){Register(InstalledId());return;}
 if(args.Length>0 && args[0]=="--unregister-installed"){UnregisterInstalled();return;}
 bool startup=args.Length==1&&args[0]=="--startup";
 if(args.Length>0&&!startup){Native();return;}
 using var gate=new System.Threading.Mutex(true,@"Local\SOCTAdGuardUI",out bool first);if(!first)return;
 ApplicationConfiguration.Initialize();Application.Run(new MainForm(startup));
 }
 public static string InstalledId(){var p=Path.Combine(AppContext.BaseDirectory,"extension-id.txt");return File.Exists(p)?File.ReadAllText(p).Trim():"";}
 static void UnregisterInstalled(){
  foreach(var browser in new[]{@"Software\Google\Chrome",@"Software\Microsoft\Edge",@"Software\Opera Software",@"Software\Mozilla"}){
   var k=browser+@"\NativeMessagingHosts\"+Host;
   try{using var key=Registry.CurrentUser.OpenSubKey(k);if(key?.GetValue("") is not string path||!File.Exists(path))continue;
    using var j=JsonDocument.Parse(File.ReadAllText(path));if(string.Equals(j.RootElement.GetProperty("path").GetString(),Environment.ProcessPath,StringComparison.OrdinalIgnoreCase))Registry.CurrentUser.DeleteSubKeyTree(k,false);
   }catch{}
  }
 }

 static void Native(){try{using var input=Console.OpenStandardInput();using var output=Console.OpenStandardOutput();byte[] head=new byte[4];input.ReadExactly(head);int n=BinaryPrimitives.ReadInt32LittleEndian(head);if(n<1||n>262144)return;byte[] data=new byte[n];input.ReadExactly(data);object response;try{using var doc=JsonDocument.Parse(data);var root=doc.RootElement;var op=root.GetProperty("op").GetString();response=op switch{"get"=>new {ok=true,settings=Store.Read()},"set"=>new {ok=true,settings=Store.Write(root.GetProperty("settings").Deserialize<Settings>()??throw new Exception("Invalid settings"))},"report"=>AnalysisStore.Save(root),_=>new {ok=false,error="Unknown operation"}};}catch(Exception e){response=new{ok=false,error=e.Message};}var bytes=JsonSerializer.SerializeToUtf8Bytes(response);BinaryPrimitives.WriteInt32LittleEndian(head,bytes.Length);output.Write(head);output.Write(bytes);output.Flush();}catch{}}
 public static void Register(string ids){var origins=ids.Split(new[]{' ', '\r','\n',',',';','\t'},StringSplitOptions.RemoveEmptyEntries).Distinct().Select(x=>{if(!Regex.IsMatch(x,"^[a-p]{32}$"))throw new Exception("Неверный ID: "+x);return "chrome-extension://"+x+"/";}).ToArray();Directory.CreateDirectory(Store.Dir);var path=Environment.ProcessPath!;var c=Path.Combine(Store.Dir,"chromium-host.json");var f=Path.Combine(Store.Dir,"firefox-host.json");File.WriteAllText(c,JsonSerializer.Serialize(new{name=Host,description="SOCT AdGuard",path,type="stdio",allowed_origins=origins}));File.WriteAllText(f,JsonSerializer.Serialize(new{name=Host,description="SOCT AdGuard",path,type="stdio",allowed_extensions=new[]{"soct-adguard@soct.local"}}));foreach(var key in new[]{@"Software\Google\Chrome",@"Software\Microsoft\Edge",@"Software\Opera Software",@"Software\Mozilla"}){using var k=Registry.CurrentUser.CreateSubKey(key+@"\NativeMessagingHosts\"+Host);k.SetValue("",key.EndsWith("Mozilla")?f:c);}}
}
class MainForm:Form {
 readonly CheckBox enabled=new(){Text="Блокировать рекламу",AutoSize=true}, cosmetic=new(){Text="Скрывать рекламные элементы",AutoSize=true}, cinema=new(){Text="Режим кино: фильтры и автопропуск",AutoSize=true}, smart=new(){Text="Автоматический анализ и блокировка",AutoSize=true}, autoFilters=new(){Text="Ежедневно обновлять базу доменов",AutoSize=true};
 readonly TextBox sites=new(){Multiline=true,ScrollBars=ScrollBars.Vertical,Width=490,Height=75},extra=new(){Multiline=true,ScrollBars=ScrollBars.Vertical,Width=490,Height=75},ids=new(){Multiline=true,Width=490,Height=65};
 readonly TextBox customFeedUrl=new(){Width=490};
 readonly Label status=new(){AutoSize=true,MaximumSize=new(490,0)};
 readonly System.Windows.Forms.Timer updatesTimer=new(){Interval=6*60*60*1000};
 readonly NotifyIcon tray=new(){Icon=SystemIcons.Shield,Text="SOCT AdGuard",Visible=true};
 bool updateBusy=false, exiting=false;
 public MainForm(bool startup=false){Text="SOCT AdGuard "+Updater.Current;Width=580;Height=780;StartPosition=FormStartPosition.CenterScreen;var panel=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false,AutoScroll=true,Padding=new Padding(15)};Controls.Add(panel);panel.Controls.Add(new Label{Text="SOCT AdGuard",Font=new Font("Segoe UI",20,FontStyle.Bold),AutoSize=true});panel.Controls.Add(enabled);panel.Controls.Add(cosmetic);panel.Controls.Add(cinema);panel.Controls.Add(smart);panel.Controls.Add(autoFilters);panel.Controls.Add(new Label{Text="Исключения: по одному домену на строку",AutoSize=true});panel.Controls.Add(sites);panel.Controls.Add(new Label{Text="Дополнительные рекламные домены",AutoSize=true});panel.Controls.Add(extra);panel.Controls.Add(new Label{Text="Адрес списка доменов SOCT (HTTPS)",AutoSize=true});panel.Controls.Add(customFeedUrl);Add("Сохранить настройки",()=>{Store.Write(new(enabled.Checked,cosmetic.Checked,sites.Lines,extra.Lines,cinema.Checked,smart.Checked,autoFilters.Checked,customFeedUrl.Text));LoadSettings();status.Text="Сохранено. Синхронизация до 1 минуты.";});Add("Обновить из файла",LoadSettings);Add("Найденные источники рекламы",()=>{using var view=new AnalysisForm();view.ShowDialog(this);});panel.Controls.Add(new Label{Text="ID расширений Chrome / Edge / Opera (через пробел)",AutoSize=true});panel.Controls.Add(ids);Add("Подключить браузеры",()=>{Program.Register(ids.Text);status.Text="Регистрация выполнена. Нажмите «Из Windows» в расширении.";});Add("Открыть папку расширений",()=>{var p=Path.Combine(AppContext.BaseDirectory,"browsers");if(!Directory.Exists(p))p=Path.Combine(AppContext.BaseDirectory,"..","browsers");System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(p){UseShellExecute=true});});
 Add("Проверить обновление программы",()=>CheckForUpdate(true));panel.Controls.Add(status);ids.Text=Program.InstalledId();LoadSettings();
 var menu=new ContextMenuStrip();menu.Items.Add("Открыть",null,(_,_)=>RestoreWindow());menu.Items.Add("Проверить обновление",null,(_,_)=>CheckForUpdate(true));menu.Items.Add("Выход",null,(_,_)=>{exiting=true;Close();});tray.ContextMenuStrip=menu;tray.DoubleClick+=(_,_)=>RestoreWindow();
 Resize+=(_,_)=>{if(WindowState==FormWindowState.Minimized)Hide();};FormClosed+=(_,_)=>{tray.Visible=false;tray.Dispose();updatesTimer.Stop();updatesTimer.Dispose();};
 Shown+=(_,_)=>{if(startup){WindowState=FormWindowState.Minimized;Hide();}updatesTimer.Start();CheckForUpdate(false);};updatesTimer.Tick+=(_,_)=>CheckForUpdate(false);
 void Add(string text,Action fn){var b=new Button{Text=text,AutoSize=true};b.Click+=(_,_)=>{try{fn();}catch(Exception ex){status.Text=ex.Message;}};panel.Controls.Add(b);}}
 void RestoreWindow(){Show();WindowState=FormWindowState.Normal;Activate();}
 async void CheckForUpdate(bool manual){
  if(updateBusy||exiting)return;updateBusy=true;
  if(manual)status.Text="Проверка подписанного обновления…";
  try{
   var p=await Updater.Check();
   if(p is null){if(manual)status.Text="Установлена последняя версия.";return;}
   RestoreWindow();status.Text="Доступна версия "+p.version;
   if(MessageBox.Show(this,$"Найдена версия {p.version}. Загрузить, проверить SHA256 и запустить установщик?","SOCT AdGuard",MessageBoxButtons.YesNo,MessageBoxIcon.Information)!=DialogResult.Yes)return;
   status.Text="Загрузка и проверка…";var path=await Updater.Download(p);Updater.Launch(path,p);exiting=true;Close();
  }catch(Exception ex){if(manual)status.Text=ex.Message;else status.Text="Фоновая проверка: "+ex.Message;}
  finally{updateBusy=false;}
 }
 void LoadSettings(){var s=Store.Read();enabled.Checked=s.enabled;cosmetic.Checked=s.cosmetic;cinema.Checked=s.cinema;smart.Checked=s.smart;autoFilters.Checked=s.autoFilters;sites.Lines=s.sites??[];extra.Lines=s.extra??[];customFeedUrl.Text=s.customFeedUrl??"";}
}
