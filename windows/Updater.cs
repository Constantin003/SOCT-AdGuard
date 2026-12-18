using System.Diagnostics;
using System.Net.Http;
using System.Reflection;
using System.Text.Json;
namespace Soct;
static class Updater {
 static readonly HttpClient Http=new(){Timeout=TimeSpan.FromSeconds(25)};
 public static Version Current=>Assembly.GetExecutingAssembly().GetName().Version is Version v?new(v.Major,v.Minor,v.Build):new(0,5,0);
 static UpdateConfig Config(){using var s=Assembly.GetExecutingAssembly().GetManifestResourceStream("Soct.UpdateConfig")!;return JsonSerializer.Deserialize<UpdateConfig>(s)??new("","");}
 public static async Task<UpdatePayload?> Check(){
  var c=Config();if(string.IsNullOrWhiteSpace(c.manifestUrl)||string.IsNullOrWhiteSpace(c.publicKeyPem))throw new InvalidOperationException("Канал обновлений не настроен. Настройте release-tool и пересоберите установщик.");
  using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(30));
  using var response=await Http.GetAsync(UpdateProtocol.Https(c.manifestUrl),HttpCompletionOption.ResponseHeadersRead,timeout.Token);response.EnsureSuccessStatusCode();
  UpdateProtocol.Https(response.RequestMessage!.RequestUri!.AbsoluteUri);
  using var stream=await response.Content.ReadAsStreamAsync(timeout.Token);using var output=new MemoryStream();var buffer=new byte[4096];int n;
  while((n=await stream.ReadAsync(buffer,timeout.Token))>0){if(output.Length+n>65536)throw new IOException("Manifest too large");output.Write(buffer,0,n);}
  var p=UpdateProtocol.Validate(output.ToArray(),c.publicKeyPem);return UpdateProtocol.ParseVersion(p.version)>Current?p:null;
 }
 public static async Task<string> Download(UpdatePayload p){
  var dir=Path.Combine(Store.Dir,"updates");Directory.CreateDirectory(dir);var file=Path.Combine(dir,$"SOCT-AdGuard-{p.version}-{Guid.NewGuid():N}.exe");var part=file+".part";
  try{
   using var timeout=new CancellationTokenSource(TimeSpan.FromMinutes(12));
   using var response=await Http.GetAsync(UpdateProtocol.Https(p.installerUrl),HttpCompletionOption.ResponseHeadersRead,timeout.Token);response.EnsureSuccessStatusCode();UpdateProtocol.Https(response.RequestMessage!.RequestUri!.AbsoluteUri);
   if(response.Content.Headers.ContentLength is long length&&length!=p.size)throw new IOException("Размер обновления не соответствует подписанному манифесту");
   await using var input=await response.Content.ReadAsStreamAsync(timeout.Token);
   await using(var output=new FileStream(part,FileMode.CreateNew,FileAccess.Write,FileShare.None,81920,true)){
    var b=new byte[81920];long total=0;int n;while((n=await input.ReadAsync(b,timeout.Token))>0){total+=n;if(total>p.size)throw new IOException("Превышен размер обновления");await output.WriteAsync(b.AsMemory(0,n),timeout.Token);}
    if(total!=p.size)throw new IOException("Неполная загрузка");
   }
   if(!string.Equals(UpdateProtocol.HashFile(part),p.sha256,StringComparison.OrdinalIgnoreCase))throw new IOException("SHA256 обновления не совпадает");
   File.Move(part,file);return file;
  }catch{try{File.Delete(part);}catch{}throw;}
 }
 public static void Launch(string file,UpdatePayload p){if(!string.Equals(UpdateProtocol.HashFile(file),p.sha256,StringComparison.OrdinalIgnoreCase))throw new IOException("Контрольная сумма изменилась");Process.Start(new ProcessStartInfo(file){UseShellExecute=true});}
}
