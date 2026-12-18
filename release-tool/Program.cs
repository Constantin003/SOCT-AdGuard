using Soct;
using System.Security.Cryptography;
using System.Text.Json;
try{
 if((args.Length==4&&args[0]=="key")||(args.Length==3&&args[0]=="key-offline")){
  var keyPath=Path.GetFullPath(args[1]);var config=Path.GetFullPath(args[2]);var url=args[0]=="key"?args[3]:"";if(url.Length>0)UpdateProtocol.Https(url);
  if(File.Exists(keyPath))throw new IOException("Key already exists; never overwrite a release key");
  using var rsa=RSA.Create(3072);Directory.CreateDirectory(Path.GetDirectoryName(keyPath)!);
  using(var f=new FileStream(keyPath,FileMode.CreateNew,FileAccess.Write,FileShare.None)){using var w=new StreamWriter(f);w.Write(rsa.ExportPkcs8PrivateKeyPem());}
  File.WriteAllText(config,JsonSerializer.Serialize(new UpdateConfig(url,rsa.ExportSubjectPublicKeyInfoPem())));Console.WriteLine("Key created. Keep private PEM outside repository and installer.");return 0;
 }
 if(args.Length==6&&args[0]=="sign"){
  var version=args[1];UpdateProtocol.ParseVersion(version);var installer=Path.GetFullPath(args[2]);UpdateProtocol.Https(args[3]);var key=File.ReadAllText(args[4]);var bytes=UpdateProtocol.Sign(new UpdatePayload(version,args[3],UpdateProtocol.HashFile(installer),new FileInfo(installer).Length),key);
  using var rsa=RSA.Create();rsa.ImportFromPem(key);UpdateProtocol.Validate(bytes,rsa.ExportSubjectPublicKeyInfoPem());File.WriteAllBytes(args[5],bytes);Console.WriteLine("Signed manifest created.");return 0;
 }
 if(args.Length==4&&args[0]=="verify"){
  var config=JsonSerializer.Deserialize<UpdateConfig>(File.ReadAllText(args[1]))??throw new InvalidDataException("Missing config");
  var p=UpdateProtocol.Validate(File.ReadAllBytes(args[2]),config.publicKeyPem);
  var installer=new FileInfo(args[3]);
  if(installer.Length!=p.size||!string.Equals(UpdateProtocol.HashFile(installer.FullName),p.sha256,StringComparison.OrdinalIgnoreCase))throw new CryptographicException("Installer size/hash mismatch");
  Console.WriteLine("Verified manifest and installer: "+p.version);return 0;
 }
 if(args.Length==1&&args[0]=="test"){
  using var rsa=RSA.Create(2048);var p=new UpdatePayload("0.5.1","https://example.org/setup.exe",new string('a',64),123);var envelope=UpdateProtocol.Sign(p,rsa.ExportPkcs8PrivateKeyPem());
  if(UpdateProtocol.Validate(envelope,rsa.ExportSubjectPublicKeyInfoPem())!=p)throw new Exception("Round trip failed");
  using var other=RSA.Create(2048);try{UpdateProtocol.Validate(envelope,other.ExportSubjectPublicKeyInfoPem());throw new Exception("Wrong key accepted");}catch(CryptographicException){}
  var e=JsonSerializer.Deserialize<UpdateEnvelope>(envelope)!;var bad=JsonSerializer.SerializeToUtf8Bytes(e with {payload=Convert.ToBase64String(JsonSerializer.SerializeToUtf8Bytes(p with {version="9.9.9"}))});
  try{UpdateProtocol.Validate(bad,rsa.ExportSubjectPublicKeyInfoPem());throw new Exception("Tampering accepted");}catch(CryptographicException){}
  Console.WriteLine("Signature round-trip, wrong key, tampering tests passed.");return 0;
 }
 Console.Error.WriteLine("key PRIVATE.pem CONFIG.json MANIFEST_URL | key-offline PRIVATE.pem CONFIG.json | verify CONFIG.json UPDATE.json SETUP.exe | sign VERSION SETUP.exe INSTALLER_URL PRIVATE.pem UPDATE.json | test");return 2;
}catch(Exception e){Console.Error.WriteLine(e.Message);return 1;}
