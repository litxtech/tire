import { useCallback, useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminPermissionCatalog,
  adminRpc,
  type AdminCandidate,
  type AdminMemberLite,
  type AdminPermissionCatalogRow,
  type Paged,
} from '@/features/admin/api';
import { fmtDateTime } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { ADMIN_ROLES, adminRole } from '@/features/admin/labels';
import { PERMISSION_GROUPS, PERMISSION_LABELS } from '@/features/admin/permissions';
import { ADMIN_TAB_SCREENS, adminTabPermission } from '@/features/admin/tabRegistry';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SearchField,
  SectionCard,
  StatusBadge,
} from '@/features/admin/ui';

interface MemberForm {
  user_id: string;
  username: string;
  role: string;
  active: boolean;
  display_name: string;
  /** Yalnız kişisel atanan izinler; rolün verdikleri burada tutulmaz. */
  personal: string[];
  /** Üyeliğindeki rolün varsayılan izinleri (salt okunur taban). */
  roleSet: string[];
  /** Açıkça geri alınan anahtarlar: özellik izinleri + `<ekran>.tab.<sekme>`. */
  denied: string[];
}

/** Kişisel + rol kümesinden yoksun bırakma düşülmüş etkin izin kümesi. */
function isGranted(form: MemberForm, permission: string): boolean {
  if (form.denied.includes(permission)) return false;
  return form.roleSet.includes(permission) || form.personal.includes(permission);
}

function togglePermission(form: MemberForm, permission: string): MemberForm {
  if (isGranted(form, permission)) {
    // Kapat: kişisel izni sil; rol veriyorsa yerine yasak satırı bırak.
    return {
      ...form,
      personal: form.personal.filter((item) => item !== permission),
      denied: form.roleSet.includes(permission) ? [...form.denied, permission] : form.denied,
    };
  }
  // Aç: yasağı kaldır; rol vermiyorsa kişisel izne ekle.
  return {
    ...form,
    denied: form.denied.filter((item) => item !== permission),
    personal: form.roleSet.includes(permission) || form.personal.includes(permission)
      ? form.personal
      : [...form.personal, permission],
  };
}

function toggleTabDenial(form: MemberForm, key: string): MemberForm {
  return {
    ...form,
    denied: form.denied.includes(key) ? form.denied.filter((item) => item !== key) : [...form.denied, key],
  };
}

