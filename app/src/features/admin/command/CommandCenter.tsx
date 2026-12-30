import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage } from '@/features/admin/api';
import { fmtCoins, fmtNumber } from '@/features/admin/format';
import { loadCommandRails } from './api';
import { ActiveCallsStrip } from './ActiveCallsStrip';
import { RecentPurchasesStrip } from './RecentPurchasesStrip';
import {
  hydrateCommandRails,
  peekCommandRails,
  prefetchRailAvatars,
  storeCommandRails,
} from './railCache';
import { AvatarRail } from './AvatarRail';
import type { CommandRails, Rail, RailItem } from './types';

/**
 * Komuta Merkezi: yöneticinin admin'e girdiğinde ilk gördüğü, sonuca odaklı
 * ekran. Üstte anlık sayılar, altında yana kaydırmalı avatar rayları.
 *
 * Kişi araması artık admin ana ekranının en üstündeki tek kutuda
 * (`features/admin/quick/AdminQuickPanel`); burada ikinci bir arama kutusu yok.
 */

/** Ray kartına dokununca gidilecek adres. */
function railTarget(rail: Rail, item: RailItem): Href | null {
  if (rail.key === 'countries') {
    return item.country_code ? (`/admin/country/${item.country_code}` as Href) : null;
  }
  if (!item.user_id) return null;
  const focus =
    rail.key === 'support' && item.ticket_id
      ? `?focus=ticket&ticket=${item.ticket_id}`
      : rail.key === 'complaints' && item.report_id
        ? `?focus=report&report=${item.report_id}`
        : rail.key === 'spenders' || rail.key === 'top_earners' || rail.key === 'instant_earners'
          ? '?focus=money'
          : rail.key === 'deleted'
            ? '?focus=archive'
            : '';
  return `/admin/person/${item.user_id}${focus}` as Href;
}

/**
 * Rayın "Tümü" bağlantısı: ilgili tam liste ekranı. Yetki yoksa bağlantı
 * gösterilmez; yönetici boş bir hata ekranıyla karşılaşmaz.
 */
function railListTarget(rail: Rail, has: (permission: string) => boolean): Href | null {
  switch (rail.key) {
    case 'problem':
    case 'suspects':
      return '/admin/problems';
    case 'support':
      return '/destek';
    case 'complaints':
      return '/admin/moderation';
    case 'deleted':
      return '/admin/problems?tab=deleted';
    case 'new_signups':
    case 'active_now':
      return '/admin/users';
    case 'spenders':
      return has('finance.center.view') ? '/admin/finance-center?section=spending' : null;
    case 'top_earners':
    case 'instant_earners':
      return has('finance.view') ? '/admin/earnings' : null;
    default:
      return null;
  }
}

function SummaryTile({
  label,
  value,
  hint,
  icon,
  tone,
  onPress,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  tone?: 'danger' | 'accent' | 'success';
  onPress?: () => void;
}) {
  const color =
    tone === 'danger' ? colors.danger : tone === 'accent' ? colors.accent : tone === 'success' ? colors.success : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          minWidth: 104,
          borderRadius: radius.lg,
          backgroundColor: colors.surface,
          padding: spacing.md,
          gap: 3,
        },
        pressed ? { opacity: 0.75 } : null,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Ionicons name={icon} size={14} color={color} />
        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <AppText variant="title" color={color} numberOfLines={1}>
        {value}
      </AppText>
      {hint ? (
        <AppText variant="small" color={colors.muted} numberOfLines={1}>
          {hint}
        </AppText>
      ) : null}
    </Pressable>
  );
}


const ACTIVE_MINUTES = 30;

/**
 * İlk açılışta ağ yanıtı gelene kadar gösterilen iskelet raylar. Başlıklar
 * sunucunun ilk sıradaki raylarıyla aynıdır ki kartlar gelince sayfa zıplamasın.
 */
const PLACEHOLDER_RAILS: Rail[] = [
  { key: 'active_now', title: 'Şu anda aktif', items: [] },
  { key: 'problem', title: 'Banlanması gerekenler', items: [] },
  { key: 'support', title: 'Destek bekleyenler', items: [] },
  { key: 'spenders', title: 'Harcama yapanlar', items: [] },
  { key: 'top_earners', title: 'En çok kazananlar', items: [] },
];

