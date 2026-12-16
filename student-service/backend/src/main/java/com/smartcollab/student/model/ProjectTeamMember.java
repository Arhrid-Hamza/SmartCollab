package com.smartcollab.student.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.UUID;

/** Un étudiant dans un groupe. (project_id, user_id) est unique : un étudiant n'a qu'un seul groupe par projet. */
@Entity
@Table(name = "project_team_members",
        uniqueConstraints = @UniqueConstraint(name = "uk_project_team_member", columnNames = {"project_id", "user_id"}))
public class ProjectTeamMember {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "id", length = 36)
    private UUID id;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "team_id", nullable = false, length = 36)
    private UUID teamId;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "project_id", nullable = false, length = 36)
    private UUID projectId;

    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "user_id", nullable = false, length = 36)
    private UUID userId;

    public ProjectTeamMember() {
    }

    public ProjectTeamMember(UUID teamId, UUID projectId, UUID userId) {
        this.teamId = teamId;
        this.projectId = projectId;
        this.userId = userId;
    }

    public UUID getId() { return id; }
    public UUID getTeamId() { return teamId; }
    public UUID getProjectId() { return projectId; }
    public UUID getUserId() { return userId; }
}
