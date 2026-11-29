-- ============================================================================
-- Déplace skills + user_skills de auth_db vers student_db (à lancer UNE FOIS, avec phpMyAdmin ou mysql CLI)
--
-- Ordre :
--   1) démarrer student-service une première fois (Hibernate crée student_db.skills / student_db.user_skills)
--   2) l'arrêter, puis exécuter ce script
--   3) redémarrer auth-service puis student-service
--
-- Si vous n'avez pas de compétences à garder, sautez la partie COPIE et exécutez seulement la partie SUPPRESSION.
-- ============================================================================

-- ---------- COPIE ----------
-- student-service a déjà inséré 8 compétences par défaut : on les remplace par celles d'auth_db
DELETE FROM student_db.user_skills;
DELETE FROM student_db.skills;

INSERT INTO student_db.skills (id, name, category, description, created_at)
SELECT id, name, category, description, created_at FROM auth_db.skills;

INSERT INTO student_db.user_skills (user_id, skill_id, proficiency_level, years_of_experience)
SELECT user_id, skill_id, proficiency_level, years_of_experience FROM auth_db.user_skills;

-- ---------- SUPPRESSION dans auth_db (user_skills d'abord : clés étrangères) ----------
DROP TABLE IF EXISTS auth_db.user_skills;
DROP TABLE IF EXISTS auth_db.skills;