export default function AdminPermissionsScreen() {
  const { has } = useAdmin();
  const { user } = useAuth();
  const [offset, setOffset] = useState(0);
  const [candidateSearch, setCandidateSearch] = useState('');
  const [form, setForm] = useState<MemberForm | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<AdminMemberLite | null>(null);
  const [catalog, setCatalog] = useState<AdminPermissionCatalogRow[]>([]);
  const debounced = useDebouncedValue(candidateSearch);

  // Katalog, grup listesinde olmayan izinleri (agencies.*, vip.* …) de
  // seçilebilir kılar; `.tab.` anahtarları sekme şeridinde temsil edilir.
  useEffect(() => {
    if (!has('admins.manage')) return;
    let live = true;
    adminPermissionCatalog()
      .then((rows) => {
        if (live) setCatalog(rows);
      })
      .catch(() => {
        /* katalog yüklenemezse mevcut grup listesiyle devam edilir */
      });
    return () => {
      live = false;
    };
  }, [has]);

  const members = useAdminQuery(
    useCallback(() => adminRpc<Paged<AdminMemberLite>>('admin_list_members', { p_limit: 50, p_offset: offset }), [offset])
  );
  const candidates = useAdminQuery(
    useCallback(
      () => adminRpc<AdminCandidate[]>('admin_list_admin_candidates', { p_search: debounced || null, p_limit: 10 }),
      [debounced]
    )
  );

  const canManage = has('admins.manage');

  const openNew = (candidate: AdminCandidate) => {
    setError(null);
    setReason('');
    setCandidateSearch('');
    setForm({
      user_id: candidate.id,
      username: candidate.username,
      role: 'support',
      active: true,
      display_name: '',
      personal: [],
      roleSet: [],
      denied: [],
    });
  };

  const save = async () => {
    if (!form) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_upsert_admin_member', {
        p_user_id: form.user_id,
        p_role: form.role,
        p_active: form.active,
        // Gate code replaced TOTP, so aal2 is unreachable; an omitted value used to
        // default to true and locked the admin out of every admin RPC (20270228560000).
        p_mfa_required: false,
        p_display_name: form.display_name.trim() || null,
        p_permissions: form.personal,
        p_denied: form.denied,
        p_reason: reason.trim(),
      });
      setBusy(false);
      setForm(null);
      setReason('');
      members.reload();
      candidates.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const deactivate = async () => {
    if (!deactivateTarget) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_deactivate_admin_member', { p_user_id: deactivateTarget.user_id, p_reason: reason.trim() });
      setBusy(false);
      setDeactivateTarget(null);
      setReason('');
      members.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!canManage) return <InfoBanner>Yönetici yönetimi için yetki gerekir.</InfoBanner>;

  return (
    <AdminPage>
      <AdminHeader title="Admin Yetkileri" subtitle="Yönetici rolleri ve kişisel izinler" />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
        <InfoBanner>
          Roller varsayılan izinlerle gelir; kişiye ek izin verilebilir ya da rolün verdiği bir özellik/sekmeyi tek tek
          geri alınabilir. Son aktif süper yönetici kaldırılamaz.
        </InfoBanner>

        <AppText variant="heading">Yönetici ekle</AppText>
        <SearchField value={candidateSearch} onChangeText={setCandidateSearch} placeholder="Kullanıcı adı veya e-posta" />
        {debounced.trim().length >= 2 ? (
          candidates.loading && !candidates.data ? (
            <LoadingBlock />
          ) : candidates.data && candidates.data.length > 0 ? (
            candidates.data.map((candidate) => (
              <SectionCard
                key={candidate.id}
                title={`@${candidate.username}`}
                subtitle={`${candidate.email} · ${candidate.country_code ?? '—'}`}
                right={<ActionPill label="Yönetici yap" icon="person-add" onPress={() => openNew(candidate)} />}
              />
            ))
          ) : (
            <EmptyBlock title="Aday bulunamadı" hint="Kullanıcı adı veya e-posta ile arayın." />
          )
        ) : null}

        <AppText variant="heading" style={{ marginTop: spacing.md }}>Yönetici hesapları</AppText>
        {members.loading && !members.data ? <LoadingBlock /> : null}
        {members.error && !members.data ? <ErrorBlock message={members.error} onRetry={members.reload} /> : null}
        {members.data?.rows.map((member, index) => {
          const meta = adminRole(member.role);
          const isSelf = member.user_id === user?.id;
          return (
            <SectionCard
              key={`${member.user_id}-${index}`}
              title={`@${member.username}${isSelf ? ' (siz)' : ''}`}
              subtitle={`${member.email} · atandı ${fmtDateTime(member.created_at)}`}
              right={<StatusBadge label={member.active ? meta.label : `${meta.label} (pasif)`} tone={member.active ? meta.tone : 'neutral'} />}
            >
              <AppText variant="small" color={colors.textSecondary}>
                {member.display_name ?? '—'} · {member.permissions.length} izin
                {member.denied && member.denied.length > 0 ? ` · ${member.denied.length} kısıtlama` : ''}
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill
                  label="Düzenle"
                  icon="create"
                  onPress={() => {
                    setError(null);
                    setReason('');
                    setForm({
                      user_id: member.user_id,
                      username: member.username,
                      role: member.role,
                      active: member.active,
                      display_name: member.display_name ?? '',
                      personal: member.member_permissions ?? [],
                      roleSet: member.role_permissions ?? [],
                      denied: member.denied ?? [],
                    });
                  }}
                />
                {member.active && !isSelf ? (
                  <ActionPill
                    label="Pasifleştir"
                    icon="person-remove"
                    tone="danger"
                    onPress={() => {
                      setError(null);
                      setReason('');
                      setDeactivateTarget(member);
                    }}
                  />
                ) : null}
              </View>
            </SectionCard>
          );
        })}
        {members.data ? <Pager total={members.data.total} limit={members.data.limit} offset={members.data.offset} onChange={setOffset} /> : null}
      </ScrollView>

      <ReasonSheet
        visible={form !== null}
        title={form ? `Yönetici: @${form.username}` : ''}
        description="Rol değişikliği bir sonraki oturum doğrulamasında etkili olur."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaydet"
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setForm(null);
            setReason('');
          }
        }}
        onConfirm={save}
      >
        {form ? (
          <>
            <AppText variant="caption" color={colors.textSecondary}>Rol</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {ADMIN_ROLES.map((role) => (
                <ActionPill
                  key={role}
                  label={adminRole(role).label}
                  tone={form.role === role ? 'accent' : 'neutral'}
                  onPress={() => setForm({ ...form, role })}
                />
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <ActionPill label={form.active ? 'Aktif ✓' : 'Aktif yap'} onPress={() => setForm({ ...form, active: true })} />
              <ActionPill label={form.active ? 'Pasif yap' : 'Pasif ✓'} tone={form.active ? 'danger' : 'neutral'} onPress={() => setForm({ ...form, active: false })} />
            </View>
            <AppText variant="caption" color={colors.textSecondary}>Görünen ad</AppText>
            <TextInput
              value={form.display_name}
              onChangeText={(value) => setForm({ ...form, display_name: value })}
              placeholder="İsteğe bağlı"
              placeholderTextColor={colors.muted}
              style={{
                height: 46,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                paddingHorizontal: spacing.md,
                color: colors.text,
                fontSize: 15,
              }}
            />
            <AppText variant="caption" color={colors.textSecondary}>
              Özellik izinleri — kapalı olanlar bu kişiden geri alınmıştır ({form.personal.length} kişisel,{' '}
              {form.denied.length} kısıtlama)
            </AppText>
            {PERMISSION_GROUPS.map((group) => (
              <View key={group.title} style={{ gap: spacing.xs }}>
                <AppText variant="small" color={colors.muted}>{group.title}</AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {group.permissions.map((permission) => {
                    const granted = isGranted(form, permission);
                    return (
                      <ActionPill
                        key={permission}
                        label={`${granted ? '✓ ' : ''}${PERMISSION_LABELS[permission] ?? permission}`}
                        tone={granted ? 'accent' : 'neutral'}
                        onPress={() => setForm(togglePermission(form, permission))}
                      />
                    );
                  })}
                </View>
              </View>
            ))}
            {(() => {
              const grouped = new Set(PERMISSION_GROUPS.flatMap((group) => group.permissions));
              const extras = catalog.filter((row) => !row.permission.includes('.tab.') && !grouped.has(row.permission));
              if (extras.length === 0) return null;
              return (
                <View style={{ gap: spacing.xs }}>
                  <AppText variant="small" color={colors.muted}>Diğer katalog izinleri</AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    {extras.map((row) => {
                      const granted = isGranted(form, row.permission);
                      const label = PERMISSION_LABELS[row.permission] ?? row.description ?? row.permission;
                      return (
                        <ActionPill
                          key={row.permission}
                          label={`${granted ? '✓ ' : ''}${label}`}
                          tone={granted ? 'accent' : 'neutral'}
                          onPress={() => setForm(togglePermission(form, row.permission))}
                        />
                      );
                    })}
                  </View>
                </View>
              );
            })()}
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
              Ekran sekmeleri — özellik izni açık olsa bile tek tek kapatılabilir
            </AppText>
            {ADMIN_TAB_SCREENS.map((screen) => (
              <View key={screen.screenId} style={{ gap: spacing.xs }}>
                <AppText variant="small" color={colors.muted}>{screen.title}</AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {screen.tabs.map((tab) => {
                    const key = adminTabPermission(screen.screenId, tab.key);
                    const open = !form.denied.includes(key);
                    return (
                      <ActionPill
                        key={key}
                        label={`${open ? '✓ ' : ''}${tab.label}`}
                        tone={open ? 'accent' : 'neutral'}
                        onPress={() => setForm(toggleTabDenial(form, key))}
                      />
                    );
                  })}
                </View>
              </View>
            ))}
          </>
        ) : null}
      </ReasonSheet>

      <ReasonSheet
        visible={deactivateTarget !== null}
        title={deactivateTarget ? `@${deactivateTarget.username} pasifleştir` : ''}
        description="Yönetici erişimi kaldırılır; kullanıcı hesabı etkilenmez."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Pasifleştir"
        danger
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setDeactivateTarget(null);
            setReason('');
          }
        }}
        onConfirm={deactivate}
      />
    </AdminPage>
  );
}
