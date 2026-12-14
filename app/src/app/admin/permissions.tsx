import { useCallback, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type AdminCandidate, type AdminMemberLite, type Paged } from '@/features/admin/api';
import { fmtDateTime } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { ADMIN_ROLES, adminRole } from '@/features/admin/labels';
import { PERMISSION_GROUPS, PERMISSION_LABELS } from '@/features/admin/permissions';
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
  mfa_required: boolean;
  display_name: string;
  permissions: string[];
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
  const debounced = useDebouncedValue(candidateSearch);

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
      mfa_required: true,
      display_name: '',
      permissions: [],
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
        p_mfa_required: form.mfa_required,
        p_display_name: form.display_name.trim() || null,
        p_permissions: form.permissions,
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
        <InfoBanner>Roller varsayılan izinlerle gelir; kişiye ek izin verilebilir. Son aktif süper yönetici kaldırılamaz.</InfoBanner>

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
        {members.data?.rows.map((member) => {
          const meta = adminRole(member.role);
          const isSelf = member.user_id === user?.id;
          return (
            <SectionCard
              key={member.user_id}
              title={`@${member.username}${isSelf ? ' (siz)' : ''}`}
              subtitle={`${member.email} · atandı ${fmtDateTime(member.created_at)}`}
              right={<StatusBadge label={member.active ? meta.label : `${meta.label} (pasif)`} tone={member.active ? meta.tone : 'neutral'} />}
            >
              <AppText variant="small" color={colors.textSecondary}>
                {member.display_name ?? '—'} · MFA {member.mfa_required ? 'zorunlu' : 'kapalı'} · {member.permissions.length} izin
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
                      mfa_required: member.mfa_required,
                      display_name: member.display_name ?? '',
                      permissions: member.permissions,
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
              <ActionPill label={form.mfa_required ? 'MFA zorunlu ✓' : 'MFA zorunlu'} tone="neutral" onPress={() => setForm({ ...form, mfa_required: !form.mfa_required })} />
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
              Kişisel izinler ({form.permissions.length})
            </AppText>
            {PERMISSION_GROUPS.map((group) => (
              <View key={group.title} style={{ gap: spacing.xs }}>
                <AppText variant="small" color={colors.muted}>{group.title}</AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {group.permissions.map((permission) => {
                    const granted = form.permissions.includes(permission);
                    return (
                      <ActionPill
                        key={permission}
                        label={`${granted ? '✓ ' : ''}${PERMISSION_LABELS[permission] ?? permission}`}
                        tone={granted ? 'accent' : 'neutral'}
                        onPress={() =>
                          setForm({
                            ...form,
                            permissions: granted
                              ? form.permissions.filter((item) => item !== permission)
                              : [...form.permissions, permission],
                          })
                        }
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
