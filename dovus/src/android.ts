import { App } from '@capacitor/app';

/** `goBack` geri gidecek yer bulamazsa uygulama kapanır. */
export function onBackButton(goBack: () => boolean): void {
  void App.addListener('backButton', () => {
    if (!goBack()) void App.exitApp();
  });
}
