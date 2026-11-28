meat-shop-app/
? ios/                  ← Swift WKWebView host (mirrors Android host): native Urdu speech, print, mic settings
  ? GulzarMuttonShop/
    ? WebApp/          ← copy of app/index.html, cloud.js, config.js, vendor/* (bundles the web app)
    AppDelegate.swift
    ViewController.swift   (bridge: startVoice/stopVoice/toast/printPage + SFSpeechRecognizer)
    Info.plist             (microphone + speech recognition usage descriptions)
? Capp/                  ← alternate: Capacitor scaffold (npx create-capacitor-app) — no Linux build, but generates the iOS project files
  ?
docs/
  ios-conversion.md    ← how to open in Xcode, run on device, sign, and ship TestFlight
