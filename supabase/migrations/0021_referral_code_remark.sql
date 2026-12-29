alter table referral_codes
  add column remark text not null default '',
  add constraint referral_codes_remark_length check (char_length(remark) <= 500);
