package com.smartcollab.prof.service;

import com.smartcollab.prof.model.Project;
import com.smartcollab.prof.security.AuthenticatedUser;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Résumé à jour du projet et du groupe de l'étudiant, donné à l'assistant IA. */
@Service
public class AssistantContextService {
    private final JdbcTemplate jdbc;

    public AssistantContextService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public String describe(Project project, AuthenticatedUser me) {
        String projectId = project.getId().toString();
        StringBuilder out = new StringBuilder("Voici les informations de mon projet.")
                .append("\nDate d'aujourd'hui : ").append(LocalDate.now())
                .append("\nNom du projet : ").append(project.getTitle())
                .append("\nDescription : ").append(orElse(project.getDescription(), "(aucune)"))
                .append("\nTaille du groupe : ").append(project.getMinTeamSize()).append(" à ").append(project.getMaxTeamSize())
                .append("\nDate limite : ").append(project.getSubmissionDeadline() == null ? "non fixée" : project.getSubmissionDeadline())
                .append("\nMon nom : ").append(me.displayName());

        List<String> domains = jdbc.queryForList(
                "SELECT title FROM project_tasks WHERE project_id = ? ORDER BY position", String.class, projectId);
        if (!domains.isEmpty()) out.append("\nDomaines du projet : ").append(String.join(", ", domains));

        List<Map<String, Object>> teams = jdbc.queryForList(
                "SELECT t.id, t.name, t.leader_first_name, t.leader_last_name, t.groupe, t.github_url, t.milestone_progress "
                        + "FROM student_db.project_teams t JOIN student_db.project_team_members m ON m.team_id = t.id "
                        + "WHERE t.project_id = ? AND m.user_id = ?", projectId, me.userId().toString());
        if (teams.isEmpty()) return out.toString();
        Map<String, Object> team = teams.get(0);
        String teamId = text(team.get("id"));
        Integer size = jdbc.queryForObject(
                "SELECT COUNT(*) FROM student_db.project_team_members WHERE team_id = ?", Integer.class, teamId);
        out.append("\nMon groupe : ").append(text(team.get("name")))
                .append(" (").append(size).append(" membres, classe ").append(orElse(text(team.get("groupe")), "inconnue")).append(")")
                .append("\nChef du groupe : ").append(name(team.get("leader_first_name"), team.get("leader_last_name")))
                .append("\nDépôt GitHub : ").append(orElse(text(team.get("github_url")), "aucun"));

        Map<String, String> progress = new LinkedHashMap<>();
        for (String item : text(team.get("milestone_progress")).split(",")) {
            String[] pair = item.split("=", 2);
            if (pair.length == 2) progress.put(pair[0], pair[1]);
        }
        List<Map<String, Object>> milestones = jdbc.queryForList(
                "SELECT id, title FROM project_milestones WHERE project_id = ? ORDER BY position", projectId);
        if (!milestones.isEmpty()) out.append("\nÉtapes :");
        for (Map<String, Object> milestone : milestones) {
            out.append("\n- ").append(text(milestone.get("title")))
                    .append(" : ").append(progress.getOrDefault(text(milestone.get("id")), "PAS_ENCORE"));
        }

        List<Map<String, Object>> tasks = jdbc.queryForList(
                "SELECT user_id, user_first_name, user_last_name, title, status FROM student_db.team_tasks "
                        + "WHERE team_id = ? ORDER BY user_id, position", teamId);
        List<Map<String, Object>> minis = jdbc.queryForList(
                "SELECT user_id, task_title, title, status FROM student_db.team_mini_tasks "
                        + "WHERE team_id = ? ORDER BY position", teamId);
        if (!tasks.isEmpty()) out.append("\nTâches des membres (PAS_ENCORE, EN_COURS, FINI) :");
        for (Map<String, Object> task : tasks) {
            out.append("\n- ").append(name(task.get("user_first_name"), task.get("user_last_name")))
                    .append(" : ").append(text(task.get("title")));
            List<Map<String, Object>> children = minis.stream()
                    .filter(m -> text(m.get("user_id")).equals(text(task.get("user_id")))
                            && text(m.get("task_title")).equals(text(task.get("title"))))
                    .toList();
            if (children.isEmpty()) out.append(" [").append(orElse(text(task.get("status")), "PAS_ENCORE")).append("]");
            for (Map<String, Object> mini : children) {
                out.append("\n  * ").append(text(mini.get("title"))).append(" [").append(text(mini.get("status"))).append("]");
            }
        }
        return out.toString();
    }

    private static String text(Object value) {
        return value == null ? "" : value.toString();
    }

    private static String orElse(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value;
    }

    private static String name(Object first, Object last) {
        return (text(first) + " " + text(last)).trim();
    }
}
