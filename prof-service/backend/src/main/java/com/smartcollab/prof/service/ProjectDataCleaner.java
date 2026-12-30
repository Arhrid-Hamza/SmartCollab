package com.smartcollab.prof.service;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Efface tout ce qui dépend d'un projet dans les autres bases : messages (prof-groupe et entre membres),
 * mini-tâches, tâches, membres et groupes. Les trois bases sont sur le même serveur MySQL :
 * l'effacement fait partie de la même transaction que la suppression du projet.
 */
@Component
public class ProjectDataCleaner {
    private final JdbcTemplate jdbc;

    public ProjectDataCleaner(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public void deleteRelatedData(UUID projectId) {
        String id = projectId.toString();
        jdbc.update("DELETE FROM chat_db.chat_messages WHERE project_id = ?", id);
        jdbc.update("DELETE FROM student_db.team_mini_tasks WHERE team_id IN (SELECT id FROM student_db.project_teams WHERE project_id = ?)", id);
        jdbc.update("DELETE FROM student_db.team_tasks WHERE project_id = ?", id);
        jdbc.update("DELETE FROM student_db.project_team_members WHERE project_id = ?", id);
        jdbc.update("DELETE FROM student_db.project_teams WHERE project_id = ?", id);
    }
}
