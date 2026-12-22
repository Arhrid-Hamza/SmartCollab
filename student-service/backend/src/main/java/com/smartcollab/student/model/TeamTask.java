package com.smartcollab.student.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Tâche confiée à un étudiant dans un groupe. La clé primaire est (team_id, user_id, title) :
 * chaque étudiant du groupe retrouve ses tâches avec son user_id, et une même tâche ne peut pas lui être donnée deux fois.
 * Le prénom et le nom sont copiés pour que la table reste lisible directement (professeur, base de données).
 */
@Entity
@Table(name = "team_tasks", indexes = @Index(name = "idx_team_tasks_user", columnList = "user_id"))
@IdClass(TeamTaskId.class)
public class TeamTask {

    @Id
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "team_id", nullable = false, length = 36)
    private UUID teamId;

    @Id
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "user_id", nullable = false, length = 36)
    private UUID userId;

    @Id
    @Column(name = "title", nullable = false, length = 80)
    private String title;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "project_id", nullable = false, length = 36)
    private UUID projectId;

    @Column(name = "user_first_name", length = 100)
    private String userFirstName;

    @Column(name = "user_last_name", length = 100)
    private String userLastName;

    @Column(name = "position", nullable = false)
    private int position;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    /** true quand l'étudiant a terminé l'étape « mini-tâches » (colonne nullable : les anciennes lignes valent false). */
    @Column(name = "mini_done")
    private Boolean miniDone;

    /** Statut de la tâche elle-même : sert uniquement quand elle n'a aucune mini-tâche. */
    @Column(name = "status", length = 20)
    private String status;

    @Column(name = "status_at")
    private OffsetDateTime statusAt;

    public TeamTask() {
    }

    public TeamTask(UUID teamId, UUID projectId, UUID userId, String userFirstName, String userLastName, String title, int position) {
        this.teamId = teamId;
        this.projectId = projectId;
        this.userId = userId;
        this.userFirstName = userFirstName;
        this.userLastName = userLastName;
        this.title = title;
        this.position = position;
        this.createdAt = OffsetDateTime.now();
    }

    public UUID getTeamId() { return teamId; }
    public UUID getUserId() { return userId; }
    public String getTitle() { return title; }
    public UUID getProjectId() { return projectId; }
    public String getUserFirstName() { return userFirstName; }
    public String getUserLastName() { return userLastName; }
    public int getPosition() { return position; }
    public String getStatus() { return status == null ? TeamMiniTask.STATUS_TODO : status; }
    public OffsetDateTime getStatusAt() { return statusAt; }
    public void changeStatus(String status) {
        this.status = status;
        this.statusAt = OffsetDateTime.now();
    }
    public boolean isMiniDone() { return Boolean.TRUE.equals(miniDone); }
    public void setMiniDone(boolean miniDone) { this.miniDone = miniDone; }
}
