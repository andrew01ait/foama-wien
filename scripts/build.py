#!/usr/bin/env python3
"""Build a signed foama-wien Wear OS APK or Play App Bundle with Android CLI tools.

The direct APK uses SDK 34. App Bundles use SDK 35 and Bundletool.
Both use Java, Python >=3.9 and the verified dependencies (bootstrap_android.py).
Never package or commit the private signing keystore.
"""
from __future__ import annotations
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile, zipfile
import xml.etree.ElementTree as ET
import firebase_sdk
from java_compile import java8_compiler
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
DEFAULT_CONFIG=ROOT/'wear/build-config.json'

def call(*cmd,env=None):
    print('>', ' '.join(str(c) for c in cmd),flush=True)
    subprocess.run([str(c) for c in cmd],check=True,env=env)

def sdk_command(path):
    if path.exists():return path
    alt=path.with_suffix('.bat')
    if alt.exists():return alt
    raise FileNotFoundError('Android-SDK-Befehl fehlt: '+str(path))

def require_sensible_url(value):
    if not re.fullmatch(r'https://[A-Za-z0-9.-]+(?::\d+)?(?:/[A-Za-z0-9/_-]*)?',value or '') or '.example' in value:
        raise ValueError('Für das Release muss eine echte HTTPS-Veröffentlichungsadresse angegeben werden (FOAMA_BASE_URL).')
    return value.rstrip('/')

def replace_buildconfig(folder,conf,site,play=False):
    target=folder/'at/foama/wien/BuildConfig.java';target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text('package at.foama.wien;\npublic final class BuildConfig {\n'
        f'public static final String APPLICATION_ID = "{conf["applicationId"]}";\n'
        f'public static final String FOAMA_BASE_URL = "{site}";\n'
        f'public static final String VERSION_NAME = "{conf["versionName"]}";\n'
        f'public static final int VERSION_CODE = {conf["versionCode"]};\n'
        f'public static final boolean PLAY_DISTRIBUTION = {str(play).lower()};\n'
        '}\n')

def check_config(conf,play=False):
    expected_package=firebase_sdk.RESOURCE_PACKAGE+('.play' if play else '')
    assert conf['applicationId']==expected_package, 'Paketname passt nicht zum gewählten Vertriebskanal'
    expected=35 if play else 34
    assert 30<=int(conf['minSdk'])<=int(conf['targetSdk'])==int(conf['compileSdk'])==expected
    assert 1<=int(conf['versionCode'])<=2**30
    pattern=r'\d+\.\d+\.\d+-play\.\d+' if play else r'\d+\.\d+\.\d+'
    assert re.fullmatch(pattern,conf['versionName'])

def play_manifest(source,destination,conf):
    tree=ET.parse(source)
    root=tree.getroot()
    app=root.find('application')
    root.set('package',conf['applicationId'])
    app.set(firebase_sdk.a('label'),conf['appLabel'])
    root.remove(next(p for p in root.findall('uses-permission') if p.get(firebase_sdk.a('name'))=='android.permission.REQUEST_INSTALL_PACKAGES'))
    app.remove(next(r for r in app.findall('receiver') if r.get(firebase_sdk.a('name'))=='at.foama.wien.UpdateReceiver'))
    tree.write(destination,encoding='utf-8',xml_declaration=True)
    return destination

