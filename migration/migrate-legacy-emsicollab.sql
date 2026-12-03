-- Merge the legacy emsicollab database into the current per-service databases.
-- Safe to rerun: this only inserts missing users/skills/user-skill links and never deletes or overwrites rows.
-- Run in phpMyAdmin with access to all four schemas, or with the mysql CLI.

START TRANSACTION;

-- Users belong to auth-service. Match by email as well as primary key because
-- some accounts were recreated with new UUIDs after the service split.
INSERT IGNORE INTO auth_db.users
    (id, email, password_hash, first_name, last_name, role, sexe, campus,
     matricule, filiere, niveau, groupe, matiere, avatar_url, bio, created_at, updated_at)
SELECT
    s.id, s.email, s.password_hash, s.first_name, s.last_name, s.role, s.sexe,
    s.campus, s.matricule, s.filiere, s.niveau, s.groupe, s.matiere,
    s.avatar_url, s.bio, COALESCE(s.created_at, CURRENT_TIMESTAMP(6)),
    COALESCE(s.updated_at, CURRENT_TIMESTAMP(6))
FROM emsicollab.users AS s
LEFT JOIN auth_db.users AS by_email
    ON by_email.email COLLATE utf8mb4_0900_ai_ci = s.email COLLATE utf8mb4_0900_ai_ci
LEFT JOIN auth_db.users AS by_id
    ON by_id.id COLLATE utf8mb4_0900_ai_ci = s.id COLLATE utf8mb4_0900_ai_ci
WHERE by_email.id IS NULL AND by_id.id IS NULL;

-- Skills belong to student-service. Match by name so existing live UUIDs remain
-- stable when the legacy copy used a different UUID for the same skill.
INSERT IGNORE INTO student_db.skills (id, name, category, description, created_at)
SELECT s.id, s.name, s.category, s.description,
       COALESCE(s.created_at, CURRENT_TIMESTAMP(6))
FROM emsicollab.skills AS s
LEFT JOIN student_db.skills AS by_name
    ON by_name.name COLLATE utf8mb4_0900_ai_ci = s.name COLLATE utf8mb4_0900_ai_ci
LEFT JOIN student_db.skills AS by_id
    ON by_id.id COLLATE utf8mb4_0900_ai_ci = s.id COLLATE utf8mb4_0900_ai_ci
WHERE by_name.id IS NULL AND by_id.id IS NULL;

-- Copy user-skill links while translating legacy user and skill UUIDs to the
-- current IDs by email and skill name. This is harmless when the legacy table is empty.
INSERT IGNORE INTO student_db.user_skills
    (user_id, skill_id, proficiency_level, years_of_experience)
SELECT target_user.id, target_skill.id, legacy_link.proficiency_level,
       legacy_link.years_of_experience
FROM emsicollab.user_skills AS legacy_link
JOIN emsicollab.users AS legacy_user
    ON legacy_user.id COLLATE utf8mb4_0900_ai_ci = legacy_link.user_id COLLATE utf8mb4_0900_ai_ci
JOIN auth_db.users AS target_user
    ON target_user.email COLLATE utf8mb4_0900_ai_ci = legacy_user.email COLLATE utf8mb4_0900_ai_ci
JOIN emsicollab.skills AS legacy_skill
    ON legacy_skill.id COLLATE utf8mb4_0900_ai_ci = legacy_link.skill_id COLLATE utf8mb4_0900_ai_ci
JOIN student_db.skills AS target_skill
    ON target_skill.name COLLATE utf8mb4_0900_ai_ci = legacy_skill.name COLLATE utf8mb4_0900_ai_ci;

COMMIT;
