# Сохтани барномаи Android ва iOS барои YouTime (Capacitor)

Пас аз пайваст кардани лоиҳа ба **GitHub**, шумо метавонед **YouTime**-ро ба барномаи ҳақиқии Android (`.apk` / `.aab`) ва iOS табдил диҳед:

```bash
git clone <суроғаи-репозиторийи-GitHub-и-шумо>
cd <номи-папка>
npm install
npm run build

# Насби Capacitor
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npx cap add android
npx cap add ios
npx cap sync
```

## Кушодан дар Android Studio (барои APK / Google Play)
```bash
npx cap open android
```
Сипас дар Android Studio: **Build → Generate Signed Bundle / APK**.

## Эзоҳ
- Конфигуратсияи `capacitor.config.json` аллакай ба `https://youtimebestclips.ai.studio` равона шудааст, то ҳамаи API-ҳо ва базаи маълумот бе мушкилӣ кор кунанд.
- Нишонаи расмии YouTime дар `public/icons/icon-512.png` ва `public/icons/apple-touch-icon.png` ҷойгир аст.
- Агар хоҳед ройгон бе Android Studio APK созед, пас аз **Republish** ба `https://www.pwabuilder.com` рафта суроғаи `https://youtimebestclips.ai.studio`-ро ворид кунед.