def play_bundle(conf,temporary,base,dex,aars,aapt,keystore,alias,out):
    tools=json.loads((ROOT/'android-dependencies.json').read_text())
    entry=tools['bundletool']
    jar=ROOT/'.local/deps'/f'bundletool-all-{entry["version"]}.jar'
    if not jar.is_file() or hashlib.sha256(jar.read_bytes()).hexdigest()!=entry['sha256']:
        raise ValueError('Run scripts/bootstrap_android.py --play to prepare the verified Bundletool.')
    proto=temporary/'proto.apk'
    call(aapt,'convert','--output-format','proto','-o',proto,base)
    firebase_sdk.package_resources(proto,aars)
    module=temporary/'base.zip'
    with zipfile.ZipFile(proto) as resources,zipfile.ZipFile(module,'w',zipfile.ZIP_DEFLATED) as bundle:
        for item in resources.infolist():
            if item.is_dir():continue
            name=item.filename
            if name=='AndroidManifest.xml':name='manifest/AndroidManifest.xml'
            elif name!='resources.pb' and not name.startswith(('res/','assets/','lib/')):name='root/'+name
            bundle.writestr(name,resources.read(item))
        for path in sorted(dex.glob('classes*.dex')):bundle.write(path,'dex/'+path.name)
    tool=['java','-jar',str(jar)]
    unsigned=temporary/'unsigned.aab'
    signed=temporary/'signed.aab'
    call(*tool,'build-bundle',f'--modules={module}',f'--output={unsigned}')
    signer=['java','-m','jdk.jartool/sun.security.tools.jarsigner.Main']
    call(*signer,'-keystore',keystore,'-storetype','PKCS12','-storepass:env','FOAMA_STORE_PASSWORD',
         '-keypass:env','FOAMA_KEY_PASSWORD','-signedjar',signed,unsigned,alias)
    call(*signer,'-verify',signed)
    cert=subprocess.check_output(['keytool','-printcert','-jarfile',str(signed)],text=True)
    fingerprint=re.search(r'SHA256:\s*([A-Fa-f0-9:]+)',cert)
    identity=json.loads((ROOT/'wear/play-upload-signing.json').read_text())
    if not fingerprint or fingerprint[1].replace(':','').lower()!=identity['certificateSha256']:
        raise ValueError('Play upload certificate differs from the configured upload key.')
    call(*tool,'validate',f'--bundle={signed}')
    manifest=ET.fromstring(subprocess.check_output([*tool,'dump','manifest',f'--bundle={signed}']))
    a=firebase_sdk.a
    app=manifest.find('application')
    sdk=manifest.find('uses-sdk')
    if not (manifest.get('package')==conf['applicationId'] and identity['applicationId']==conf['applicationId']
            and app.get(a('label'))==conf['appLabel']
            and manifest.get(a('versionCode'))==str(conf['versionCode']) and manifest.get(a('versionName'))==conf['versionName']
            and sdk.get(a('minSdkVersion'))==str(conf['minSdk']) and sdk.get(a('targetSdkVersion'))==str(conf['targetSdk'])
            and any(feature.get(a('name'))=='android.hardware.type.watch' and feature.get(a('required'))=='true'
                    for feature in manifest.findall('uses-feature'))
            and any(meta.get(a('name'))=='com.google.android.wearable.standalone' and meta.get(a('value'))=='true'
                    for meta in app.findall('meta-data'))
            and not any(p.get(a('name'))=='android.permission.REQUEST_INSTALL_PACKAGES' for p in manifest.findall('uses-permission'))
            and not any(r.get(a('name'))=='at.foama.wien.UpdateReceiver' for r in app.findall('receiver'))):
        raise ValueError('Play bundle metadata or distribution permissions do not match the release configuration.')
    output=out/f'Foama-Wien-Wear-{conf["versionName"]}.aab'
    with signed.open('rb') as source,output.open('xb') as destination:shutil.copyfileobj(source,destination)
    print('Signed Play App Bundle:',output,'\nSHA-256:',hashlib.sha256(output.read_bytes()).hexdigest())

def create_key(path,alias):
    if path.exists():raise SystemExit('Signaturschlüssel existiert bereits; wird niemals überschrieben.')
    if not os.environ.get('FOAMA_STORE_PASSWORD') or not os.environ.get('FOAMA_KEY_PASSWORD'):
        raise SystemExit('FOAMA_STORE_PASSWORD und FOAMA_KEY_PASSWORD müssen als Umgebungsvariablen gesetzt sein.')
    if len(os.environ['FOAMA_STORE_PASSWORD'])<8 or len(os.environ['FOAMA_KEY_PASSWORD'])<8:
        raise SystemExit('Key- und Store-Passwort müssen mindestens acht Zeichen haben.')
    path.parent.mkdir(parents=True,exist_ok=True)
    # keytool supports environment-variable passwords using -storepass:env/-keypass:env.
    call('keytool','-genkeypair','-v','-keystore',path,'-storetype','PKCS12','-alias',alias,
         '-keyalg','RSA','-keysize','3072','-validity','9125',
         '-dname','CN=foama-wien Wear OS, OU=Independent project, O=foama-wien, C=AT',
         '-storepass:env','FOAMA_STORE_PASSWORD','-keypass:env','FOAMA_KEY_PASSWORD')
    path.chmod(0o600)
    print('Neuen Keystore UNBEDINGT getrennt vom Quellarchiv sichern:',path)

def build_config(play=False):
    conf=json.loads(DEFAULT_CONFIG.read_text())
    if play:
        settings=json.loads((ROOT/'wear/play-build-config.json').read_text())
        for field in ('applicationId','appLabel','targetSdk','compileSdk'):
            conf[field]=settings[field]
        conf['versionName']+=f'-play.{settings["revision"]}'
        conf['versionCode']+=settings['revision']
    return conf

