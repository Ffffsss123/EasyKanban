alter table company_memberships
    drop constraint if exists company_memberships_user_id_fkey;
alter table company_memberships
    add constraint company_memberships_user_id_fkey
    foreign key (user_id) references users(id) on update cascade on delete cascade;

alter table project_memberships
    drop constraint if exists project_memberships_user_id_fkey;
alter table project_memberships
    add constraint project_memberships_user_id_fkey
    foreign key (user_id) references users(id) on update cascade on delete cascade;

alter table project_memberships
    drop constraint if exists project_memberships_invited_by_fkey;
alter table project_memberships
    add constraint project_memberships_invited_by_fkey
    foreign key (invited_by) references users(id) on update cascade on delete restrict;

alter table pending_project_invitations
    drop constraint if exists pending_project_invitations_invited_by_fkey;
alter table pending_project_invitations
    add constraint pending_project_invitations_invited_by_fkey
    foreign key (invited_by) references users(id) on update cascade on delete restrict;

alter table pending_project_invitations
    drop constraint if exists pending_project_invitations_accepted_user_id_fkey;
alter table pending_project_invitations
    add constraint pending_project_invitations_accepted_user_id_fkey
    foreign key (accepted_user_id) references users(id) on update cascade on delete set null;

alter table work_items
    drop constraint if exists work_items_creator_user_id_fkey;
alter table work_items
    add constraint work_items_creator_user_id_fkey
    foreign key (creator_user_id) references users(id) on update cascade on delete restrict;

alter table work_items
    drop constraint if exists work_items_assignee_user_id_fkey;
alter table work_items
    add constraint work_items_assignee_user_id_fkey
    foreign key (assignee_user_id) references users(id) on update cascade on delete set null;

alter table comments
    drop constraint if exists comments_author_id_fkey;
alter table comments
    add constraint comments_author_id_fkey
    foreign key (author_id) references users(id) on update cascade on delete restrict;

alter table activity_events
    drop constraint if exists activity_events_actor_id_fkey;
alter table activity_events
    add constraint activity_events_actor_id_fkey
    foreign key (actor_id) references users(id) on update cascade on delete restrict;

alter table operation_runs
    drop constraint if exists operation_runs_actor_id_fkey;
alter table operation_runs
    add constraint operation_runs_actor_id_fkey
    foreign key (actor_id) references users(id) on update cascade on delete restrict;

alter table attachments
    drop constraint if exists attachments_uploaded_by_fkey;
alter table attachments
    add constraint attachments_uploaded_by_fkey
    foreign key (uploaded_by) references users(id) on update cascade on delete restrict;

alter table notification_preferences
    drop constraint if exists notification_preferences_user_id_fkey;
alter table notification_preferences
    add constraint notification_preferences_user_id_fkey
    foreign key (user_id) references users(id) on update cascade on delete cascade;

alter table share_grants
    drop constraint if exists share_grants_created_by_fkey;
alter table share_grants
    add constraint share_grants_created_by_fkey
    foreign key (created_by) references users(id) on update cascade on delete restrict;

alter table notification_push_tokens
    drop constraint if exists notification_push_tokens_user_id_fkey;
alter table notification_push_tokens
    add constraint notification_push_tokens_user_id_fkey
    foreign key (user_id) references users(id) on update cascade on delete cascade;
