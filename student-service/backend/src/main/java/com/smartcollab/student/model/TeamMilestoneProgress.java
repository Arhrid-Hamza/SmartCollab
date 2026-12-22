package com.smartcollab.student.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.UUID;

/** Avancement d'un jalon (étape définie dans prof_db) pour un groupe de student_db. */
@Entity
@Table(name = "team_milestone_progress")
@IdClass(TeamMilestoneProgressId.class)
public class TeamMilestoneProgress {

    public static final String NOT_STARTED = "NOT_STARTED";
    public static final String IN_PROGRESS = "IN_PROGRESS";
    public static final String COMPLETED = "COMPLETED";

    @Id
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "team_id", nullable = false, length = 36)
    private UUID teamId;

    @Id
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "milestone_id", nullable = false, length = 36)
    private UUID milestoneId;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "project_id", nullable = false, length = 36)
    private UUID projectId;

    @Column(name = "status", nullable = false, length = 20)
    private String status = NOT_STARTED;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    public TeamMilestoneProgress() {}

    public TeamMilestoneProgress(UUID teamId, UUID projectId, UUID milestoneId, String status) {
        this.teamId = teamId;
        this.projectId = projectId;
        this.milestoneId = milestoneId;
        this.status = status;
        this.updatedAt = OffsetDateTime.now();
    }

    public UUID getTeamId() { return teamId; }
    public UUID getProjectId() { return projectId; }
    public UUID getMilestoneId() { return milestoneId; }
    public String getStatus() { return status; }
    public void setStatus(String status) {
        this.status = status;
        this.updatedAt = OffsetDateTime.now();
    }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}
