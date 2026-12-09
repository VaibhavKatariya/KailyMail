ALTER TABLE "app_settings" ALTER COLUMN "app_name" SET DEFAULT 'KailyMail';--> statement-breakpoint
UPDATE "app_settings" SET "app_name" = 'KailyMail' WHERE "id" = 'default' AND "app_name" = 'kailymail';--> statement-breakpoint
CREATE OR REPLACE FUNCTION kailymail_bump_revision(target text) RETURNS void AS $$
BEGIN
	INSERT INTO jmap_mailbox_revisions (mailbox_id, revision) VALUES (target, 1)
	ON CONFLICT (mailbox_id) DO UPDATE SET revision = jmap_mailbox_revisions.revision + 1;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE OR REPLACE FUNCTION kailymail_messages_trashed_at() RETURNS trigger AS $$
BEGIN
	IF TG_OP = 'INSERT' THEN
		IF NEW.status IN ('trash', 'spam') THEN
			NEW.trashed_at := extract(epoch from now())::bigint;
		END IF;
	ELSIF (NEW.status IN ('trash', 'spam')) <> (OLD.status IN ('trash', 'spam')) THEN
		NEW.trashed_at := CASE WHEN NEW.status IN ('trash', 'spam') THEN extract(epoch from now())::bigint ELSE NULL END;
	END IF;
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS messages_trashed_at_bi ON messages;--> statement-breakpoint
CREATE TRIGGER messages_trashed_at_bi BEFORE INSERT OR UPDATE OF status ON messages
FOR EACH ROW EXECUTE FUNCTION kailymail_messages_trashed_at();--> statement-breakpoint
CREATE OR REPLACE FUNCTION kailymail_messages_changed() RETURNS trigger AS $$
BEGIN
	IF TG_OP = 'INSERT' THEN
		IF NEW.mailbox_id IS NOT NULL THEN
			PERFORM kailymail_bump_revision(NEW.mailbox_id);
			INSERT INTO jmap_changes (mailbox_id, object_type, object_id, thread_id, change)
			VALUES (NEW.mailbox_id, 'email', NEW.id, coalesce(NEW.thread_id, NEW.id), 'created');
		END IF;
	ELSIF TG_OP = 'UPDATE' THEN
		IF NEW.mailbox_id IS NOT NULL THEN
			PERFORM kailymail_bump_revision(NEW.mailbox_id);
		END IF;
		IF OLD.mailbox_id IS NOT NULL AND OLD.mailbox_id IS DISTINCT FROM NEW.mailbox_id THEN
			PERFORM kailymail_bump_revision(OLD.mailbox_id);
		END IF;
		IF OLD.mailbox_id IS NOT DISTINCT FROM NEW.mailbox_id THEN
			IF NEW.mailbox_id IS NOT NULL THEN
				INSERT INTO jmap_changes (mailbox_id, object_type, object_id, thread_id, change)
				VALUES (NEW.mailbox_id, 'email', NEW.id, coalesce(NEW.thread_id, NEW.id), 'updated');
			END IF;
		ELSE
			IF OLD.mailbox_id IS NOT NULL THEN
				INSERT INTO jmap_changes (mailbox_id, object_type, object_id, thread_id, change)
				VALUES (OLD.mailbox_id, 'email', OLD.id, coalesce(OLD.thread_id, OLD.id), 'destroyed');
			END IF;
			IF NEW.mailbox_id IS NOT NULL THEN
				INSERT INTO jmap_changes (mailbox_id, object_type, object_id, thread_id, change)
				VALUES (NEW.mailbox_id, 'email', NEW.id, coalesce(NEW.thread_id, NEW.id), 'created');
			END IF;
		END IF;
	ELSE
		IF OLD.mailbox_id IS NOT NULL THEN
			PERFORM kailymail_bump_revision(OLD.mailbox_id);
			INSERT INTO jmap_changes (mailbox_id, object_type, object_id, thread_id, change)
			VALUES (OLD.mailbox_id, 'email', OLD.id, coalesce(OLD.thread_id, OLD.id), 'destroyed');
		END IF;
	END IF;
	RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS messages_jmap_changed ON messages;--> statement-breakpoint
