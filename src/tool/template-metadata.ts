const DEFAULT_DEV_URL = 'http://localhost:3000';

export const templateBaseVersion = '1.4.0';

export const templateMetadata = {
  htmlLang: 'en',
  locale: 'en_US',
  appName: 'CSV JSON Converter',
  shortName: 'CSV JSON',
  appDescription:
    'Convert between CSV and JSON entirely in your browser, with live output, automatic delimiter detection, quoted-field handling and shareable URL state.',
  iconPath: '/icon.svg',
};

export function getPublicSiteUrl(): string {
  return process.env.NEXT_PUBLIC_URL || DEFAULT_DEV_URL;
}
