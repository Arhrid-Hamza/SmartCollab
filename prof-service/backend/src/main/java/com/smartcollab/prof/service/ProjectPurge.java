package com.smartcollab.prof.service;

import com.smartcollab.prof.model.Project;
import com.smartcollab.prof.repository.ProjectRepository;
import com.smartcollab.prof.repository.ProjectVisitRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;

/**
 * Efface DÉFINITIVEMENT un projet dont la date limite est passée, avec ses groupes, membres,
 * tâches, mini-tâches et messages. Les trois bases sont sur le même serveur MySQL :
 * une seule transaction, tout est effacé ou rien.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "projects.purge.enabled", havingValue = "true")
public class ProjectPurge {
    private static final Logger log = LoggerFactory.getLogger(ProjectPurge.class);

    private final ProjectRepository projects;
    private final ProjectVisitRepository visits;
    private final JdbcTemplate jdbc;

    public ProjectPurge(ProjectRepository projects, ProjectVisitRepository visits, JdbcTemplate jdbc) {
        this.projects = projects;
        this.visits = visits;
        this.jdbc = jdbc;
    }

    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void purge() {
        LocalDateTime now = LocalDateTime.now();
        for (Project p : projects.findAll()) {
            if (p.getSubmissionDeadline() == null || p.getSubmissionDeadline().isAfter(now)) continue;
            String id = p.getId().toString();
            jdbc.update("DELETE FROM chat_db.chat_messages WHERE project_id = ?", id);
            jdbc.update("DELETE FROM student_db.team_mini_tasks WHERE team_id IN (SELECT id FROM student_db.project_teams WHERE project_id = ?)", id);
            jdbc.update("DELETE FROM student_db.team_tasks WHERE project_id = ?", id);
            jdbc.update("DELETE FROM student_db.project_team_members WHERE project_id = ?", id);
            jdbc.update("DELETE FROM student_db.project_teams WHERE project_id = ?", id);
            visits.deleteByProjectId(p.getId());
            projects.delete(p); // candidatures, jalons et compétences requises suivent
            log.info("Projet {} effacé : date limite dépassée", id);
        }
    }
}
