// 아이폰 전용 기능을 부르는 한 곳: window.IOSNative (아이폰 앱에서만 만들어요)
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Browser } from '@capacitor/browser';
import { makeNative, makeWidget } from './native-core.js';

if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios') {
  window.IOSNative = makeNative({ fs: Filesystem, share: Share, browser: Browser });
  window.IOSNative.widget = makeWidget(registerPlugin('HomeWidget'));
}