export function CommandCenter() {
  const router = useRouter();
  const { has } = useAdmin();
  // Cache-first: önce bellekteki son snapshot (varsa) çizilir, ağ arkada tazeler.
  const [snapshot, setSnapshot] = useState<CommandRails | null>(() => peekCommandRails());
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const firstFocus = useRef(true);

  /**
   * Son bilinen raylar ekranda kalırken sessizce tazeler. Eski kopya varken
   * hata yalnızca üstteki şeritte görünür; ekran boşalmaz.
   */
  const refresh = useCallback(() => {
    const id = requestId.current + 1;
    requestId.current = id;
    loadCommandRails(ACTIVE_MINUTES).then(
      (value) => {
        if (requestId.current !== id) return;
        storeCommandRails(value);
        prefetchRailAvatars(value);
        setSnapshot(value);
        setError(null);
      },
      (caught) => {
        if (requestId.current !== id) return;
        setError(adminErrorMessage(caught));
      }
    );
  }, []);

  useEffect(() => {
    // Disk önbelleği (AsyncStorage) taze yanıttan önce çizimi mümkün kılar.
    if (peekCommandRails() === null) {
      void hydrateCommandRails().then((stored) => {
        if (!stored) return;
        prefetchRailAvatars(stored);
        setSnapshot((current) => current ?? stored);
      });
    }
    refresh();
    return () => {
      requestId.current += 1;
    };
  }, [refresh]);

  // Başka ekrandan dönüldüğünde veriler sessizce tazelenir (ilk odak yukarıda).
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return undefined;
      }
      refresh();
      return undefined;
    }, [refresh])
  );

  const summary = snapshot?.summary;
  const rails = snapshot?.rails ?? [];

  return (
    <View style={{ gap: spacing.md }}>
      <ActiveCallsStrip />
      <RecentPurchasesStrip />
      {error ? (
        <Pressable
          accessibilityRole="button"
          onPress={refresh}
          style={{ backgroundColor: colors.dangerSoft, borderRadius: radius.lg, padding: spacing.md }}
        >
          <AppText variant="caption" color={colors.danger}>
            Liste yenilenemedi: {error} — dokununca tekrar denenir.
          </AppText>
        </Pressable>
      ) : null}

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          <SummaryTile
            label="Şu an aktif"
            value={fmtNumber(summary?.active_now)}
            hint="Son 30 dakika"
            icon="radio-outline"
            tone="success"
          />
          <SummaryTile
            label="Bugünkü kayıt"
            value={fmtNumber(summary?.signups_today)}
            hint={`Toplam ${fmtNumber(summary?.total_users)}`}
            icon="person-add-outline"
            tone="accent"
            onPress={() => router.push('/admin/users' as Href)}
          />
          <SummaryTile
            label="Sorunlu hesap"
            value={fmtNumber(summary?.problem_accounts)}
            hint={`${fmtNumber(summary?.open_cases)} şüpheli küme`}
            icon="alert-circle-outline"
            tone="danger"
            onPress={() => router.push('/admin/problems' as Href)}
          />
          <SummaryTile
            label="Bekleyen destek"
            value={fmtNumber(summary?.open_tickets)}
            hint={`${fmtNumber(summary?.open_reports)} şikâyet`}
            icon="help-buoy-outline"
            onPress={() => router.push('/destek' as Href)}
          />
          <SummaryTile
            label="Bugünkü harcama"
            value={fmtCoins(summary?.spend_today_coins)}
            hint={`Kazanç ${fmtCoins(summary?.earn_today_coins)}`}
            icon="wallet-outline"
          />
          <SummaryTile
            label="Hesabını silen"
            value={fmtNumber(summary?.deleted_total)}
            hint="Arşiv açık"
            icon="person-remove-outline"
            onPress={() => router.push('/admin/problems?tab=deleted' as Href)}
          />
        </ScrollView>
      </View>

      {snapshot
        ? rails.map((rail) => {
            const listTarget = railListTarget(rail, has);
            return (
              <AvatarRail
                key={rail.key}
                rail={rail}
                emptyText={
                  rail.key === 'active_now'
                    ? 'Şu anda uygulamada görünen aktif kullanıcı yok.'
                    : rail.key === 'problem'
                      ? 'Sorunlu hesap görünmüyor. Yeni kayıtlar otomatik izlenir.'
                      : 'Bu listede şu an kimse yok.'
                }
                onSeeAll={listTarget ? () => router.push(listTarget) : undefined}
                onPressItem={(item) => {
                  const target = railTarget(rail, item);
                  if (target) router.push(target);
                }}
              />
            );
          })
        : PLACEHOLDER_RAILS.map((rail) => (
            <AvatarRail
              key={`placeholder-${rail.key}`}
              rail={rail}
              loading
              onPressItem={() => undefined}
            />
          ))}
    </View>
  );
}
