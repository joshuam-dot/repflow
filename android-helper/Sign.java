import com.android.apksig.*;
import java.security.*;
import java.io.*;
import java.util.*;
import java.security.cert.X509Certificate;

public class Sign {
  public static void main(String[] args) throws Exception{
    String secret=System.getenv("RF_SIGNING");
    KeyStore store=KeyStore.getInstance("PKCS12");
    try(FileInputStream keys=new FileInputStream("signing.p12")){store.load(keys,secret.toCharArray());}
    X509Certificate cert=(X509Certificate)store.getCertificate("health");
    ApkSigner.SignerConfig config=new ApkSigner.SignerConfig.Builder("health",(PrivateKey)store.getKey("health",secret.toCharArray()),Collections.singletonList(cert)).build();
    File out=new File("repflow-health.apk");
    new ApkSigner.Builder(Collections.singletonList(config)).setInputApk(new File("unsigned.apk")).setOutputApk(out).setMinSdkVersion(34).setV1SigningEnabled(false).setV2SigningEnabled(true).setV3SigningEnabled(true).setV4SigningEnabled(false).build().sign();
    ApkVerifier.Result result=new ApkVerifier.Builder(out).setMinCheckedPlatformVersion(34).build().verify();
    if(!result.isVerified())throw new Exception(result.getErrors().toString());
    System.out.println("APK verified. Signing certificate SHA-256 "+HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(cert.getEncoded())));
  }
}
