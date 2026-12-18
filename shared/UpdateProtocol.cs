using System.Security.Cryptography;
using System.Text.Json;

namespace Soct;
public record UpdateConfig(string manifestUrl,string publicKeyPem);
public record UpdatePayload(string version,string installerUrl,string sha256,long size);
public record UpdateEnvelope(string payload,string signature);
public static class UpdateProtocol {
 public static Version ParseVersion(string value){
  if(!Version.TryParse(value,out var v)||v.Build<0||v.Revision!=-1||v.ToString(3)!=value)throw new InvalidDataException("Invalid version");
  return v;
 }
 public static Uri Https(string value){
  if(!Uri.TryCreate(value,UriKind.Absolute,out var u)||u.Scheme!=Uri.UriSchemeHttps||!string.IsNullOrEmpty(u.UserInfo)||!string.IsNullOrEmpty(u.Fragment))throw new InvalidDataException("HTTPS required");
  return u;
 }
 public static UpdatePayload Validate(byte[] envelope,string key){
  if(envelope.Length>65536)throw new InvalidDataException("Manifest too large");
  var e=JsonSerializer.Deserialize<UpdateEnvelope>(envelope)??throw new InvalidDataException("Invalid manifest");
  var payload=Convert.FromBase64String(e.payload);var sig=Convert.FromBase64String(e.signature);
  if(payload.Length>32768)throw new InvalidDataException("Payload too large");
  using var rsa=RSA.Create();rsa.ImportFromPem(key);
  if(rsa.KeySize<2048||!rsa.VerifyData(payload,sig,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1))throw new CryptographicException("Signature invalid");
  var p=JsonSerializer.Deserialize<UpdatePayload>(payload)??throw new InvalidDataException("Invalid payload");
  ParseVersion(p.version);Https(p.installerUrl);
  if(p.size<=0||p.size>250L*1024*1024||p.sha256?.Length!=64||!p.sha256.All(Uri.IsHexDigit))throw new InvalidDataException("Invalid installer metadata");
  return p;
 }
 public static byte[] Sign(UpdatePayload p,string privateKey){
  using var rsa=RSA.Create();rsa.ImportFromPem(privateKey);var bytes=JsonSerializer.SerializeToUtf8Bytes(p);
  var sig=rsa.SignData(bytes,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1);
  return JsonSerializer.SerializeToUtf8Bytes(new UpdateEnvelope(Convert.ToBase64String(bytes),Convert.ToBase64String(sig)));
 }
 public static string HashFile(string path){using var s=File.OpenRead(path);return Convert.ToHexString(SHA256.HashData(s)).ToLowerInvariant();}
}
