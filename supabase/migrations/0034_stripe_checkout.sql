insert into payment_methods (code, label, provider, sort_order)
values ('stripe', 'Stripe (card and wallet payments)', 'stripe', 6)
on conflict (code) do update set
  label = excluded.label,
  provider = excluded.provider,
  sort_order = excluded.sort_order;

insert into payment_settings (edition_id, method_code, enabled, fee_amount, currency)
select
  editions.id,
  'stripe',
  false,
  coalesce(razorpay.fee_amount, 0),
  coalesce(razorpay.currency, 'QAR')
from event_editions editions
left join payment_settings razorpay
  on razorpay.edition_id = editions.id
  and razorpay.method_code = 'razorpay'
on conflict (edition_id, method_code) do nothing;
