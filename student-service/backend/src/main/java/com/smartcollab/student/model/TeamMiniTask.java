package com.smartcollab.student.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Mini-tâche d'une tâche d'un étudiant (4 maximum par tâche). Table : team_mini_tasks.
 * task_title est l'intitulé de la tâche parente dans team_tasks (même groupe, même étudiant).
 */
@Entity
@Table(name = "team_mini_tasks", indexes = @Index(name = "idx_team_mini_tasks_user", columnList = "team_id, user_id"))
public class TeamMiniTask {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "team_id", nullable = false, length = 36)
    private UUID teamId;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "user_id", nullable = false, length = 36)
    private UUID userId;

    @Column(name = "task_title", nullable = false, length = 80)
    private String taskTitle;

    @Column(name = "title", nullable = false, length = 100)
    private String title;

    @Column(name = "position", nullable = false)
    private int position;

    /** PAS_ENCORE, EN_COURS ou FINI. Une mini-tâche FINI ne peut plus revenir en arrière. */
    @Column(name = "status", nullable = false, length = 20, columnDefinition = "varchar(20) not null default 'PAS_ENCORE'")
    private String status = STATUS_TODO;

    /** Date du dernier changement de statut (null pour les anciennes lignes). */
    @Column(name = "status_at")
    private OffsetDateTime statusAt;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    public static final String STATUS_TODO = "PAS_ENCORE";
    public static final String STATUS_DOING = "EN_COURS";
    public static final String STATUS_DONE = "FINI";

    public TeamMiniTask() {
    }

    public TeamMiniTask(UUID teamId, UUID userId, String taskTitle, String title, int position) {
        this.teamId = teamId;
        this.userId = userId;
        this.taskTitle = taskTitle;
        this.title = title;
        this.position = position;
        this.createdAt = OffsetDateTime.now();
    }

    public Long getId() { return id; }
    public UUID getTeamId() { return teamId; }
    public UUID getUserId() { return userId; }
    public String getTaskTitle() { return taskTitle; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public int getPosition() { return position; }
    public String getStatus() { return status == null || status.isBlank() ? STATUS_TODO : status; }
    public void setStatus(String status) { this.status = status; }
    public OffsetDateTime getStatusAt() { return statusAt; }
    public void setStatusAt(OffsetDateTime statusAt) { this.statusAt = statusAt; }
}
