# QueueLess

Install [Expo Go for SDK 58](https://expo.dev/go) and connect your phone and computer to the same Wi-Fi.

## Start the app

Open PowerShell in the **Queless** folder. If you’re setting up a fresh copy, install Node.js and run `npm install` first.

```powershell
.\run.cmd app
```

This starts Expo and the API. Keep the terminal open while using the app. On macOS or Linux, use `npm run app`.

## Open on your phone

- **Android.** Open Expo Go, tap **Scan QR code**, and scan the QR code in the terminal.
- **iPhone or iPad.** Sign in to Expo Go and the computer with the same Expo account. In a second PowerShell terminal in the Queless folder, run `.\run.cmd expo:login` and finish signing in in your browser. Run `.\run.cmd expo:whoami` to check the account. Then scan the terminal QR code with the **Camera** app and tap the banner to open QueueLess. On macOS or Linux, use `npm run expo:login` and `npm run expo:whoami`. [Expo sign-in help](https://docs.expo.dev/troubleshooting/expo-go-sign-in-required/)
