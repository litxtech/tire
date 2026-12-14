-- Çocuk güvenliği bildirimleri için ayrı ve öncelikli şikâyet nedeni.
alter type public.report_reason add value if not exists 'child_safety';
