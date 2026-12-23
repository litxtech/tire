-- admin_members: MFA zorunluluğunu kaldır (TOTP → özel 6 haneli kapı kodu)
-- mfa_required sütunu korunur ancak artık TOTP doğrulama tetiklemez.
update public.admin_members set mfa_required = false;
alter table public.admin_members alter column mfa_required set default false;
