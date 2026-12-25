-- CareLoop V5: Align users.lock_time with User.lockTime (OffsetDateTime -> TIMESTAMPTZ)
ALTER TABLE users
    ALTER COLUMN lock_time TYPE TIMESTAMP WITH TIME ZONE
    USING lock_time AT TIME ZONE 'UTC';
