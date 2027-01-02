/**
 * Admin panelindeki SEKMEYİ tabanlı ekranların tek kaydı.
 *
 * Amaç: bir özelliği (`finance.center.view` gibi) verip sekmeyi ayıramama
 * durumunu bitirmek. Her sekmeyi kendi izin anahtarıyla (`<screenId>.tab.<key>`)
 * temsil eder; sekmeyi kapatmak = o anahtarı `admin_member_permission_denials`
 * tablosuna yazmaktır (rol/kişi iznine rağmen görünmez).
 *
 * `master` alanı sunucu tarafındaki devralmanın evidir: sekme izli, ana
 * özellik izliyse ve sekme özelinde yasak yoksa açıktır. Satırların
 * `master_permission` değeriyle birebir aynı olmalı (20270711000000 göçü).
 *
 * `agencies` ekranı kendi sekme izinlerini zaten taşır (`agencies.finance` vb.)
 * ve `permissions.tsx` editöründe NORMAL izin hapları arasında görünür; bu
 * kayda dahil değildir.
 */

export interface AdminScreenTab {
  key: string;
  label: string;
}

export interface AdminTabScreenDef {
  /** İzin anahtarı öneki: `<screenId>.tab.<key>`. */
  screenId: string;
  /** Editördeki bölüm başlığı. */
  title: string;
  /** Sekmenin devraldığı ana özellik izni. */
  master: string;
  tabs: readonly AdminScreenTab[];
}

