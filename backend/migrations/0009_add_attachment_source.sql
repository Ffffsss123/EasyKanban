alter table attachments
add column source text not null default 'direct';

update attachments a
set source = 'description'
from work_items wi
where a.project_id = wi.project_id
  and a.work_item_id = wi.id
  and trim(a.public_url) <> ''
  and (
    strpos(wi.description_json, a.public_url) > 0
    or strpos(wi.description_text, a.public_url) > 0
  );

alter table attachments
add constraint attachments_source_check check (source in ('direct', 'description'));
