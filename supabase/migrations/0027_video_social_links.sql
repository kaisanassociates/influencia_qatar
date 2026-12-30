alter table media_videos drop constraint media_videos_source_check;
alter table media_videos add constraint media_videos_source_check
  check (source in ('youtube', 'vimeo', 'instagram', 'facebook', 'upload'));