CREATE TRIGGER messages_jmap_changed AFTER INSERT OR UPDATE OR DELETE ON messages
FOR EACH ROW EXECUTE FUNCTION kailymail_messages_changed();--> statement-breakpoint
CREATE OR REPLACE FUNCTION kailymail_folders_changed() RETURNS trigger AS $$
BEGIN
	IF TG_OP = 'INSERT' THEN
		PERFORM kailymail_bump_revision(NEW.mailbox_id);
		INSERT INTO jmap_changes (mailbox_id, object_type, object_id, change) VALUES (NEW.mailbox_id, 'mailbox', NEW.id, 'created');
	ELSIF TG_OP = 'UPDATE' THEN
		PERFORM kailymail_bump_revision(NEW.mailbox_id);
		IF OLD.mailbox_id IS DISTINCT FROM NEW.mailbox_id THEN
			PERFORM kailymail_bump_revision(OLD.mailbox_id);
			INSERT INTO jmap_changes (mailbox_id, object_type, object_id, change) VALUES (OLD.mailbox_id, 'mailbox', OLD.id, 'destroyed');
		END IF;
		INSERT INTO jmap_changes (mailbox_id, object_type, object_id, change)
		VALUES (NEW.mailbox_id, 'mailbox', NEW.id, CASE WHEN OLD.mailbox_id IS NOT DISTINCT FROM NEW.mailbox_id THEN 'updated' ELSE 'created' END);
	ELSE
		PERFORM kailymail_bump_revision(OLD.mailbox_id);
		INSERT INTO jmap_changes (mailbox_id, object_type, object_id, change) VALUES (OLD.mailbox_id, 'mailbox', OLD.id, 'destroyed');
	END IF;
	RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS folders_jmap_changed ON folders;--> statement-breakpoint
CREATE TRIGGER folders_jmap_changed AFTER INSERT OR UPDATE OR DELETE ON folders
FOR EACH ROW EXECUTE FUNCTION kailymail_folders_changed();--> statement-breakpoint
CREATE OR REPLACE FUNCTION kailymail_mailboxes_changed() RETURNS trigger AS $$
BEGIN
	PERFORM kailymail_bump_revision(NEW.id);
	INSERT INTO jmap_changes (mailbox_id, object_type, object_id, change) VALUES (NEW.id, 'mailbox', NEW.id, 'updated');
	RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS mailboxes_jmap_changed ON mailboxes;--> statement-breakpoint
CREATE TRIGGER mailboxes_jmap_changed AFTER UPDATE ON mailboxes
FOR EACH ROW EXECUTE FUNCTION kailymail_mailboxes_changed();--> statement-breakpoint
CREATE OR REPLACE FUNCTION kailymail_aliases_changed() RETURNS trigger AS $$
BEGIN
	IF TG_OP IN ('INSERT', 'UPDATE') THEN
		PERFORM kailymail_bump_revision(NEW.mailbox_id);
	END IF;
	IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND OLD.mailbox_id IS DISTINCT FROM NEW.mailbox_id) THEN
		PERFORM kailymail_bump_revision(OLD.mailbox_id);
	END IF;
	RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS mailbox_aliases_jmap_changed ON mailbox_aliases;--> statement-breakpoint
CREATE TRIGGER mailbox_aliases_jmap_changed AFTER INSERT OR UPDATE OR DELETE ON mailbox_aliases
FOR EACH ROW EXECUTE FUNCTION kailymail_aliases_changed();--> statement-breakpoint
CREATE OR REPLACE FUNCTION kailymail_passkey_count_insert() RETURNS trigger AS $$
BEGIN
	UPDATE users SET passkey_count = passkey_count + 1 WHERE id = NEW.user_id;
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS passkey_credentials_count_insert ON passkey_credentials;--> statement-breakpoint
CREATE TRIGGER passkey_credentials_count_insert AFTER INSERT ON passkey_credentials
FOR EACH ROW EXECUTE FUNCTION kailymail_passkey_count_insert();--> statement-breakpoint
CREATE OR REPLACE FUNCTION kailymail_passkey_count_delete() RETURNS trigger AS $$
BEGIN
	UPDATE users SET passkey_count = passkey_count - 1 WHERE id = OLD.user_id;
	UPDATE users SET require_second_factor = false
	WHERE id = OLD.user_id
		AND passkey_count = 0
		AND NOT totp_enabled
		AND deleted_at IS NULL;
	IF (SELECT passkey_count FROM users WHERE id = OLD.user_id) = 0
		AND (SELECT deleted_at FROM users WHERE id = OLD.user_id) IS NULL
		AND (SELECT password_hash FROM users WHERE id = OLD.user_id) = '!passkey-only' THEN
		RAISE EXCEPTION 'last-auth-method';
	END IF;
	RETURN OLD;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS passkey_credentials_count_delete ON passkey_credentials;--> statement-breakpoint
