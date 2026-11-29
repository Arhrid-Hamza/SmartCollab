-- Une base par microservice (les tables sont créées par Hibernate au démarrage de chaque service)
CREATE DATABASE IF NOT EXISTS auth_db    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;  -- auth-service    : users (+ user_groupes)
CREATE DATABASE IF NOT EXISTS admin_db   CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;  -- admin-service   : admin_audit_log
CREATE DATABASE IF NOT EXISTS student_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;  -- student-service : skills, user_skills
CREATE DATABASE IF NOT EXISTS prof_db    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;  -- prof-service    : projects
