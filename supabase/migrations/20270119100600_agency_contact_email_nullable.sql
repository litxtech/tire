-- The agency application form treats contact email as optional, and
-- public.admin_review_application() copies it with nullif(...). The NOT NULL
-- constraint on public.agencies.contact_email therefore aborted the approval of
-- any application submitted without an email (SQLSTATE 23502). Contact email is
-- optional everywhere else in the agency module, so drop the constraint instead
-- of inventing a value.

alter table public.agencies alter column contact_email drop not null;