CREATE TRIGGER passkey_credentials_count_delete AFTER DELETE ON passkey_credentials
FOR EACH ROW EXECUTE FUNCTION kailymail_passkey_count_delete();--> statement-breakpoint
CREATE OR REPLACE FUNCTION kailymail_last_password_update() RETURNS trigger AS $$
BEGIN
	IF NEW.password_hash = '!passkey-only' AND NEW.passkey_count = 0 THEN
		RAISE EXCEPTION 'last-auth-method';
	END IF;
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS users_last_password_update ON users;--> statement-breakpoint
CREATE TRIGGER users_last_password_update BEFORE UPDATE OF password_hash ON users
FOR EACH ROW EXECUTE FUNCTION kailymail_last_password_update();--> statement-breakpoint
CREATE OR REPLACE FUNCTION kailymail_require_second_factor_update() RETURNS trigger AS $$
BEGIN
	IF NEW.require_second_factor AND NEW.passkey_count = 0 AND NOT NEW.totp_enabled AND NEW.deleted_at IS NULL THEN
		RAISE EXCEPTION 'second-factor-unavailable';
	END IF;
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS users_require_second_factor_update ON users;--> statement-breakpoint
CREATE TRIGGER users_require_second_factor_update BEFORE UPDATE OF require_second_factor ON users
FOR EACH ROW EXECUTE FUNCTION kailymail_require_second_factor_update();--> statement-breakpoint
CREATE OR REPLACE FUNCTION kailymail_dav_calendar_changed() RETURNS trigger AS $$
BEGIN
	IF TG_OP = 'INSERT' THEN
		INSERT INTO dav_changes (collection_id, object_key, change_type) VALUES ('cal:' || NEW.user_id, NEW.id, 'created');
	ELSIF TG_OP = 'UPDATE' THEN
		IF OLD.user_id <> NEW.user_id THEN
			INSERT INTO dav_changes (collection_id, object_key, change_type) VALUES ('cal:' || OLD.user_id, OLD.id, 'destroyed');
		END IF;
		INSERT INTO dav_changes (collection_id, object_key, change_type)
		VALUES ('cal:' || NEW.user_id, NEW.id, CASE WHEN OLD.user_id <> NEW.user_id THEN 'created' ELSE 'updated' END);
	ELSE
		INSERT INTO dav_changes (collection_id, object_key, change_type) VALUES ('cal:' || OLD.user_id, OLD.id, 'destroyed');
	END IF;
	RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS dav_changes_calendar_events_ai ON calendar_events;--> statement-breakpoint
