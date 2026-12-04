import { useCallback, useEffect, useState } from 'react'

export type Lang = 'en' | 'tr'
export const LANGS: Lang[] = ['en', 'tr']

const en = {
  subtitle: 'HC-SR04 + 28BYJ-48 · draws angle,distance lines live',
  connection: 'Connection',
  source: 'Source',
  sourceSerial: 'USB Serial',
  sourceSerialUnsupported: 'USB Serial (not supported)',
  sourceMock: 'Simulation',
  sourceReplay: 'Recording',
  baud: 'Baud',
  speed: 'Speed',
  loop: 'Loop',
  play: 'Play',
  record: 'Record',
  stopRecording: 'Stop & save',
  loadRecording: 'Load recording…',
  noRecording: 'No recording loaded. Record a session, or load a .json file.',
  loadError: 'This file is not a radar-web recording.',
  lines: 'lines',
  progress: 'Playback progress',
  connect: 'Connect to board',
  startSim: 'Start simulation',
  stop: 'Stop',
  clear: 'Clear',
  noSerial: 'This browser has no Web Serial. Use Chrome or Edge to connect to the board; simulation works everywhere.',
  reading: 'Reading',
  angle: 'Angle',
  distance: 'Distance',
  rate: 'Rate',
  perSecond: '/s',
  invalid: 'Invalid',
  view: 'View',
  range: 'Range',
  trail: 'Trail',
  seconds: 's',
  copyScan: 'Copy LaserScan JSON',
  copied: 'Copied',
  serialOutput: 'Serial output',
  noData: 'No data yet.',
  radarLabel: 'Radar display',
  language: 'Language',
  statusIdle: 'Not connected',
  statusConnecting: 'Connecting…',
  statusRunning: 'Live',
  errUnsupported: 'This browser does not support Web Serial. Use Chrome or Edge.',
  errPortBusy: 'The port is already open. Close the Arduino IDE Serial Monitor.',
  errUnplugged: 'The board was unplugged.',
  errUnknown: 'Connection error',
}

export type MessageKey = keyof typeof en

const tr: Record<MessageKey, string> = {
  subtitle: 'HC-SR04 + 28BYJ-48 · açı,mesafe satırlarını canlı çizer',
  connection: 'Bağlantı',
  source: 'Kaynak',
  sourceSerial: 'USB Serial',
  sourceSerialUnsupported: 'USB Serial (desteklenmiyor)',
  sourceMock: 'Simülasyon',
  sourceReplay: 'Kayıt',
  baud: 'Baud',
  speed: 'Hız',
  loop: 'Döngü',
  play: 'Oynat',
  record: 'Kaydet',
  stopRecording: 'Durdur ve indir',
  loadRecording: 'Kayıt yükle…',
  noRecording: 'Yüklü kayıt yok. Bir oturumu kaydet ya da .json dosyası yükle.',
  loadError: 'Bu dosya bir radar-web kaydı değil.',
  lines: 'satır',
  progress: 'Oynatma ilerlemesi',
  connect: 'Karta bağlan',
  startSim: 'Simülasyonu başlat',
  stop: 'Durdur',
  clear: 'Temizle',
  noSerial: 'Bu tarayıcıda Web Serial yok. Karta bağlanmak için Chrome veya Edge kullan; simülasyon her yerde çalışır.',
  reading: 'Okuma',
  angle: 'Açı',
  distance: 'Mesafe',
  rate: 'Hız',
  perSecond: '/sn',
  invalid: 'Geçersiz',
  view: 'Görünüm',
  range: 'Menzil',
  trail: 'İz süresi',
  seconds: 'sn',
  copyScan: 'LaserScan JSON kopyala',
  copied: 'Kopyalandı',
  serialOutput: 'Seri çıktı',
  noData: 'Henüz veri yok.',
  radarLabel: 'Radar görüntüsü',
  language: 'Dil',
  statusIdle: 'Bağlı değil',
  statusConnecting: 'Bağlanıyor…',
  statusRunning: 'Canlı',
  errUnsupported: 'Bu tarayıcı Web Serial desteklemiyor. Chrome veya Edge kullan.',
  errPortBusy: 'Port zaten açık. Arduino IDE Serial Monitor açıksa kapat.',
  errUnplugged: 'Kart çıkarıldı.',
  errUnknown: 'Bağlantı hatası',
}

export const messages: Record<Lang, Record<MessageKey, string>> = { en, tr }

const STORAGE_KEY = 'radar-web.lang'

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'en' || saved === 'tr') return saved
  } catch {
    /* storage unavailable */
  }
  return navigator.language?.toLowerCase().startsWith('tr') ? 'tr' : 'en'
}

/** Current language (saved per browser, defaults to the browser's language) and a translate function. */
export function useLang() {
  const [lang, setLang] = useState<Lang>(initialLang)

  useEffect(() => {
    document.documentElement.lang = lang
    try {
      localStorage.setItem(STORAGE_KEY, lang)
    } catch {
      /* storage unavailable */
    }
  }, [lang])

  const t = useCallback((key: MessageKey) => messages[lang][key], [lang])
  return { lang, setLang, t }
}