def build(args):
    conf=build_config(args.play)
    check_config(conf,args.play)
    call(sys.executable,ROOT/'scripts/sync_branding.py')
    call(sys.executable,ROOT/'scripts/sync_wear_assets.py')
    sdk=Path(args.sdk).expanduser().resolve();site=require_sensible_url(args.base_url or os.environ.get('FOAMA_BASE_URL',''))
    tools=sdk/f'build-tools/{conf["compileSdk"]}.0.0';aapt=sdk_command(tools/'aapt2')
    android=sdk/f'platforms/android-{conf["compileSdk"]}/android.jar';zxing=Path(args.zxing).expanduser().resolve()
    for f in [android,zxing]:
        if not f.is_file():raise FileNotFoundError('Build-Abhängigkeit fehlt: '+str(f))
    locked=json.loads((ROOT/'android-dependencies.json').read_text())['zxing']['sha256']
    if not locked or hashlib.sha256(zxing.read_bytes()).hexdigest()!=locked:
        raise SystemExit('ZXing-Abhängigkeit nicht SHA-256-verifiziert. Zuerst scripts/bootstrap_android.py ausführen.')
    if not args.skip_tests:
        call('node','--test',*[str(p) for p in sorted((ROOT/'tests').glob('*.test.mjs'))],ROOT/'tests/test_core.mjs',ROOT/'tests/test_worker.mjs')
    variant='play' if args.play else 'sideload'
    default_key='foama-wien-play-upload.p12' if args.play else 'foama-wien-release.p12'
    keystore=Path(args.keystore or ROOT/'.local/private'/default_key).expanduser().resolve()
    identity=ROOT/'wear'/('play-upload-signing.json' if args.play else 'release-signing.json')
    alias=args.alias or (json.loads(identity.read_text())['alias'] if identity.exists() else 'foama-wien')
    out=Path(args.out).expanduser().resolve();out.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='foama-build-') as temp:
        t=Path(temp);compiled=t/'compiled';compiled.mkdir();gen=t/'generated';gen.mkdir()
        source=ROOT/'wear/app/src'
        res=source/'main/res';assets=source/'main/assets';source_manifest=source/'main/AndroidManifest.xml'
        if args.play:source_manifest=play_manifest(source_manifest,t/'play-manifest.xml',conf)
        firebase_jars,firebase_aars,manifest,flat=firebase_sdk.prepare(aapt,t,source_manifest,res,call)
        if not flat:raise RuntimeError('Keine AAPT2-Ressourcen kompiliert')
        base=t/'base.apk'
        resource_namespace=['--custom-package',firebase_sdk.RESOURCE_PACKAGE] if args.play else []
        call(aapt,'link','-o',base,'-I',android,'--manifest',manifest,'--java',gen,'-A',assets,
             '--min-sdk-version',str(conf['minSdk']),'--target-sdk-version',str(conf['targetSdk']),
             '--version-code',str(conf['versionCode']),'--version-name',conf['versionName'],'--auto-add-overlay',
             *resource_namespace,*[part for f in flat for part in ['-R',f]])
        firebase_sdk.resource_classes(gen,firebase_aars)
        replace_buildconfig(gen,conf,site,args.play)
        classes=t/'classes';classes.mkdir()
        java_sources=sorted((source/'main/java').rglob('*.java'))+sorted((source/variant/'java').rglob('*.java'))+sorted(gen.rglob('*.java'))
        if not java_sources:raise RuntimeError('Keine Java-Dateien')
        call(*java8_compiler(android),'-cp',os.pathsep.join([str(android),str(zxing),*map(str,firebase_jars)]),
             '-d',classes,*java_sources)
        call(sys.executable,ROOT/'scripts/test_wear.py','--apk',base,'--generated',gen,'--manifest',manifest,*(['--play'] if args.play else []))
        if args.check_only:
            print('Native compilation and Android tests passed; no APK signed.');return
        if args.create_key:
            if args.play:raise SystemExit('Restore the separate Play upload key from its private backup.')
            if identity.exists():raise SystemExit('Release identity exists. Restore the original private key; never generate a replacement.')
            create_key(keystore,alias)
        if not keystore.is_file():raise SystemExit(f'Restore the private {variant} keystore before signing.')
        if not os.getenv('FOAMA_STORE_PASSWORD') or not os.getenv('FOAMA_KEY_PASSWORD'):
            raise SystemExit('Signing requires FOAMA_STORE_PASSWORD and FOAMA_KEY_PASSWORD environment variables.')
        classjar=t/'classes.jar'
        with zipfile.ZipFile(classjar,'w',zipfile.ZIP_DEFLATED) as archive:
            for f in classes.rglob('*.class'):archive.write(f,f.relative_to(classes))
        dex=t/'dex';dex.mkdir()
        call(*firebase_sdk.d8_command(),'--min-api',str(conf['minSdk']),'--lib',android,'--output',dex,classjar,zxing,*firebase_jars)
        if args.play:
            play_bundle(conf,t,base,dex,firebase_aars,aapt,keystore,alias,out)
            return
        align=sdk_command(tools/'zipalign');signer=sdk_command(tools/'apksigner')
        unsigned=t/'unsigned.apk';shutil.copy2(base,unsigned)
        with zipfile.ZipFile(unsigned,'a',zipfile.ZIP_DEFLATED) as archive:
            for f in sorted(dex.glob('classes*.dex')):archive.write(f,f.name)
        firebase_sdk.package_resources(unsigned,firebase_aars)
        aligned=t/'aligned.apk';call(align,'-f','-p','4',unsigned,aligned)
        apk=out/f'foama-wien-{conf["versionName"]}.apk'
        call(signer,'sign','--ks',keystore,'--ks-key-alias',alias,'--ks-pass','env:FOAMA_STORE_PASSWORD',
             '--key-pass','env:FOAMA_KEY_PASSWORD','--out',apk,aligned)
        verified=subprocess.check_output([str(signer),'verify','--verbose','--print-certs',str(apk)],text=True)
        print(verified)
        certificate=re.search(r'Signer #1 certificate SHA-256 digest: ([0-9a-fA-F]+)',verified)
        if not certificate:raise SystemExit('Signing certificate digest missing')
        fingerprint=certificate.group(1).lower()
        if identity.exists():
            if json.loads(identity.read_text())['certificateSha256']!=fingerprint:
                apk.unlink();raise SystemExit('Signing identity differs from the original release')
        else:identity.write_text(json.dumps({'applicationId':conf['applicationId'],'certificateSha256':fingerprint,'alias':alias},indent=2)+'\n')
        call(align,'-c','-p','4',apk)
        badging=subprocess.check_output([str(aapt),'dump','badging',str(apk)],text=True);print(badging)
        for expected in ["name='"+conf['applicationId']+"'","versionCode='"+str(conf['versionCode'])+"'","versionName='"+conf['versionName']+"'","targetSdkVersion:'34'","android.hardware.type.watch"]:
            if expected not in badging:raise SystemExit('APK metadata assertion failed: '+expected)
        digest=hashlib.sha256(apk.read_bytes()).hexdigest()
        release={'wearVersion':conf['versionName'],'wearVersionCode':conf['versionCode'],'wearPackage':conf['applicationId'],
                 'wearApkUrl':f'releases/{apk.name}','wearApkBytes':apk.stat().st_size,'wearApkSha256':digest,
                 'minSdk':conf['minSdk'],'wearReleaseNotes':conf.get('releaseNotes',[])[:4]}
        (out/'update.json').write_text(json.dumps(release,indent=2,ensure_ascii=False)+'\n')
        (out/'release.properties').write_text('\n'.join(f'{k}={v}' for k,v in release.items())+'\n')
        print('\n*** APK signiert und verifiziert:',apk,'\nSHA-256:',digest)
        print('Nur nach erfolgreichem Test APK und update.json gemeinsam unter HTTPS veröffentlichen.')

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--sdk',default=str(ROOT/'.local/android-sdk'))
    ap.add_argument('--zxing',default=str(ROOT/'.local/deps/zxing-core-3.5.3.jar'))
    ap.add_argument('--base-url',help='Öffentliche PWA-HTTPS-Adresse (z.B. https://foama-wien.example.invalid als Platzhalter NICHT gültig)')
    ap.add_argument('--keystore')
    ap.add_argument('--alias')
    ap.add_argument('--play',action='store_true',help='Build a Google Play App Bundle with the separate upload key')
    ap.add_argument('--create-key',action='store_true',help='Nur bei Erstveröffentlichung: neuen, separaten Key erzeugen')
    ap.add_argument('--skip-tests',action='store_true')
    ap.add_argument('--check-only',action='store_true',help='Compile and run native Android tests without signing')
    ap.add_argument('--out',default=str(ROOT/'dist'))
    args=ap.parse_args()
    try:build(args)
    except (FileNotFoundError,ValueError,subprocess.CalledProcessError) as e:
        raise SystemExit(f'Build nicht abgeschlossen: {e}')
if __name__=='__main__':main()