CREATE TRIGGER dav_changes_calendar_events_ai AFTER INSERT ON calendar_events
FOR EACH ROW EXECUTE FUNCTION kailymail_dav_calendar_changed();--> statement-breakpoint
DROP TRIGGER IF EXISTS dav_changes_calendar_events_au ON calendar_events;--> statement-breakpoint
CREATE TRIGGER dav_changes_calendar_events_au AFTER UPDATE ON calendar_events
FOR EACH ROW WHEN (OLD.user_id <> NEW.user_id OR (OLD.mailbox_id, OLD.title, OLD.description, OLD.location, OLD.attendees, OLD.color, OLD.repeat, OLD.repeat_days, OLD.excluded_occurrences, OLD.time_zone, OLD.response_status, OLD.invite_message_id, OLD.invite_sender, OLD.attendee_responses, OLD.repeat_anchor_day, OLD.repeat_until, OLD.starts_at, OLD.ends_at, OLD.reminder_minutes, OLD.invite_sequence, OLD.event_sequence, OLD.repeat_interval, OLD.repeat_weekday, OLD.repeat_week, OLD.updated_at) IS DISTINCT FROM (NEW.mailbox_id, NEW.title, NEW.description, NEW.location, NEW.attendees, NEW.color, NEW.repeat, NEW.repeat_days, NEW.excluded_occurrences, NEW.time_zone, NEW.response_status, NEW.invite_message_id, NEW.invite_sender, NEW.attendee_responses, NEW.repeat_anchor_day, NEW.repeat_until, NEW.starts_at, NEW.ends_at, NEW.reminder_minutes, NEW.invite_sequence, NEW.event_sequence, NEW.repeat_interval, NEW.repeat_weekday, NEW.repeat_week, NEW.updated_at)) EXECUTE FUNCTION kailymail_dav_calendar_changed();--> statement-breakpoint
DROP TRIGGER IF EXISTS dav_changes_calendar_events_ad ON calendar_events;--> statement-breakpoint
CREATE TRIGGER dav_changes_calendar_events_ad AFTER DELETE ON calendar_events
FOR EACH ROW EXECUTE FUNCTION kailymail_dav_calendar_changed();--> statement-breakpoint
CREATE OR REPLACE FUNCTION kailymail_dav_card_changed() RETURNS trigger AS $$
BEGIN
	IF TG_OP = 'INSERT' THEN
		INSERT INTO dav_changes (collection_id, object_key, change_type) VALUES (NEW.collection_id, NEW.id, 'created');
	ELSIF TG_OP = 'UPDATE' THEN
		IF OLD.collection_id <> NEW.collection_id THEN
			INSERT INTO dav_changes (collection_id, object_key, change_type) VALUES (OLD.collection_id, OLD.id, 'destroyed');
		END IF;
		INSERT INTO dav_changes (collection_id, object_key, change_type)
		VALUES (NEW.collection_id, NEW.id, CASE WHEN OLD.collection_id <> NEW.collection_id THEN 'created' ELSE 'updated' END);
	ELSE
		INSERT INTO dav_changes (collection_id, object_key, change_type) VALUES (OLD.collection_id, OLD.id, 'destroyed');
	END IF;
	RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS dav_changes_cards_aid ON dav_cards;--> statement-breakpoint
CREATE TRIGGER dav_changes_cards_aid AFTER INSERT OR DELETE ON dav_cards
FOR EACH ROW EXECUTE FUNCTION kailymail_dav_card_changed();--> statement-breakpoint
DROP TRIGGER IF EXISTS dav_changes_cards_au ON dav_cards;--> statement-breakpoint
CREATE TRIGGER dav_changes_cards_au AFTER UPDATE ON dav_cards
FOR EACH ROW WHEN ((OLD.collection_id, OLD.name, OLD.uid, OLD.body, OLD.version, OLD.fn, OLD.emails, OLD.size, OLD.updated_at) IS DISTINCT FROM (NEW.collection_id, NEW.name, NEW.uid, NEW.body, NEW.version, NEW.fn, NEW.emails, NEW.size, NEW.updated_at)) EXECUTE FUNCTION kailymail_dav_card_changed();--> statement-breakpoint
DROP FUNCTION IF EXISTS kailymail_bump_revision(text);--> statement-breakpoint
DROP FUNCTION IF EXISTS kailymail_messages_trashed_at();--> statement-breakpoint
DROP FUNCTION IF EXISTS kailymail_messages_changed();--> statement-breakpoint
DROP FUNCTION IF EXISTS kailymail_folders_changed();--> statement-breakpoint
DROP FUNCTION IF EXISTS kailymail_mailboxes_changed();--> statement-breakpoint
DROP FUNCTION IF EXISTS kailymail_aliases_changed();--> statement-breakpoint
DROP FUNCTION IF EXISTS kailymail_passkey_count_insert();--> statement-breakpoint
DROP FUNCTION IF EXISTS kailymail_passkey_count_delete();--> statement-breakpoint
DROP FUNCTION IF EXISTS kailymail_last_password_update();--> statement-breakpoint
DROP FUNCTION IF EXISTS kailymail_require_second_factor_update();--> statement-breakpoint
DROP FUNCTION IF EXISTS kailymail_dav_calendar_changed();--> statement-breakpoint
DROP FUNCTION IF EXISTS kailymail_dav_card_changed();