export const ADMIN_TAB_SCREENS: readonly AdminTabScreenDef[] = [
  {
    screenId: 'finance_center',
    title: 'Finansal Kontrol Merkezi',
    master: 'finance.center.view',
    tabs: [
      { key: 'overview', label: 'Genel Bakış' },
      { key: 'live', label: 'Canlı' },
      { key: 'income', label: 'Gelir Analizi' },
      { key: 'users', label: 'Kullanıcı' },
      { key: 'calls', label: 'Görüşme' },
      { key: 'purchases', label: 'Satın Alma' },
      { key: 'spending', label: 'Harcama' },
      { key: 'agencies', label: 'Ajans' },
      { key: 'payments', label: 'Ödeme' },
      { key: 'ledger', label: 'Coin Defteri' },
      { key: 'reports', label: 'Raporlar' },
      { key: 'audit', label: 'Denetim' },
    ],
  },
  {
    screenId: 'user_detail',
    title: 'Kullanıcı Detayı',
    master: 'users.view',
    tabs: [
      { key: 'overview', label: 'Genel Bakış' },
      { key: 'levels', label: 'Seviye ve Çerçeve' },
      { key: 'finance', label: 'Finans' },
      { key: 'transactions', label: 'İşlemler' },
      { key: 'info', label: 'Bilgi Talepleri' },
      { key: 'calls', label: 'Görüşmeler' },
      { key: 'posts', label: 'Gönderiler' },
      { key: 'friends', label: 'Arkadaşlar' },
      { key: 'security', label: 'Güvenlik' },
      { key: 'audit', label: 'Admin Geçmişi' },
    ],
  },
  {
    screenId: 'admin_audit',
    title: 'Denetim Kayıtları',
    master: 'audit.view',
    tabs: [
      { key: 'admin', label: 'Yönetici İşlemleri' },
      { key: 'finance', label: 'Finans Hareketleri' },
    ],
  },
  {
    screenId: 'auto_bans',
    title: 'Otomatik Banlar',
    master: 'users.view',
    tabs: [
      { key: 'call', label: 'Yayıncı Banları' },
      { key: 'device', label: 'Cihaz Banları' },
    ],
  },
  {
    screenId: 'admin_chats',
    title: 'Sohbet Denetimi',
    master: 'chats.view',
    tabs: [
      { key: 'all', label: 'Tümü' },
      { key: 'image', label: 'Resimli' },
      { key: 'video', label: 'Videolu' },
    ],
  },
  {
    screenId: 'coins',
    title: 'Coin Yönetimi',
    master: 'coin_packages.view',
    tabs: [
      { key: 'packages', label: 'Paketler' },
      { key: 'promo', label: 'Promosyon Coin' },
      { key: 'ledger', label: 'Coin İşlemleri' },
    ],
  },
  {
    screenId: 'feed',
    title: 'Akış Yönetimi',
    master: 'feed.view',
    tabs: [
      { key: 'overview', label: 'Genel' },
      { key: 'posts', label: 'Gönderiler' },
      { key: 'reports', label: 'Şikâyetler' },
    ],
  },
  {
    screenId: 'finance',
    title: 'Finans / Çekimler',
    master: 'finance.view',
    tabs: [
      { key: 'withdrawals', label: 'Çekimler' },
      { key: 'overview', label: 'Genel' },
      { key: 'manual', label: 'Manuel Ödeme' },
      { key: 'bank', label: 'Banka Bilgisi Verenler' },
      { key: 'payments', label: 'Ödemeler' },
    ],
  },
  {
    screenId: 'invite',
    title: 'Davet Sistemi',
    master: 'invite.view',
    tabs: [
      { key: 'overview', label: 'Özet' },
      { key: 'referrals', label: 'Davetler' },
      { key: 'rewards', label: 'Ödüller' },
      { key: 'campaign', label: 'Kampanya' },
    ],
  },
  {
    screenId: 'levels',
    title: 'Seviye ve Çerçeveler',
    master: 'frames.view',
    tabs: [
      { key: 'distribution', label: 'Dağılım' },
      { key: 'levels', label: 'Seviyeler' },
      { key: 'broadcaster', label: 'Yayıncı' },
      { key: 'frames', label: 'Çerçeveler' },
    ],
  },
  {
    screenId: 'moderation',
    title: 'Moderasyon',
    master: 'reports.view',
    tabs: [
      { key: 'reports', label: 'Şikâyetler' },
      { key: 'kyc', label: 'KYC' },
    ],
  },
  {
    screenId: 'platform_invites',
    title: 'Platform Davetleri',
    master: 'chats.view',
    tabs: [
      { key: 'all', label: 'Tümü' },
      { key: 'message', label: 'Mesajlar' },
      { key: 'call', label: 'Arama İçi' },
    ],
  },
  {
    screenId: 'problems',
    title: 'Sorunlar / Şüpheli Hesaplar',
    master: 'users.view',
    tabs: [
      { key: 'open', label: 'Bekleyen' },
      { key: 'reviewing', label: 'İzlenen' },
      { key: 'cases', label: 'Şüpheli Kümeler' },
      { key: 'deleted', label: 'Hesabını Silenler' },
      { key: 'all', label: 'Tümü' },
    ],
  },
  {
    screenId: 'admin_settings',
    title: 'Platform Ayarları',
    master: 'settings.view',
    tabs: [
      { key: 'general', label: 'Platform' },
      { key: 'finance', label: 'Finans Ayarları' },
    ],
  },
  {
    screenId: 'star',
    title: 'Yıldız Yarışmaları',
    master: 'star.view',
    tabs: [
      { key: 'overview', label: 'Genel' },
      { key: 'contests', label: 'Yarışmalar' },
      { key: 'moderation', label: 'Bütünlük' },
    ],
  },
  {
    screenId: 'vip',
    title: 'VIP Yönetimi',
    master: 'vip.view',
    tabs: [
      { key: 'overview', label: 'Genel Bakış' },
      { key: 'users', label: 'VIP Kullanıcıları' },
      { key: 'products', label: 'Ürün Ayarları' },
      { key: 'entitlements', label: 'Ayrıcalıklar' },
      { key: 'visibility', label: 'Görünürlük' },
      { key: 'report', label: 'Raporlama' },
    ],
  },
  {
    screenId: 'wallet_coins',
    title: 'Cüzdan Coin Detayı',
    master: 'users.view',
    tabs: [
      { key: 'ozet', label: 'Özet' },
      { key: 'hareketler', label: 'Hareketler' },
      { key: 'kazanclar', label: 'Kazançlar' },
      { key: 'gorusmeler', label: 'Görüşmeler' },
      { key: 'hediyeler', label: 'Hediyeler' },
      { key: 'cekimler', label: 'Çekimler' },
    ],
  },
] as const;

/** `<screenId>.tab.<key>` izin anahtarını üretir. */
export function adminTabPermission(screenId: string, tabKey: string): string {
  return `${screenId}.tab.${tabKey}`;
}
